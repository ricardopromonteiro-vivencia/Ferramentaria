-- =====================================================================
-- Task 13: Dashboard de utilização
-- Executar no SQL Editor depois de 20261215000010_notificacoes.sql
--
-- dashboard_utilizacao(desde, ate) devolve num só pedido todos os indicadores, em JSON:
--   periodo, resumo, mais_requisitadas, por_categoria, por_utilizador, serie,
--   sem_uso, indisponiveis_por_motivo, vencimentos, atrasos
--
-- Definições:
--   * Requisição: uma utilização que começou dentro do período (inclui transferências).
--   * Tempo médio: média das utilizações concluídas (já devolvidas) que começaram no período.
--   * Taxa de ocupação: tempo em uso a dividir pelo tempo disponível para uso, nas ferramentas não
--     arquivadas, dentro do período (nunca depois de agora, e só desde que a ferramenta existe).
--   * Sem uso: ferramentas não arquivadas sem qualquer utilização durante o período.
--   * Estado atual, sem filtro de período: indisponíveis, vencimentos, atrasos e totais de ferramentas.
-- Todas as durações vêm em segundos. O período é [desde, ate): o fim é exclusivo.
-- =====================================================================

create or replace function public.dashboard_utilizacao(p_desde timestamptz, p_ate timestamptz)
returns jsonb
language plpgsql
stable
security invoker
set search_path = ''
as $$
declare
  v_agora    timestamptz := now();
  v_hoje     date := (now() at time zone 'Europe/Lisbon')::date;
  v_fim      timestamptz;
  v_semanal  boolean;

  v_requisicoes integer;
  v_concluidas  integer;
  v_em_curso    integer;
  v_media       numeric;
  v_uso         numeric;
  v_disponivel  numeric;

  v_resumo     jsonb;
  v_mais       jsonb;
  v_categorias jsonb;
  v_utiliz     jsonb;
  v_serie      jsonb;
  v_sem_uso    jsonb;
  v_indisp     jsonb;
  v_venc       jsonb;
  v_atrasos    jsonb;
begin
  if not public.e_gestor() then
    raise exception 'Apenas administradores e responsáveis podem ver o dashboard.' using errcode = '42501';
  end if;
  if p_desde is null or p_ate is null or p_ate <= p_desde then
    raise exception 'Indique um período válido.' using errcode = 'P0001';
  end if;
  if p_ate - p_desde > interval '400 days' then
    raise exception 'O período não pode ter mais de 400 dias.' using errcode = 'P0001';
  end if;

  -- O futuro ainda não aconteceu: o período efetivo acaba agora, no máximo
  v_fim := greatest(least(p_ate, v_agora), p_desde);
  v_semanal := (p_ate - p_desde) > interval '92 days';

  -- Requisições, utilizações concluídas e tempo médio
  select count(*),
         count(*) filter (where u.devolvido_em is not null),
         count(*) filter (where u.devolvido_em is null),
         avg(extract(epoch from (u.devolvido_em - u.inicio))) filter (where u.devolvido_em is not null)
    into v_requisicoes, v_concluidas, v_em_curso, v_media
  from public.utilizacoes u
  where u.inicio >= p_desde and u.inicio < p_ate;

  -- Taxa de ocupação: tempo em uso a dividir pelo tempo disponível para uso
  with janela as (
    select f.id, greatest(p_desde, f.criado_em) as ini, v_fim as fim
    from public.ferramentas f
    where not f.arquivada and f.criado_em < v_fim
  ),
  uso as (
    select greatest(u.inicio, j.ini) as ini, least(coalesce(u.devolvido_em, v_agora), j.fim) as fim
    from public.utilizacoes u
    join janela j on j.id = u.ferramenta_id
    where u.inicio < j.fim and coalesce(u.devolvido_em, v_agora) > j.ini
  )
  select
    coalesce((select sum(extract(epoch from (fim - ini))) from uso), 0),
    coalesce((select sum(extract(epoch from (fim - ini))) from janela), 0)
  into v_uso, v_disponivel;

  v_resumo := jsonb_build_object(
    'requisicoes', v_requisicoes,
    'concluidas', v_concluidas,
    'em_curso', v_em_curso,
    'tempo_medio_segundos', v_media,
    'ocupacao', case when v_disponivel > 0 then round(v_uso / v_disponivel, 6) else null end,
    -- Estado atual das ferramentas (não depende do período)
    'ferramentas_total', (select count(*) from public.ferramentas where not arquivada),
    'ferramentas_em_uso', (select count(*) from public.ferramentas where not arquivada and disponibilidade = 'em_uso'),
    'ferramentas_disponiveis', (select count(*) from public.ferramentas where not arquivada and disponibilidade = 'disponivel'),
    'ferramentas_indisponiveis', (select count(*) from public.ferramentas where not arquivada and disponibilidade = 'indisponivel')
  );

  -- Ferramentas mais requisitadas (10)
  select coalesce(jsonb_agg(
           jsonb_build_object(
             'ferramenta_id', t.id, 'nome', t.nome, 'codigo_interno', t.codigo_interno, 'categoria', t.categoria,
             'requisicoes', t.requisicoes, 'tempo_medio_segundos', t.tempo_medio, 'tempo_total_segundos', t.tempo_total
           ) order by t.requisicoes desc, t.tempo_total desc, t.nome),
         '[]'::jsonb)
    into v_mais
  from (
    select f.id, f.nome, f.codigo_interno, c.nome as categoria,
           count(*) as requisicoes,
           avg(extract(epoch from (u.devolvido_em - u.inicio))) filter (where u.devolvido_em is not null) as tempo_medio,
           coalesce(sum(extract(epoch from (u.devolvido_em - u.inicio))) filter (where u.devolvido_em is not null), 0) as tempo_total
    from public.utilizacoes u
    join public.ferramentas f on f.id = u.ferramenta_id
    join public.categorias c on c.id = f.categoria_id
    where u.inicio >= p_desde and u.inicio < p_ate
    group by f.id, f.nome, f.codigo_interno, c.nome
    order by count(*) desc, 7 desc, f.nome
    limit 10
  ) t;

  -- Por categoria
  select coalesce(jsonb_agg(
           jsonb_build_object(
             'categoria', t.categoria, 'requisicoes', t.requisicoes, 'tempo_medio_segundos', t.tempo_medio
           ) order by t.requisicoes desc, t.categoria),
         '[]'::jsonb)
    into v_categorias
  from (
    select c.nome as categoria,
           count(*) as requisicoes,
           avg(extract(epoch from (u.devolvido_em - u.inicio))) filter (where u.devolvido_em is not null) as tempo_medio
    from public.utilizacoes u
    join public.ferramentas f on f.id = u.ferramenta_id
    join public.categorias c on c.id = f.categoria_id
    where u.inicio >= p_desde and u.inicio < p_ate
    group by c.id, c.nome
  ) t;

  -- Utilizadores com mais levantamentos (10)
  select coalesce(jsonb_agg(
           jsonb_build_object(
             'utilizador_id', t.id, 'nome', t.nome, 'requisicoes', t.requisicoes, 'tempo_total_segundos', t.tempo_total
           ) order by t.requisicoes desc, t.tempo_total desc, t.nome),
         '[]'::jsonb)
    into v_utiliz
  from (
    select p.id, p.nome,
           count(*) as requisicoes,
           coalesce(sum(extract(epoch from (u.devolvido_em - u.inicio))) filter (where u.devolvido_em is not null), 0) as tempo_total
    from public.utilizacoes u
    join public.perfis p on p.id = u.utilizador_id
    where u.inicio >= p_desde and u.inicio < p_ate
    group by p.id, p.nome
    order by count(*) desc, 4 desc, p.nome
    limit 10
  ) t;

  -- Requisições ao longo do tempo: por dia, ou por semana (segunda-feira) se o período passar de 92 dias
  select coalesce(jsonb_agg(
           jsonb_build_object('dia', to_char(d.dia, 'YYYY-MM-DD'), 'requisicoes', coalesce(c.n, 0)) order by d.dia),
         '[]'::jsonb)
    into v_serie
  from (
    select g::date as dia
    from generate_series(
      case when v_semanal then date_trunc('week', p_desde at time zone 'Europe/Lisbon')
           else date_trunc('day', p_desde at time zone 'Europe/Lisbon') end,
      date_trunc('day', (p_ate - interval '1 second') at time zone 'Europe/Lisbon'),
      case when v_semanal then interval '7 days' else interval '1 day' end
    ) as g
  ) d
  left join (
    select case when v_semanal then date_trunc('week', u.inicio at time zone 'Europe/Lisbon')::date
                else (u.inicio at time zone 'Europe/Lisbon')::date end as dia,
           count(*) as n
    from public.utilizacoes u
    where u.inicio >= p_desde and u.inicio < p_ate
    group by 1
  ) c on c.dia = d.dia;

  -- Ferramentas sem qualquer utilização no período (as 20 sem uso há mais tempo)
  with sem as (
    select f.id, f.nome, f.codigo_interno,
           (select max(u.inicio) from public.utilizacoes u where u.ferramenta_id = f.id) as ultimo_uso
    from public.ferramentas f
    where not f.arquivada
      and f.criado_em < v_fim
      and not exists (
        select 1 from public.utilizacoes u
        where u.ferramenta_id = f.id
          and u.inicio < v_fim
          and coalesce(u.devolvido_em, v_agora) > p_desde
      )
  )
  select jsonb_build_object(
           'total', (select count(*) from sem),
           'lista', coalesce((
             select jsonb_agg(
                      jsonb_build_object(
                        'ferramenta_id', s.id, 'nome', s.nome, 'codigo_interno', s.codigo_interno, 'ultimo_uso', s.ultimo_uso
                      ) order by s.ultimo_uso nulls first, s.nome)
             from (select * from sem order by ultimo_uso nulls first, nome limit 20) s
           ), '[]'::jsonb))
    into v_sem_uso;

  -- Indisponíveis por motivo (estado atual)
  select coalesce(jsonb_object_agg(t.motivo, t.n), '{}'::jsonb)
    into v_indisp
  from (
    select f.motivo_indisponibilidade::text as motivo, count(*) as n
    from public.ferramentas f
    where not f.arquivada and f.disponibilidade = 'indisponivel' and f.motivo_indisponibilidade is not null
    group by 1
  ) t;

  -- Vencimentos (estado atual): como na aplicação, "a vencer" começa no primeiro aviso
  select jsonb_build_object(
           'vencidos', count(*) filter (where x.dias < 0),
           'a_vencer', count(*) filter (where x.dias >= 0 and x.dias <= x.primeiro_aviso),
           'em_dia', count(*) filter (where x.dias > x.primeiro_aviso))
    into v_venc
  from (
    select (a.data_vencimento - v_hoje) as dias,
           (select max(d) from unnest(a.dias_antecedencia) as d) as primeiro_aviso
    from public.alertas_config a
    join public.ferramentas f on f.id = a.ferramenta_id
    where a.ativo and not f.arquivada
  ) x;

  -- Devoluções em atraso (estado atual): as 10 mais antigas
  select jsonb_build_object(
           'total', count(*),
           'lista', coalesce((
             select jsonb_agg(
                      jsonb_build_object(
                        'ferramenta_id', t.ferramenta_id, 'nome', t.nome, 'codigo_interno', t.codigo_interno,
                        'utilizador', t.utilizador, 'devolucao_prevista', t.devolucao_prevista
                      ) order by t.devolucao_prevista)
             from (
               select u2.ferramenta_id, f2.nome, f2.codigo_interno, p2.nome as utilizador, u2.devolucao_prevista
               from public.utilizacoes u2
               join public.ferramentas f2 on f2.id = u2.ferramenta_id
               left join public.perfis p2 on p2.id = u2.utilizador_id
               where u2.devolvido_em is null and u2.devolucao_prevista < v_agora and not f2.arquivada
               order by u2.devolucao_prevista
               limit 10
             ) t
           ), '[]'::jsonb))
    into v_atrasos
  from public.utilizacoes u
  join public.ferramentas f on f.id = u.ferramenta_id
  where u.devolvido_em is null and u.devolucao_prevista < v_agora and not f.arquivada;

  return jsonb_build_object(
    'periodo', jsonb_build_object('desde', p_desde, 'ate', p_ate, 'fim_efetivo', v_fim, 'semanal', v_semanal),
    'resumo', v_resumo,
    'mais_requisitadas', v_mais,
    'por_categoria', v_categorias,
    'por_utilizador', v_utiliz,
    'serie', jsonb_build_object('granularidade', case when v_semanal then 'semana' else 'dia' end, 'pontos', v_serie),
    'sem_uso', v_sem_uso,
    'indisponiveis_por_motivo', v_indisp,
    'vencimentos', v_venc,
    'atrasos', v_atrasos
  );
end;
$$;

revoke execute on function public.dashboard_utilizacao(timestamptz, timestamptz) from public, anon;
grant execute on function public.dashboard_utilizacao(timestamptz, timestamptz) to authenticated;
