-- =====================================================================
-- Task 10: Reservas informativas
-- Uma reserva só informa os outros de que alguém vai precisar da ferramenta num período.
-- Não bloqueia levantamentos nem impede reservas sobrepostas.
-- Executar no SQL Editor depois de 20261215000007_manutencao.sql
-- =====================================================================

create table public.reservas (
  id             uuid primary key default gen_random_uuid(),
  ferramenta_id  uuid not null,
  utilizador_id  uuid not null,
  inicio         timestamptz not null,
  fim            timestamptz not null,
  notas          text check (char_length(notas) <= 1000),
  cancelada_em   timestamptz,
  cancelada_por  uuid,
  criado_em      timestamptz not null default now(),

  constraint reservas_ferramenta_id_fkey
    foreign key (ferramenta_id) references public.ferramentas (id) on delete restrict,
  constraint reservas_utilizador_id_fkey
    foreign key (utilizador_id) references public.perfis (id) on delete restrict,
  constraint reservas_cancelada_por_fkey
    foreign key (cancelada_por) references public.perfis (id) on delete set null,
  constraint reservas_periodo_valido check (fim > inicio and fim - inicio <= interval '366 days')
);

comment on table public.reservas is 'Reservas informativas de ferramentas. Podem sobrepor-se e nunca bloqueiam levantamentos.';

create index reservas_ferramenta_idx on public.reservas (ferramenta_id, inicio desc);
create index reservas_utilizador_idx on public.reservas (utilizador_id, inicio desc);
-- Reservas ainda por terminar (as que interessam à maioria das consultas)
create index reservas_ativas_idx on public.reservas (fim) where cancelada_em is null;

create trigger auditar_reservas
  after insert or update or delete on public.reservas
  for each row execute function public.registar_auditoria();

-- Só leitura direta; criar e cancelar passam pelas funções abaixo
alter table public.reservas enable row level security;
revoke all on public.reservas from anon, authenticated;
grant select on public.reservas to authenticated;
create policy reservas_ler on public.reservas for select to authenticated using (public.e_ativo());

-- ---------------------------------------------------------------------
-- Criar reserva (qualquer utilizador ativo, para si próprio)
-- ---------------------------------------------------------------------
create or replace function public.criar_reserva(
  p_ferramenta uuid,
  p_inicio     timestamptz,
  p_fim        timestamptz,
  p_notas      text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
begin
  if not public.e_ativo() then
    raise exception 'Não tem permissão para criar reservas.' using errcode = '42501';
  end if;
  if p_inicio is null or p_fim is null then
    raise exception 'Indique o início e o fim da reserva.' using errcode = 'P0001';
  end if;
  if p_fim <= p_inicio then
    raise exception 'O fim da reserva tem de ser depois do início.' using errcode = 'P0001';
  end if;
  if p_fim <= now() then
    raise exception 'O fim da reserva tem de ser no futuro.' using errcode = 'P0001';
  end if;
  if p_fim - p_inicio > interval '366 days' then
    raise exception 'Uma reserva não pode durar mais de 366 dias.' using errcode = 'P0001';
  end if;
  if not exists (select 1 from public.ferramentas where id = p_ferramenta and not arquivada) then
    raise exception 'A ferramenta não existe ou está arquivada.' using errcode = 'P0001';
  end if;

  insert into public.reservas (ferramenta_id, utilizador_id, inicio, fim, notas)
  values (p_ferramenta, (select auth.uid()), p_inicio, p_fim, nullif(trim(p_notas), ''))
  returning id into v_id;

  return v_id;
end;
$$;

-- ---------------------------------------------------------------------
-- Cancelar reserva: o autor, ou administrador e responsável
-- ---------------------------------------------------------------------
create or replace function public.cancelar_reserva(p_reserva uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_r public.reservas;
begin
  if not public.e_ativo() then
    raise exception 'Não tem permissão para cancelar reservas.' using errcode = '42501';
  end if;

  select * into v_r from public.reservas where id = p_reserva for update;
  if not found then
    raise exception 'A reserva não existe.' using errcode = 'P0001';
  end if;
  if v_r.utilizador_id is distinct from (select auth.uid()) and not public.e_gestor() then
    raise exception 'Só o autor da reserva, ou um responsável ou administrador, a pode cancelar.' using errcode = '42501';
  end if;
  if v_r.cancelada_em is not null then
    raise exception 'A reserva já foi cancelada.' using errcode = 'P0001';
  end if;
  if v_r.fim <= now() then
    raise exception 'A reserva já terminou.' using errcode = 'P0001';
  end if;

  update public.reservas
  set cancelada_em = now(), cancelada_por = (select auth.uid())
  where id = p_reserva;
end;
$$;

-- Ferramentas com reservas têm histórico: são arquivadas em vez de apagadas
create or replace function public.ferramenta_tem_historico(p_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.anexos where ferramenta_id = p_id)
      or exists (select 1 from public.utilizacoes where ferramenta_id = p_id)
      or exists (select 1 from public.eventos_manutencao where ferramenta_id = p_id)
      or exists (select 1 from public.reservas where ferramenta_id = p_id)
      or exists (
        select 1 from public.historico_estado
        where ferramenta_id = p_id and not (tipo = 'conservacao' and estado_anterior is null)
      )
$$;

revoke execute on function public.criar_reserva(uuid, timestamptz, timestamptz, text) from public, anon;
revoke execute on function public.cancelar_reserva(uuid) from public, anon;
revoke execute on function public.ferramenta_tem_historico(uuid) from public, anon;
grant execute on function public.criar_reserva(uuid, timestamptz, timestamptz, text) to authenticated;
grant execute on function public.cancelar_reserva(uuid) to authenticated;
grant execute on function public.ferramenta_tem_historico(uuid) to authenticated;
