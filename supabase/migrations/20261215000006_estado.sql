-- =====================================================================
-- Task 8: Estado indisponível e histórico de estado
-- Executar no SQL Editor depois de 20261215000005_transferencia_direta.sql
-- =====================================================================

-- ---------------------------------------------------------------------
-- Histórico de estado: indisponibilidade e estado de conservação
-- ---------------------------------------------------------------------
create type public.tipo_evento_estado as enum ('disponibilidade', 'conservacao');

create table public.historico_estado (
  id               uuid primary key default gen_random_uuid(),
  ferramenta_id    uuid not null,
  tipo             public.tipo_evento_estado not null,
  -- Valores do estado antes e depois (disponibilidade: disponivel, em_uso, indisponivel;
  -- conservação: novo, bom, razoavel, mau). Nulo no estado inicial.
  estado_anterior  text,
  estado_novo      text not null,
  -- Motivo de indisponibilidade (do estado indisponível, novo ou o que terminou)
  motivo           public.motivo_indisponibilidade,
  nota             text check (char_length(nota) <= 2000),
  autor_id         uuid,
  criado_em        timestamptz not null default now(),

  -- Se a ferramenta for apagada (só possível sem histórico real), o seu estado inicial vai com ela
  constraint historico_estado_ferramenta_id_fkey
    foreign key (ferramenta_id) references public.ferramentas (id) on delete cascade,
  constraint historico_estado_autor_id_fkey
    foreign key (autor_id) references public.perfis (id) on delete set null
);

comment on table public.historico_estado is 'Quando e porquê uma ferramenta ficou indisponível, voltou a estar disponível ou mudou de estado de conservação.';

create index historico_estado_ferramenta_idx on public.historico_estado (ferramenta_id, criado_em desc);

-- Só leitura direta; as alterações passam pelas funções abaixo
alter table public.historico_estado enable row level security;
revoke all on public.historico_estado from anon, authenticated;
grant select on public.historico_estado to authenticated;
create policy historico_estado_ler on public.historico_estado for select to authenticated using (public.e_ativo());

-- Estado de conservação passa a ser alterado só por registar_conservacao (fica sempre no histórico)
revoke update (estado_conservacao) on public.ferramentas from authenticated;

-- Estado inicial de cada ferramenta (já existentes e novas)
insert into public.historico_estado (ferramenta_id, tipo, estado_anterior, estado_novo, nota, criado_em)
select id, 'conservacao', null, estado_conservacao::text, 'Estado inicial', criado_em
from public.ferramentas;

create or replace function public.estado_inicial_ferramenta()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.historico_estado (ferramenta_id, tipo, estado_anterior, estado_novo, nota, autor_id)
  values (new.id, 'conservacao', null, new.estado_conservacao::text, 'Estado inicial', (select auth.uid()));
  return new;
end;
$$;

create trigger ferramentas_estado_inicial
  after insert on public.ferramentas
  for each row execute function public.estado_inicial_ferramenta();

-- Ferramentas com alterações de estado têm histórico: são arquivadas em vez de apagadas.
-- O estado inicial, sozinho, não conta.
create or replace function public.ferramenta_tem_historico(p_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.anexos where ferramenta_id = p_id)
      or exists (select 1 from public.utilizacoes where ferramenta_id = p_id)
      or exists (
        select 1 from public.historico_estado
        where ferramenta_id = p_id and not (tipo = 'conservacao' and estado_anterior is null)
      )
$$;

-- ---------------------------------------------------------------------
-- Marcar como indisponível (ou alterar o motivo). A nota é obrigatória.
-- Se a ferramenta estiver na posse de alguém, a devolução fica registada automaticamente.
-- ---------------------------------------------------------------------
create or replace function public.marcar_indisponivel(
  p_ferramenta uuid,
  p_motivo     public.motivo_indisponibilidade,
  p_nota       text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_f      public.ferramentas;
  v_nota   text := nullif(trim(p_nota), '');
  v_rotulo text;
begin
  if not public.e_gestor() then
    raise exception 'Apenas administradores e responsáveis podem marcar ferramentas como indisponíveis.' using errcode = '42501';
  end if;
  if v_nota is null then
    raise exception 'Escreva uma nota a explicar porque a ferramenta está indisponível.' using errcode = 'P0001';
  end if;
  if char_length(v_nota) > 2000 then
    raise exception 'A nota não pode ter mais de 2000 caracteres.' using errcode = 'P0001';
  end if;

  select * into v_f from public.ferramentas where id = p_ferramenta for update;
  if not found then
    raise exception 'A ferramenta não existe.' using errcode = 'P0001';
  end if;
  if v_f.arquivada then
    raise exception 'A ferramenta está arquivada. Restaure-a primeiro.' using errcode = 'P0001';
  end if;
  if v_f.disponibilidade = 'indisponivel'
     and v_f.motivo_indisponibilidade = p_motivo
     and v_f.nota_indisponibilidade is not distinct from v_nota then
    raise exception 'A ferramenta já está indisponível com este motivo e esta nota.' using errcode = 'P0001';
  end if;

  v_rotulo := case p_motivo
    when 'em_reparacao' then 'em reparação'
    when 'abatida' then 'abatida'
    when 'perdida' then 'perdida'
    else 'incompleta'
  end;

  if v_f.disponibilidade = 'em_uso' then
    update public.utilizacoes
    set devolvido_em = now(),
        devolvido_por = (select auth.uid()),
        notas_devolucao = 'Devolução forçada: ferramenta marcada como indisponível (' || v_rotulo || ').'
    where ferramenta_id = p_ferramenta and devolvido_em is null;
  end if;

  update public.ferramentas
  set disponibilidade = 'indisponivel',
      motivo_indisponibilidade = p_motivo,
      nota_indisponibilidade = v_nota,
      utilizador_em_posse = null
  where id = p_ferramenta;

  insert into public.historico_estado (ferramenta_id, tipo, estado_anterior, estado_novo, motivo, nota, autor_id)
  values (p_ferramenta, 'disponibilidade', v_f.disponibilidade::text, 'indisponivel', p_motivo, v_nota, (select auth.uid()));
end;
$$;

-- ---------------------------------------------------------------------
-- Voltar a disponível (nota opcional)
-- ---------------------------------------------------------------------
create or replace function public.tornar_disponivel(
  p_ferramenta uuid,
  p_nota       text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_f public.ferramentas;
begin
  if not public.e_gestor() then
    raise exception 'Apenas administradores e responsáveis podem tornar ferramentas disponíveis.' using errcode = '42501';
  end if;

  select * into v_f from public.ferramentas where id = p_ferramenta for update;
  if not found then
    raise exception 'A ferramenta não existe.' using errcode = 'P0001';
  end if;
  if v_f.arquivada then
    raise exception 'A ferramenta está arquivada. Restaure-a primeiro.' using errcode = 'P0001';
  end if;
  if v_f.disponibilidade <> 'indisponivel' then
    raise exception 'A ferramenta não está indisponível.' using errcode = 'P0001';
  end if;

  update public.ferramentas
  set disponibilidade = 'disponivel',
      motivo_indisponibilidade = null,
      nota_indisponibilidade = null
  where id = p_ferramenta;

  insert into public.historico_estado (ferramenta_id, tipo, estado_anterior, estado_novo, motivo, nota, autor_id)
  values (p_ferramenta, 'disponibilidade', 'indisponivel', 'disponivel', v_f.motivo_indisponibilidade,
          left(nullif(trim(p_nota), ''), 2000), (select auth.uid()));
end;
$$;

-- ---------------------------------------------------------------------
-- Registar o estado de conservação (nota opcional)
-- ---------------------------------------------------------------------
create or replace function public.registar_conservacao(
  p_ferramenta uuid,
  p_estado     public.estado_conservacao,
  p_nota       text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_f public.ferramentas;
begin
  if not public.e_gestor() then
    raise exception 'Apenas administradores e responsáveis podem registar o estado de conservação.' using errcode = '42501';
  end if;

  select * into v_f from public.ferramentas where id = p_ferramenta for update;
  if not found then
    raise exception 'A ferramenta não existe.' using errcode = 'P0001';
  end if;
  if v_f.arquivada then
    raise exception 'A ferramenta está arquivada. Restaure-a primeiro.' using errcode = 'P0001';
  end if;
  if v_f.estado_conservacao = p_estado then
    raise exception 'A ferramenta já está registada com este estado de conservação.' using errcode = 'P0001';
  end if;

  update public.ferramentas set estado_conservacao = p_estado where id = p_ferramenta;

  insert into public.historico_estado (ferramenta_id, tipo, estado_anterior, estado_novo, nota, autor_id)
  values (p_ferramenta, 'conservacao', v_f.estado_conservacao::text, p_estado::text,
          left(nullif(trim(p_nota), ''), 2000), (select auth.uid()));
end;
$$;

revoke execute on function public.marcar_indisponivel(uuid, public.motivo_indisponibilidade, text) from public, anon;
revoke execute on function public.tornar_disponivel(uuid, text) from public, anon;
revoke execute on function public.registar_conservacao(uuid, public.estado_conservacao, text) from public, anon;
revoke execute on function public.estado_inicial_ferramenta() from public, anon, authenticated;
revoke execute on function public.ferramenta_tem_historico(uuid) from public, anon;
grant execute on function public.marcar_indisponivel(uuid, public.motivo_indisponibilidade, text) to authenticated;
grant execute on function public.tornar_disponivel(uuid, text) to authenticated;
grant execute on function public.registar_conservacao(uuid, public.estado_conservacao, text) to authenticated;
grant execute on function public.ferramenta_tem_historico(uuid) to authenticated;
