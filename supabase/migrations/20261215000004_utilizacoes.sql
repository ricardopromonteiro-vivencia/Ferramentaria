-- =====================================================================
-- Task 6: Levantamento, devolução e atribuição de ferramentas
-- Executar no SQL Editor depois de 20261215000003_fotos_e_anexos.sql
-- =====================================================================

-- ---------------------------------------------------------------------
-- Tabela de utilizações (histórico de quem teve cada ferramenta)
-- ---------------------------------------------------------------------
create table public.utilizacoes (
  id                  uuid primary key default gen_random_uuid(),
  ferramenta_id       uuid not null,
  utilizador_id       uuid not null,
  registado_por       uuid,
  inicio              timestamptz not null default now(),
  devolucao_prevista  timestamptz,
  indeterminada       boolean not null default false,
  devolvido_em        timestamptz,
  devolvido_por       uuid,
  notas               text check (char_length(notas) <= 1000),
  notas_devolucao     text check (char_length(notas_devolucao) <= 1000),
  criado_em           timestamptz not null default now(),

  constraint utilizacoes_ferramenta_id_fkey
    foreign key (ferramenta_id) references public.ferramentas (id) on delete restrict,
  constraint utilizacoes_utilizador_id_fkey
    foreign key (utilizador_id) references public.perfis (id) on delete restrict,
  constraint utilizacoes_registado_por_fkey
    foreign key (registado_por) references public.perfis (id) on delete set null,
  constraint utilizacoes_devolvido_por_fkey
    foreign key (devolvido_por) references public.perfis (id) on delete set null,

  -- Ou há data prevista, ou a entrega é indeterminada
  constraint utilizacoes_entrega_coerente check (indeterminada = (devolucao_prevista is null)),
  constraint utilizacoes_devolucao_apos_inicio check (devolvido_em is null or devolvido_em >= inicio)
);

comment on table public.utilizacoes is 'Cada linha é um período em que uma ferramenta esteve na posse de um utilizador.';

-- No máximo uma utilização aberta por ferramenta (garante a consistência mesmo com pedidos simultâneos)
create unique index utilizacoes_uma_aberta on public.utilizacoes (ferramenta_id) where devolvido_em is null;
create index utilizacoes_ferramenta_idx on public.utilizacoes (ferramenta_id, inicio desc);
create index utilizacoes_utilizador_idx on public.utilizacoes (utilizador_id, inicio desc);
create index utilizacoes_atrasadas_idx on public.utilizacoes (devolucao_prevista) where devolvido_em is null;

create trigger auditar_utilizacoes
  after insert or update or delete on public.utilizacoes
  for each row execute function public.registar_auditoria();

-- Só leitura direta; as alterações passam pelas funções abaixo
alter table public.utilizacoes enable row level security;
revoke all on public.utilizacoes from anon, authenticated;
grant select on public.utilizacoes to authenticated;

-- Todos os utilizadores ativos veem quem tem cada ferramenta e quando prevê devolvê-la
create policy utilizacoes_ler on public.utilizacoes for select to authenticated using (public.e_ativo());

-- Ferramentas com utilizações ou anexos têm histórico: são arquivadas em vez de apagadas
create or replace function public.ferramenta_tem_historico(p_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.anexos where ferramenta_id = p_id)
      or exists (select 1 from public.utilizacoes where ferramenta_id = p_id)
$$;

-- ---------------------------------------------------------------------
-- Função interna: abre uma utilização (não é exposta à aplicação)
-- ---------------------------------------------------------------------
create or replace function public.abrir_utilizacao(
  p_ferramenta   uuid,
  p_utilizador   uuid,
  p_prevista     timestamptz,
  p_indeterminada boolean,
  p_notas        text,
  p_transferir   boolean
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_f    public.ferramentas;
  v_id   uuid;
  v_nome text;
begin
  if p_indeterminada and p_prevista is not null then
    raise exception 'Escolha uma data prevista de entrega ou entrega indeterminada, não ambas.' using errcode = 'P0001';
  end if;
  if not p_indeterminada and p_prevista is null then
    raise exception 'Indique a data prevista de entrega ou escolha entrega indeterminada.' using errcode = 'P0001';
  end if;
  if p_prevista is not null and p_prevista <= now() then
    raise exception 'A data prevista de entrega tem de ser futura.' using errcode = 'P0001';
  end if;

  -- Bloqueia a linha: dois levantamentos em simultâneo ficam em fila
  select * into v_f from public.ferramentas where id = p_ferramenta for update;
  if not found then
    raise exception 'A ferramenta não existe.' using errcode = 'P0001';
  end if;
  if v_f.arquivada then
    raise exception 'A ferramenta está arquivada.' using errcode = 'P0001';
  end if;
  if v_f.disponibilidade = 'indisponivel' then
    raise exception 'A ferramenta está indisponível e não pode ser levantada.' using errcode = 'P0001';
  end if;

  if v_f.disponibilidade = 'em_uso' then
    if v_f.utilizador_em_posse = p_utilizador then
      raise exception 'A ferramenta já está na posse deste utilizador.' using errcode = 'P0001';
    end if;
    if not p_transferir then
      select nome into v_nome from public.perfis where id = v_f.utilizador_em_posse;
      raise exception 'A ferramenta já está na posse de %.', coalesce(v_nome, 'outro utilizador') using errcode = 'P0001';
    end if;
    update public.utilizacoes
    set devolvido_em = now(),
        devolvido_por = (select auth.uid()),
        notas_devolucao = 'Transferida para outro utilizador.'
    where ferramenta_id = p_ferramenta and devolvido_em is null;
  end if;

  insert into public.utilizacoes (ferramenta_id, utilizador_id, registado_por, devolucao_prevista, indeterminada, notas)
  values (p_ferramenta, p_utilizador, (select auth.uid()), p_prevista, p_indeterminada, nullif(trim(p_notas), ''))
  returning id into v_id;

  update public.ferramentas
  set disponibilidade = 'em_uso', utilizador_em_posse = p_utilizador
  where id = p_ferramenta;

  return v_id;
end;
$$;

-- ---------------------------------------------------------------------
-- Levantar: qualquer utilizador ativo, para si próprio
-- ---------------------------------------------------------------------
create or replace function public.levantar_ferramenta(
  p_ferramenta         uuid,
  p_devolucao_prevista timestamptz default null,
  p_indeterminada      boolean default false,
  p_notas              text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.e_ativo() then
    raise exception 'Não tem permissão para levantar ferramentas.' using errcode = '42501';
  end if;
  return public.abrir_utilizacao(p_ferramenta, (select auth.uid()), p_devolucao_prevista, p_indeterminada, p_notas, false);
end;
$$;

-- ---------------------------------------------------------------------
-- Atribuir: administrador e responsável, a qualquer utilizador ativo.
-- Se a ferramenta estiver na posse de outra pessoa, é transferida.
-- ---------------------------------------------------------------------
create or replace function public.atribuir_ferramenta(
  p_ferramenta         uuid,
  p_utilizador         uuid,
  p_devolucao_prevista timestamptz default null,
  p_indeterminada      boolean default false,
  p_notas              text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.e_gestor() then
    raise exception 'Apenas administradores e responsáveis podem atribuir ferramentas.' using errcode = '42501';
  end if;
  if not exists (select 1 from public.perfis where id = p_utilizador and ativo) then
    raise exception 'O utilizador não existe ou a conta está desativada.' using errcode = 'P0001';
  end if;
  return public.abrir_utilizacao(p_ferramenta, p_utilizador, p_devolucao_prevista, p_indeterminada, p_notas, true);
end;
$$;

-- ---------------------------------------------------------------------
-- Devolver: quem tem a ferramenta, ou administrador e responsável
-- ---------------------------------------------------------------------
create or replace function public.devolver_ferramenta(
  p_ferramenta uuid,
  p_notas      text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_f public.ferramentas;
begin
  if not public.e_ativo() then
    raise exception 'Não tem permissão para devolver ferramentas.' using errcode = '42501';
  end if;

  select * into v_f from public.ferramentas where id = p_ferramenta for update;
  if not found then
    raise exception 'A ferramenta não existe.' using errcode = 'P0001';
  end if;
  if v_f.disponibilidade <> 'em_uso' then
    raise exception 'A ferramenta não está em uso.' using errcode = 'P0001';
  end if;
  if v_f.utilizador_em_posse is distinct from (select auth.uid()) and not public.e_gestor() then
    raise exception 'Só quem tem a ferramenta, ou um responsável ou administrador, pode registar a devolução.' using errcode = '42501';
  end if;

  update public.utilizacoes
  set devolvido_em = now(),
      devolvido_por = (select auth.uid()),
      notas_devolucao = nullif(trim(p_notas), '')
  where ferramenta_id = p_ferramenta and devolvido_em is null;

  update public.ferramentas
  set disponibilidade = 'disponivel', utilizador_em_posse = null
  where id = p_ferramenta;
end;
$$;

revoke execute on function public.abrir_utilizacao(uuid, uuid, timestamptz, boolean, text, boolean) from public, anon, authenticated;
revoke execute on function public.levantar_ferramenta(uuid, timestamptz, boolean, text) from public, anon;
revoke execute on function public.atribuir_ferramenta(uuid, uuid, timestamptz, boolean, text) from public, anon;
revoke execute on function public.devolver_ferramenta(uuid, text) from public, anon;
revoke execute on function public.ferramenta_tem_historico(uuid) from public, anon;
grant execute on function public.levantar_ferramenta(uuid, timestamptz, boolean, text) to authenticated;
grant execute on function public.atribuir_ferramenta(uuid, uuid, timestamptz, boolean, text) to authenticated;
grant execute on function public.devolver_ferramenta(uuid, text) to authenticated;
grant execute on function public.ferramenta_tem_historico(uuid) to authenticated;
