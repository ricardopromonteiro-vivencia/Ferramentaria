-- =====================================================================
-- Task 9: Manutenção, inspeção, licenças e alertas por ferramenta
-- Executar no SQL Editor depois de 20261215000006_estado.sql
-- =====================================================================

create type public.tipo_evento_manutencao as enum ('renovacao', 'reparacao', 'inspecao', 'licenca');
create type public.tipo_alerta as enum ('inspecao', 'licenca', 'manutencao');

-- Dias de aviso: entre 1 e 6 valores, cada um entre 1 e 365
create or replace function public.dias_antecedencia_validos(p_dias integer[])
returns boolean
language sql
immutable
parallel safe
set search_path = ''
as $$
  select p_dias is not null
     and coalesce(array_length(p_dias, 1), 0) between 1 and 6
     and not exists (select 1 from unnest(p_dias) as d where d is null or d < 1 or d > 365)
$$;

-- ---------------------------------------------------------------------
-- Registos de manutenção (renovações, reparações, inspeções, licenças)
-- ---------------------------------------------------------------------
create table public.eventos_manutencao (
  id             uuid primary key default gen_random_uuid(),
  ferramenta_id  uuid not null,
  tipo           public.tipo_evento_manutencao not null,
  data           date not null,
  -- Até quando vale (inspeção, licença); vazio quando não se aplica
  validade       date,
  -- Quem fez ou emitiu: técnico, oficina ou entidade
  responsavel    text check (char_length(responsavel) <= 150),
  notas          text check (char_length(notas) <= 2000),
  anexo_id       uuid,
  registado_por  uuid default auth.uid(),
  criado_em      timestamptz not null default now(),

  constraint eventos_manutencao_ferramenta_id_fkey
    foreign key (ferramenta_id) references public.ferramentas (id) on delete restrict,
  constraint eventos_manutencao_anexo_id_fkey
    foreign key (anexo_id) references public.anexos (id) on delete set null,
  constraint eventos_manutencao_registado_por_fkey
    foreign key (registado_por) references public.perfis (id) on delete set null,
  constraint eventos_validade_apos_data check (validade is null or validade >= data)
);

comment on table public.eventos_manutencao is 'Histórico de renovações, reparações, inspeções e licenças de cada ferramenta.';

create index eventos_manutencao_ferramenta_idx on public.eventos_manutencao (ferramenta_id, data desc);

create trigger auditar_eventos_manutencao
  after insert or update or delete on public.eventos_manutencao
  for each row execute function public.registar_auditoria();

alter table public.eventos_manutencao enable row level security;
revoke all on public.eventos_manutencao from anon, authenticated;
grant select, delete on public.eventos_manutencao to authenticated;
-- Criação pela função registar_evento_manutencao; o documento associado não se altera depois
grant update (data, validade, responsavel, notas) on public.eventos_manutencao to authenticated;

create policy eventos_manutencao_ler on public.eventos_manutencao for select to authenticated using (public.e_ativo());
create policy eventos_manutencao_atualizar on public.eventos_manutencao for update to authenticated
  using (public.e_gestor()) with check (public.e_gestor());
create policy eventos_manutencao_remover on public.eventos_manutencao for delete to authenticated using (public.e_gestor());

-- ---------------------------------------------------------------------
-- Alertas por ferramenta: data de vencimento e dias de aviso
-- ---------------------------------------------------------------------
create table public.alertas_config (
  id                 uuid primary key default gen_random_uuid(),
  ferramenta_id      uuid not null,
  tipo               public.tipo_alerta not null,
  data_vencimento    date not null,
  dias_antecedencia  integer[] not null default '{30,15,7}',
  ativo              boolean not null default true,
  criado_por         uuid default auth.uid(),
  criado_em          timestamptz not null default now(),
  atualizado_em      timestamptz not null default now(),

  -- Se a ferramenta for apagada (só sem histórico), os alertas vão com ela
  constraint alertas_config_ferramenta_id_fkey
    foreign key (ferramenta_id) references public.ferramentas (id) on delete cascade,
  constraint alertas_config_criado_por_fkey
    foreign key (criado_por) references public.perfis (id) on delete set null,
  constraint alertas_um_por_tipo unique (ferramenta_id, tipo),
  constraint alertas_dias_validos check (public.dias_antecedencia_validos(dias_antecedencia))
);

comment on table public.alertas_config is 'Alertas de vencimento definidos em cada ferramenta (inspeção, licença, manutenção).';

create index alertas_config_vencimento_idx on public.alertas_config (data_vencimento) where ativo;

-- Guarda os dias de aviso sem repetições, do maior para o menor
create or replace function public.normalizar_alerta()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.dias_antecedencia := (
    select array_agg(distinct d order by d desc) from unnest(new.dias_antecedencia) as d
  );
  return new;
end;
$$;

create trigger alertas_normalizar
  before insert or update on public.alertas_config
  for each row execute function public.normalizar_alerta();

create trigger alertas_atualizado_em
  before update on public.alertas_config
  for each row execute function public.definir_atualizado_em();

create trigger auditar_alertas_config
  after insert or update or delete on public.alertas_config
  for each row execute function public.registar_auditoria();

alter table public.alertas_config enable row level security;
revoke all on public.alertas_config from anon, authenticated;
grant select, delete on public.alertas_config to authenticated;
grant insert (ferramenta_id, tipo, data_vencimento, dias_antecedencia, ativo) on public.alertas_config to authenticated;
grant update (data_vencimento, dias_antecedencia, ativo) on public.alertas_config to authenticated;

create policy alertas_config_ler on public.alertas_config for select to authenticated using (public.e_ativo());
create policy alertas_config_inserir on public.alertas_config for insert to authenticated with check (public.e_gestor());
create policy alertas_config_atualizar on public.alertas_config for update to authenticated
  using (public.e_gestor()) with check (public.e_gestor());
create policy alertas_config_remover on public.alertas_config for delete to authenticated using (public.e_gestor());

-- ---------------------------------------------------------------------
-- Registar um evento; opcionalmente atualiza o alerta com a nova validade
-- (inspeção -> alerta de inspeção, licença -> licença, renovação e reparação -> manutenção)
-- ---------------------------------------------------------------------
create or replace function public.registar_evento_manutencao(
  p_ferramenta       uuid,
  p_tipo             public.tipo_evento_manutencao,
  p_data             date,
  p_validade         date default null,
  p_responsavel      text default null,
  p_notas            text default null,
  p_anexo            uuid default null,
  p_atualizar_alerta boolean default false
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id     uuid;
  v_alerta public.tipo_alerta;
begin
  if not public.e_gestor() then
    raise exception 'Apenas administradores e responsáveis podem registar manutenções.' using errcode = '42501';
  end if;
  if p_data is null then
    raise exception 'Indique a data.' using errcode = 'P0001';
  end if;
  if p_validade is not null and p_validade < p_data then
    raise exception 'A validade não pode ser anterior à data do registo.' using errcode = 'P0001';
  end if;
  if not exists (select 1 from public.ferramentas where id = p_ferramenta) then
    raise exception 'A ferramenta não existe.' using errcode = 'P0001';
  end if;
  if p_anexo is not null and not exists (
    select 1 from public.anexos where id = p_anexo and ferramenta_id = p_ferramenta and tipo <> 'foto'
  ) then
    raise exception 'O documento tem de ser um anexo desta ferramenta.' using errcode = 'P0001';
  end if;

  insert into public.eventos_manutencao (ferramenta_id, tipo, data, validade, responsavel, notas, anexo_id)
  values (p_ferramenta, p_tipo, p_data, p_validade, nullif(trim(p_responsavel), ''), nullif(trim(p_notas), ''), p_anexo)
  returning id into v_id;

  if p_atualizar_alerta and p_validade is not null then
    v_alerta := case p_tipo
      when 'inspecao' then 'inspecao'
      when 'licenca' then 'licenca'
      else 'manutencao'
    end::public.tipo_alerta;

    insert into public.alertas_config (ferramenta_id, tipo, data_vencimento)
    values (p_ferramenta, v_alerta, p_validade)
    on conflict (ferramenta_id, tipo)
    do update set data_vencimento = excluded.data_vencimento, ativo = true;
  end if;

  return v_id;
end;
$$;

-- Ferramentas com registos de manutenção têm histórico: são arquivadas em vez de apagadas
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
      or exists (
        select 1 from public.historico_estado
        where ferramenta_id = p_id and not (tipo = 'conservacao' and estado_anterior is null)
      )
$$;

revoke execute on function public.registar_evento_manutencao(uuid, public.tipo_evento_manutencao, date, date, text, text, uuid, boolean) from public, anon;
grant execute on function public.registar_evento_manutencao(uuid, public.tipo_evento_manutencao, date, date, text, text, uuid, boolean) to authenticated;
revoke execute on function public.ferramenta_tem_historico(uuid) from public, anon;
grant execute on function public.ferramenta_tem_historico(uuid) to authenticated;
revoke execute on function public.dias_antecedencia_validos(integer[]) from public, anon;
grant execute on function public.dias_antecedencia_validos(integer[]) to authenticated;
