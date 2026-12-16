-- =====================================================================
-- Task 4: Categorias, ferramentas e registo de auditoria
-- Executar no SQL Editor depois de 20261215000001_perfis_e_papeis.sql
-- =====================================================================

-- ---------------------------------------------------------------------
-- Utilitário: atualizado_em
-- ---------------------------------------------------------------------
create or replace function public.definir_atualizado_em()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.atualizado_em := now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------
-- Auditoria (só de leitura; preenchida por triggers)
-- ---------------------------------------------------------------------
create table public.auditoria (
  id               bigint generated always as identity primary key,
  tabela           text not null,
  registo_id       text not null,
  acao             text not null check (acao in ('inserir', 'alterar', 'remover')),
  antes            jsonb,
  depois           jsonb,
  campos_alterados text[],
  -- Sem chave estrangeira: o registo mantém-se mesmo que a conta seja apagada
  autor_id         uuid,
  autor_nome       text,
  autor_email      text,
  criado_em        timestamptz not null default now()
);

comment on table public.auditoria is 'Registo de alterações: quem alterou o quê e quando. Não pode ser editado nem apagado.';

create index auditoria_registo_idx on public.auditoria (tabela, registo_id, criado_em desc);
create index auditoria_autor_idx on public.auditoria (autor_id, criado_em desc);
create index auditoria_data_idx on public.auditoria (criado_em desc);

create or replace function public.registar_auditoria()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_antes  jsonb;
  v_depois jsonb;
  v_campos text[];
  v_autor  uuid := (select auth.uid());
  v_nome   text;
  v_email  text;
begin
  if tg_op = 'INSERT' then
    v_depois := to_jsonb(new);
  elsif tg_op = 'UPDATE' then
    v_antes := to_jsonb(old);
    v_depois := to_jsonb(new);
    select array_agg(k order by k) into v_campos
    from jsonb_object_keys(v_depois) as k
    where v_depois -> k is distinct from v_antes -> k
      and k <> 'atualizado_em';
    -- Sem alterações reais: não regista
    if v_campos is null then
      return new;
    end if;
  else
    v_antes := to_jsonb(old);
  end if;

  if v_autor is not null then
    select p.nome, p.email into v_nome, v_email from public.perfis p where p.id = v_autor;
  end if;

  insert into public.auditoria (tabela, registo_id, acao, antes, depois, campos_alterados, autor_id, autor_nome, autor_email)
  values (
    tg_table_name,
    coalesce(v_depois ->> 'id', v_antes ->> 'id'),
    case tg_op when 'INSERT' then 'inserir' when 'UPDATE' then 'alterar' else 'remover' end,
    v_antes,
    v_depois,
    v_campos,
    v_autor,
    coalesce(v_nome, case when v_autor is null then 'Sistema' end),
    v_email
  );
  return coalesce(new, old);
end;
$$;

create or replace function public.impedir_alteracao_auditoria()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception 'O registo de auditoria não pode ser alterado nem apagado.' using errcode = '42501';
end;
$$;

create trigger auditoria_imutavel
  before update or delete on public.auditoria
  for each row execute function public.impedir_alteracao_auditoria();

create trigger auditoria_sem_truncate
  before truncate on public.auditoria
  for each statement execute function public.impedir_alteracao_auditoria();

alter table public.auditoria enable row level security;
revoke all on public.auditoria from anon, authenticated;
grant select on public.auditoria to authenticated;

create policy auditoria_ler
  on public.auditoria for select
  to authenticated
  using (public.e_gestor());

-- Alterações de papéis e estado das contas também ficam auditadas
create trigger auditar_perfis
  after insert or update or delete on public.perfis
  for each row execute function public.registar_auditoria();

-- ---------------------------------------------------------------------
-- Categorias
-- ---------------------------------------------------------------------
create table public.categorias (
  id            uuid primary key default gen_random_uuid(),
  nome          text not null check (char_length(trim(nome)) between 1 and 80),
  criado_em     timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);

create unique index categorias_nome_unico on public.categorias (lower(trim(nome)));

create trigger categorias_atualizado_em
  before update on public.categorias
  for each row execute function public.definir_atualizado_em();

create trigger auditar_categorias
  after insert or update or delete on public.categorias
  for each row execute function public.registar_auditoria();

alter table public.categorias enable row level security;
revoke all on public.categorias from anon, authenticated;
grant select, delete on public.categorias to authenticated;
grant insert (nome), update (nome) on public.categorias to authenticated;

create policy categorias_ler on public.categorias for select to authenticated using (public.e_ativo());
create policy categorias_inserir on public.categorias for insert to authenticated with check (public.e_gestor());
create policy categorias_atualizar on public.categorias for update to authenticated using (public.e_gestor()) with check (public.e_gestor());
create policy categorias_remover on public.categorias for delete to authenticated using (public.e_gestor());

-- ---------------------------------------------------------------------
-- Ferramentas
-- ---------------------------------------------------------------------
create type public.disponibilidade as enum ('disponivel', 'em_uso', 'indisponivel');
create type public.motivo_indisponibilidade as enum ('em_reparacao', 'abatida', 'perdida', 'incompleta');
create type public.estado_conservacao as enum ('novo', 'bom', 'razoavel', 'mau');
create type public.tipo_identificacao as enum ('qr', 'barras', 'nfc');

create table public.ferramentas (
  id                       uuid primary key default gen_random_uuid(),
  nome                     text not null check (char_length(trim(nome)) between 1 and 150),
  categoria_id             uuid not null,
  codigo_interno           text not null check (char_length(trim(codigo_interno)) between 1 and 50),
  id_rastreamento          text check (char_length(id_rastreamento) <= 200),
  tipo_identificacao       public.tipo_identificacao,
  local_fisico             text not null check (char_length(trim(local_fisico)) between 1 and 120),
  peso_kg                  numeric(10, 3) check (peso_kg > 0),
  estado_conservacao       public.estado_conservacao not null default 'bom',
  observacoes              text check (char_length(observacoes) <= 4000),
  disponibilidade          public.disponibilidade not null default 'disponivel',
  motivo_indisponibilidade public.motivo_indisponibilidade,
  nota_indisponibilidade   text,
  utilizador_em_posse      uuid,
  foto_path                text,
  arquivada                boolean not null default false,
  arquivada_em             timestamptz,
  criado_por               uuid default auth.uid(),
  criado_em                timestamptz not null default now(),
  atualizado_em            timestamptz not null default now(),

  constraint ferramentas_categoria_id_fkey
    foreign key (categoria_id) references public.categorias (id) on delete restrict,
  constraint ferramentas_utilizador_em_posse_fkey
    foreign key (utilizador_em_posse) references public.perfis (id) on delete restrict,
  constraint ferramentas_criado_por_fkey
    foreign key (criado_por) references public.perfis (id) on delete set null,

  -- Em uso se e só se tem utilizador em posse
  constraint ferramentas_posse_coerente
    check ((disponibilidade = 'em_uso') = (utilizador_em_posse is not null)),
  -- Indisponível se e só se tem motivo, e a nota é obrigatória
  constraint ferramentas_indisponivel_coerente
    check (
      (disponibilidade = 'indisponivel') = (motivo_indisponibilidade is not null)
      and (disponibilidade <> 'indisponivel' or char_length(trim(coalesce(nota_indisponibilidade, ''))) > 0)
    ),
  -- Identificação: tipo exige valor
  constraint ferramentas_identificacao_coerente
    check (tipo_identificacao is null or id_rastreamento is not null)
);

comment on column public.ferramentas.id_rastreamento is 'Valor lido no QR, código de barras ou tag NFC.';
comment on column public.ferramentas.local_fisico is 'Local onde a ferramenta é guardada na ferramentaria.';

create unique index ferramentas_codigo_unico on public.ferramentas (upper(codigo_interno));
create unique index ferramentas_rastreamento_unico on public.ferramentas (upper(id_rastreamento)) where id_rastreamento is not null;
create index ferramentas_categoria_idx on public.ferramentas (categoria_id);
create index ferramentas_posse_idx on public.ferramentas (utilizador_em_posse) where utilizador_em_posse is not null;
create index ferramentas_disponibilidade_idx on public.ferramentas (disponibilidade) where not arquivada;

-- Normaliza texto: remove espaços, vazio passa a null
create or replace function public.normalizar_ferramenta()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.nome := trim(new.nome);
  new.codigo_interno := trim(new.codigo_interno);
  new.local_fisico := trim(new.local_fisico);
  new.id_rastreamento := nullif(trim(new.id_rastreamento), '');
  new.observacoes := nullif(trim(new.observacoes), '');
  if new.id_rastreamento is null then
    new.tipo_identificacao := null;
  end if;
  if new.arquivada and (tg_op = 'INSERT' or not old.arquivada) then
    new.arquivada_em := now();
  elsif not new.arquivada then
    new.arquivada_em := null;
  end if;
  return new;
end;
$$;

create trigger ferramentas_normalizar
  before insert or update on public.ferramentas
  for each row execute function public.normalizar_ferramenta();

create trigger ferramentas_atualizado_em
  before update on public.ferramentas
  for each row execute function public.definir_atualizado_em();

create trigger auditar_ferramentas
  after insert or update or delete on public.ferramentas
  for each row execute function public.registar_auditoria();

alter table public.ferramentas enable row level security;
revoke all on public.ferramentas from anon, authenticated;
grant select on public.ferramentas to authenticated;
-- Disponibilidade, posse e arquivo só mudam através das funções da aplicação
grant insert (nome, categoria_id, codigo_interno, id_rastreamento, tipo_identificacao, local_fisico,
              peso_kg, estado_conservacao, observacoes, foto_path)
  on public.ferramentas to authenticated;
grant update (nome, categoria_id, codigo_interno, id_rastreamento, tipo_identificacao, local_fisico,
              peso_kg, estado_conservacao, observacoes, foto_path)
  on public.ferramentas to authenticated;

create policy ferramentas_ler on public.ferramentas for select to authenticated using (public.e_ativo());
create policy ferramentas_inserir on public.ferramentas for insert to authenticated with check (public.e_gestor());
create policy ferramentas_atualizar on public.ferramentas for update to authenticated
  using (public.e_gestor()) with check (public.e_gestor());

-- ---------------------------------------------------------------------
-- Remoção: apaga se não tiver histórico, arquiva se tiver
-- ---------------------------------------------------------------------

-- Redefinida nas migrações seguintes, à medida que surgem tabelas de histórico
-- (utilizações, manutenção, estado, reservas, anexos).
create or replace function public.ferramenta_tem_historico(p_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select false
$$;

create or replace function public.remover_ferramenta(p_id uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_disp public.disponibilidade;
begin
  if not public.e_gestor() then
    raise exception 'Apenas administradores e responsáveis podem remover ferramentas.' using errcode = '42501';
  end if;

  select disponibilidade into v_disp from public.ferramentas where id = p_id for update;
  if not found then
    raise exception 'A ferramenta não existe.' using errcode = 'P0001';
  end if;
  if v_disp = 'em_uso' then
    raise exception 'Não é possível remover uma ferramenta em uso. Registe primeiro a devolução.' using errcode = 'P0001';
  end if;

  if public.ferramenta_tem_historico(p_id) then
    update public.ferramentas set arquivada = true where id = p_id;
    return 'arquivada';
  end if;

  delete from public.ferramentas where id = p_id;
  return 'removida';
end;
$$;

create or replace function public.restaurar_ferramenta(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.e_gestor() then
    raise exception 'Apenas administradores e responsáveis podem restaurar ferramentas.' using errcode = '42501';
  end if;
  update public.ferramentas set arquivada = false where id = p_id and arquivada;
  if not found then
    raise exception 'A ferramenta não existe ou não está arquivada.' using errcode = 'P0001';
  end if;
end;
$$;

create or replace function public.arquivar_ferramenta(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.e_gestor() then
    raise exception 'Apenas administradores e responsáveis podem arquivar ferramentas.' using errcode = '42501';
  end if;
  if exists (select 1 from public.ferramentas where id = p_id and disponibilidade = 'em_uso') then
    raise exception 'Não é possível arquivar uma ferramenta em uso. Registe primeiro a devolução.' using errcode = 'P0001';
  end if;
  update public.ferramentas set arquivada = true where id = p_id and not arquivada;
  if not found then
    raise exception 'A ferramenta não existe ou já está arquivada.' using errcode = 'P0001';
  end if;
end;
$$;

revoke execute on function public.ferramenta_tem_historico(uuid) from public, anon;
revoke execute on function public.remover_ferramenta(uuid) from public, anon;
revoke execute on function public.restaurar_ferramenta(uuid) from public, anon;
revoke execute on function public.arquivar_ferramenta(uuid) from public, anon;
grant execute on function public.ferramenta_tem_historico(uuid) to authenticated;
grant execute on function public.remover_ferramenta(uuid) to authenticated;
grant execute on function public.restaurar_ferramenta(uuid) to authenticated;
grant execute on function public.arquivar_ferramenta(uuid) to authenticated;

revoke execute on function public.registar_auditoria() from public, anon, authenticated;
