-- =====================================================================
-- Task 2: Perfis, papéis e regras de acesso
-- Executar no Supabase: SQL Editor > New query > colar e correr.
-- =====================================================================

-- Papéis da aplicação
create type public.papel as enum ('utilizador', 'responsavel', 'administrador');

-- ---------------------------------------------------------------------
-- Tabela de perfis (1 para 1 com auth.users)
-- ---------------------------------------------------------------------
create table public.perfis (
  id            uuid primary key references auth.users (id) on delete cascade,
  nome          text not null check (char_length(trim(nome)) between 1 and 120),
  email         text not null,
  papel         public.papel not null default 'utilizador',
  ativo         boolean not null default true,
  criado_em     timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);

comment on table public.perfis is 'Perfil de cada utilizador da aplicação, com papel e estado da conta.';

create unique index perfis_email_unico on public.perfis (lower(email));
create index perfis_papel_ativo_idx on public.perfis (papel) where ativo;

-- ---------------------------------------------------------------------
-- Funções auxiliares de papel (security definer para evitar recursão de RLS)
-- ---------------------------------------------------------------------
create or replace function public.papel_atual()
returns public.papel
language sql
stable
security definer
set search_path = ''
as $$
  select p.papel
  from public.perfis p
  where p.id = (select auth.uid()) and p.ativo
$$;

comment on function public.papel_atual() is 'Papel do utilizador autenticado, ou null se não existir ou estiver desativado.';

create or replace function public.e_ativo()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.papel_atual() is not null
$$;

create or replace function public.e_gestor()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(public.papel_atual() in ('responsavel', 'administrador'), false)
$$;

create or replace function public.e_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(public.papel_atual() = 'administrador', false)
$$;

-- ---------------------------------------------------------------------
-- Criação automática do perfil no registo (papel: utilizador)
-- ---------------------------------------------------------------------
create or replace function public.criar_perfil_novo_utilizador()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.perfis (id, nome, email)
  values (
    new.id,
    left(coalesce(nullif(trim(new.raw_user_meta_data ->> 'nome'), ''), split_part(new.email, '@', 1)), 120),
    lower(new.email)
  );
  return new;
end;
$$;

create trigger ao_criar_utilizador
  after insert on auth.users
  for each row execute function public.criar_perfil_novo_utilizador();

-- Mantém o email do perfil igual ao da conta de autenticação
create or replace function public.sincronizar_email_perfil()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.perfis set email = lower(new.email) where id = new.id;
  return new;
end;
$$;

create trigger ao_alterar_email_utilizador
  after update of email on auth.users
  for each row
  when (old.email is distinct from new.email)
  execute function public.sincronizar_email_perfil();

-- ---------------------------------------------------------------------
-- Proteção de perfis: impede escalada de privilégios e garante 1 admin ativo
-- (security invoker: current_user identifica quem faz o pedido)
-- ---------------------------------------------------------------------
create or replace function public.proteger_perfil()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  admins_restantes integer;
begin
  new.atualizado_em := now();

  if new.id is distinct from old.id then
    raise exception 'Não é permitido alterar o identificador do perfil.' using errcode = '42501';
  end if;

  -- Pedidos feitos pela aplicação (papéis anon/authenticated)
  if current_user in ('authenticated', 'anon') then
    if new.email is distinct from old.email then
      raise exception 'O email só pode ser alterado através da conta de autenticação.' using errcode = '42501';
    end if;
    if (new.papel is distinct from old.papel or new.ativo is distinct from old.ativo)
       and not public.e_admin() then
      raise exception 'Apenas o administrador pode alterar papéis ou o estado das contas.' using errcode = '42501';
    end if;
  end if;

  -- Tem de existir sempre pelo menos um administrador ativo
  if old.papel = 'administrador' and old.ativo
     and (new.papel <> 'administrador' or not new.ativo) then
    perform pg_advisory_xact_lock(hashtext('public.perfis.administradores'));
    select count(*) into admins_restantes
    from public.perfis
    where papel = 'administrador' and ativo and id <> old.id;
    if admins_restantes = 0 then
      raise exception 'Tem de existir pelo menos um administrador ativo.' using errcode = 'P0001';
    end if;
  end if;

  return new;
end;
$$;

create trigger antes_de_atualizar_perfil
  before update on public.perfis
  for each row execute function public.proteger_perfil();

-- ---------------------------------------------------------------------
-- Permissões e RLS
-- ---------------------------------------------------------------------
alter table public.perfis enable row level security;

revoke all on public.perfis from anon;
revoke all on public.perfis from authenticated;
grant select on public.perfis to authenticated;
-- Apenas estas colunas podem ser alteradas pela aplicação
grant update (nome, papel, ativo) on public.perfis to authenticated;

-- Leitura: utilizadores ativos veem todos os perfis (necessário para saber quem tem cada ferramenta).
-- Uma conta desativada só vê o próprio perfil.
create policy perfis_ler
  on public.perfis for select
  to authenticated
  using (public.e_ativo() or id = (select auth.uid()));

-- Atualização do próprio perfil (o trigger limita ao nome)
create policy perfis_atualizar_proprio
  on public.perfis for update
  to authenticated
  using (id = (select auth.uid()) and public.e_ativo())
  with check (id = (select auth.uid()));

-- Atualização de qualquer perfil pelo administrador
create policy perfis_atualizar_admin
  on public.perfis for update
  to authenticated
  using (public.e_admin())
  with check (public.e_admin());

-- Funções auxiliares: só para utilizadores autenticados
revoke execute on function public.papel_atual() from public, anon;
revoke execute on function public.e_ativo() from public, anon;
revoke execute on function public.e_gestor() from public, anon;
revoke execute on function public.e_admin() from public, anon;
grant execute on function public.papel_atual() to authenticated;
grant execute on function public.e_ativo() to authenticated;
grant execute on function public.e_gestor() to authenticated;
grant execute on function public.e_admin() to authenticated;

revoke execute on function public.criar_perfil_novo_utilizador() from public, anon, authenticated;
revoke execute on function public.sincronizar_email_perfil() from public, anon, authenticated;
