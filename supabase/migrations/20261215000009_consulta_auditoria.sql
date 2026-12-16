-- =====================================================================
-- Task 11: Consulta da auditoria, com filtros e paginação
-- Executar no SQL Editor depois de 20261215000008_reservas.sql
-- =====================================================================

create index if not exists auditoria_tabela_idx on public.auditoria (tabela, criado_em desc);

-- Corre com as permissões de quem consulta (security invoker): a regra de acesso da tabela
-- auditoria aplica-se, por isso só administrador e responsável obtêm linhas.
create or replace function public.listar_auditoria(
  p_desde      timestamptz default null,
  p_ate        timestamptz default null,
  p_tabela     text default null,
  p_acao       text default null,
  p_autor      uuid default null,
  p_ferramenta uuid default null,
  p_limite     integer default 25,
  p_desvio     integer default 0
)
returns table (
  id               bigint,
  tabela           text,
  registo_id       text,
  acao             text,
  antes            jsonb,
  depois           jsonb,
  campos_alterados text[],
  autor_id         uuid,
  autor_nome       text,
  autor_email      text,
  criado_em        timestamptz,
  total            bigint
)
language sql
stable
security invoker
set search_path = ''
as $$
  select
    a.id, a.tabela, a.registo_id, a.acao, a.antes, a.depois, a.campos_alterados,
    a.autor_id, a.autor_nome, a.autor_email, a.criado_em,
    count(*) over () as total
  from public.auditoria a
  where (p_desde is null or a.criado_em >= p_desde)
    and (p_ate is null or a.criado_em < p_ate)
    and (p_tabela is null or a.tabela = p_tabela)
    and (p_acao is null or a.acao = p_acao)
    and (p_autor is null or a.autor_id = p_autor)
    -- Da ferramenta: ela própria, ou registos que lhe pertencem (utilizações, manutenção, anexos, reservas...)
    and (
      p_ferramenta is null
      or (a.tabela = 'ferramentas' and a.registo_id = p_ferramenta::text)
      or a.depois ->> 'ferramenta_id' = p_ferramenta::text
      or a.antes ->> 'ferramenta_id' = p_ferramenta::text
    )
  order by a.criado_em desc, a.id desc
  limit least(greatest(p_limite, 1), 100)
  offset greatest(p_desvio, 0)
$$;

revoke execute on function public.listar_auditoria(timestamptz, timestamptz, text, text, uuid, uuid, integer, integer) from public, anon;
grant execute on function public.listar_auditoria(timestamptz, timestamptz, text, text, uuid, uuid, integer, integer) to authenticated;
