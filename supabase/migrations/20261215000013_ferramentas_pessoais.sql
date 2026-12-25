-- =====================================================================
-- Ferramentas pessoais (posse permanente)
-- Executar no SQL Editor depois de 20261215000012_calibracao.sql
--
-- Uma ferramenta pessoal pertence a um utilizador (dono_id) e não à ferramentaria.
-- Mantém manutenções, calibrações, licenças, alertas, anexos e auditoria como as outras, mas:
--   * só o dono, os responsáveis e os administradores a veem (também o histórico, os alertas
--     e os ficheiros dela);
--   * não pode ser levantada, atribuída nem reservada;
--   * não conta nas estatísticas de utilização da ferramentaria (dashboard);
--   * os avisos de vencimento vão também para o dono;
--   * o dono só consulta; a gestão continua a ser dos responsáveis e administradores.
-- dono_id vazio = ferramenta da ferramentaria (comportamento anterior).
-- =====================================================================
-- ---------------------------------------------------------------------
-- Coluna e regras
-- ---------------------------------------------------------------------
alter table public.ferramentas add column dono_id uuid;
alter table public.ferramentas
  add constraint ferramentas_dono_id_fkey
    foreign key (dono_id) references public.perfis (id) on delete restrict;
alter table public.ferramentas
  add constraint ferramentas_pessoal_nao_em_uso
    check (dono_id is null or disponibilidade <> 'em_uso');
comment on column public.ferramentas.dono_id is 'Dono de uma ferramenta pessoal (posse permanente). Vazio nas ferramentas da ferramentaria.';
create index ferramentas_dono_idx on public.ferramentas (dono_id) where dono_id is not null;
-- Só se define o dono ao criar (gestor) ou através de definir_dono_ferramenta
grant insert (dono_id) on public.ferramentas to authenticated;
-- O dono tem de ser uma conta ativa
create or replace function public.validar_dono_ferramenta()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.dono_id is not null
     and (tg_op = 'INSERT' or new.dono_id is distinct from old.dono_id)
     and not exists (select 1 from public.perfis where id = new.dono_id and ativo) then
    raise exception 'O utilizador não existe ou a conta está desativada.' using errcode = 'P0001';
  end if;
  return new;
end;
$$;
create trigger ferramentas_validar_dono
  before insert or update of dono_id on public.ferramentas
  for each row execute function public.validar_dono_ferramenta();
-- Impede levantamentos e reservas de ferramentas pessoais, qualquer que seja o caminho
create or replace function public.impedir_ferramenta_pessoal()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if exists (select 1 from public.ferramentas where id = new.ferramenta_id and dono_id is not null) then
    raise exception 'Esta ferramenta é pessoal e não pode ser levantada nem reservada.' using errcode = 'P0001';
  end if;
  return new;
end;
$$;
create trigger utilizacoes_sem_pessoais
  before insert on public.utilizacoes
  for each row execute function public.impedir_ferramenta_pessoal();
create trigger reservas_sem_pessoais
  before insert on public.reservas
  for each row execute function public.impedir_ferramenta_pessoal();
revoke execute on function public.validar_dono_ferramenta() from public, anon, authenticated;
revoke execute on function public.impedir_ferramenta_pessoal() from public, anon, authenticated;
-- ---------------------------------------------------------------------
-- Visibilidade: quem não vê a ferramenta também não vê o que lhe pertence.
-- As subconsultas a public.ferramentas respeitam a política dessa tabela.
-- ---------------------------------------------------------------------
drop policy ferramentas_ler on public.ferramentas;
create policy ferramentas_ler on public.ferramentas for select to authenticated
  using (
    public.e_ativo()
    and (dono_id is null or dono_id = (select auth.uid()) or public.e_gestor())
  );
drop policy anexos_ler on public.anexos;
create policy anexos_ler on public.anexos for select to authenticated
  using (public.e_ativo() and exists (select 1 from public.ferramentas f where f.id = anexos.ferramenta_id));
drop policy utilizacoes_ler on public.utilizacoes;
create policy utilizacoes_ler on public.utilizacoes for select to authenticated
  using (public.e_ativo() and exists (select 1 from public.ferramentas f where f.id = utilizacoes.ferramenta_id));
drop policy historico_estado_ler on public.historico_estado;
create policy historico_estado_ler on public.historico_estado for select to authenticated
  using (public.e_ativo() and exists (select 1 from public.ferramentas f where f.id = historico_estado.ferramenta_id));
drop policy eventos_manutencao_ler on public.eventos_manutencao;
create policy eventos_manutencao_ler on public.eventos_manutencao for select to authenticated
  using (public.e_ativo() and exists (select 1 from public.ferramentas f where f.id = eventos_manutencao.ferramenta_id));
drop policy alertas_config_ler on public.alertas_config;
create policy alertas_config_ler on public.alertas_config for select to authenticated
  using (public.e_ativo() and exists (select 1 from public.ferramentas f where f.id = alertas_config.ferramenta_id));
drop policy reservas_ler on public.reservas;
create policy reservas_ler on public.reservas for select to authenticated
  using (public.e_ativo() and exists (select 1 from public.ferramentas f where f.id = reservas.ferramenta_id));
-- Ficheiros (a primeira pasta do caminho é o id da ferramenta)
drop policy ferramentaria_ler_ficheiros on storage.objects;
create policy ferramentaria_ler_ficheiros
  on storage.objects for select
  to authenticated
  using (
    bucket_id in ('fotos', 'anexos')
    and public.e_ativo()
    and exists (select 1 from public.ferramentas f where f.id::text = (storage.foldername(name))[1])
  );
-- ---------------------------------------------------------------------
-- Passar uma ferramenta para um dono, ou devolvê-la à ferramentaria (p_dono vazio)
-- ---------------------------------------------------------------------
create or replace function public.definir_dono_ferramenta(p_ferramenta uuid, p_dono uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_f public.ferramentas;
begin
  if not public.e_gestor() then
    raise exception 'Apenas administradores e responsáveis podem alterar o dono de uma ferramenta.' using errcode = '42501';
  end if;
  select * into v_f from public.ferramentas where id = p_ferramenta for update;
  if not found then
    raise exception 'A ferramenta não existe.' using errcode = 'P0001';
  end if;
  if v_f.dono_id is not distinct from p_dono then
    return;
  end if;
  if p_dono is not null then
    if v_f.disponibilidade = 'em_uso' then
      raise exception 'A ferramenta está em uso. Registe primeiro a devolução.' using errcode = 'P0001';
    end if;
    if exists (select 1 from public.reservas where ferramenta_id = p_ferramenta and cancelada_em is null and fim > now()) then
      raise exception 'A ferramenta tem reservas por terminar. Cancele-as primeiro.' using errcode = 'P0001';
    end if;
  end if;
  update public.ferramentas set dono_id = p_dono where id = p_ferramenta;
end;
$$;
revoke execute on function public.definir_dono_ferramenta(uuid, uuid) from public, anon;
grant execute on function public.definir_dono_ferramenta(uuid, uuid) to authenticated;
-- ---------------------------------------------------------------------
-- gerar_notificacoes: os avisos de vencimento das ferramentas pessoais
-- vão também para o dono. O resto da função mantém-se como estava.
-- ---------------------------------------------------------------------
create or replace function public.gerar_notificacoes(p_forcar boolean default false)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_hoje  date := (now() at time zone 'Europe/Lisbon')::date;
  v_hora  integer := extract(hour from (now() at time zone 'Europe/Lisbon'))::integer;
  v_total integer := 0;
  v_n     integer;
begin
  if not p_forcar and (v_hora < 8 or v_hora >= 20) then
    return 0;
  end if;

  -- 1. Vencimentos, para administradores e responsáveis ativos e para o dono (ferramentas pessoais)
  insert into public.notificacoes (destinatario_id, tipo, titulo, corpo, url, ferramenta_id, chave)
  select
    p.id,
    'vencimento',
    case c.tipo when 'inspecao' then 'Inspeção' when 'licenca' then 'Licença' else 'Manutenção' end
      || case when c.dias < 0 then ' vencida: ' when c.dias = 0 then ' vence hoje: ' else ' a vencer: ' end
      || c.ferramenta,
    case
      when c.dias < 0 then 'Venceu há ' || (-c.dias) || case when c.dias = -1 then ' dia' else ' dias' end
      when c.dias = 0 then 'Vence hoje'
      when c.dias = 1 then 'Vence amanhã'
      else 'Vence em ' || c.dias || ' dias'
    end || ' (' || to_char(c.data_vencimento, 'DD/MM/YYYY') || ').',
    '/ferramentas/' || c.ferramenta_id || '?separador=manutencao',
    c.ferramenta_id,
    'venc:' || c.alerta_id || ':' || c.data_vencimento || ':' || c.limiar
  from (
    select
      a.id as alerta_id, a.ferramenta_id, f.dono_id, a.tipo, a.data_vencimento, f.nome as ferramenta,
      (a.data_vencimento - v_hoje) as dias,
      -- Limiar de aviso: -1 vencido; 0 no dia; senão o menor aviso configurado que já se aplica
      case
        when a.data_vencimento < v_hoje then -1
        when a.data_vencimento = v_hoje then 0
        else (select min(d) from unnest(a.dias_antecedencia) as d where d >= (a.data_vencimento - v_hoje))
      end as limiar
    from public.alertas_config a
    join public.ferramentas f on f.id = a.ferramenta_id
    where a.ativo and not f.arquivada
  ) c
  cross join public.perfis p
  where c.limiar is not null
    and p.ativo and (p.papel in ('responsavel', 'administrador') or p.id = c.dono_id)
  on conflict (destinatario_id, chave) do nothing;
  get diagnostics v_n = row_count;
  v_total := v_total + v_n;

  -- 2a. Devolução em atraso: o utilizador, todos os dias
  insert into public.notificacoes (destinatario_id, tipo, titulo, corpo, url, ferramenta_id, chave)
  select
    u.utilizador_id,
    'atraso',
    'Devolução em atraso: ' || f.nome,
    'Devia ter devolvido até ' || to_char(u.devolucao_prevista at time zone 'Europe/Lisbon', 'DD/MM/YYYY HH24:MI') || '.',
    '/minhas',
    u.ferramenta_id,
    'atraso:' || u.id || ':' || v_hoje
  from public.utilizacoes u
  join public.ferramentas f on f.id = u.ferramenta_id
  join public.perfis p on p.id = u.utilizador_id and p.ativo
  where u.devolvido_em is null and u.devolucao_prevista < now() and not f.arquivada
  on conflict (destinatario_id, chave) do nothing;
  get diagnostics v_n = row_count;
  v_total := v_total + v_n;

  -- 2b. Devolução em atraso: a gestão, uma vez
  insert into public.notificacoes (destinatario_id, tipo, titulo, corpo, url, ferramenta_id, chave)
  select
    g.id,
    'atraso',
    'Devolução em atraso: ' || f.nome,
    coalesce(h.nome, 'Um utilizador') || ' devia ter devolvido até '
      || to_char(u.devolucao_prevista at time zone 'Europe/Lisbon', 'DD/MM/YYYY HH24:MI') || '.',
    '/ferramentas/' || u.ferramenta_id || '?separador=utilizacao',
    u.ferramenta_id,
    'atraso:' || u.id
  from public.utilizacoes u
  join public.ferramentas f on f.id = u.ferramenta_id
  left join public.perfis h on h.id = u.utilizador_id
  cross join public.perfis g
  where u.devolvido_em is null and u.devolucao_prevista < now() and not f.arquivada
    and g.ativo and g.papel in ('responsavel', 'administrador')
    and g.id <> u.utilizador_id
  on conflict (destinatario_id, chave) do nothing;
  get diagnostics v_n = row_count;
  v_total := v_total + v_n;

  -- 3a. Reserva em conflito: quem tem a ferramenta
  insert into public.notificacoes (destinatario_id, tipo, titulo, corpo, url, ferramenta_id, chave)
  select
    f.utilizador_em_posse,
    'conflito_reserva',
    'Reserva a começar: ' || f.nome,
    coalesce(r_u.nome, 'Um utilizador') || ' reservou esta ferramenta a partir de '
      || to_char(r.inicio at time zone 'Europe/Lisbon', 'DD/MM/YYYY HH24:MI') || '. Devolva-a quando puder.',
    '/minhas',
    f.id,
    'reserva:' || r.id
  from public.reservas r
  join public.ferramentas f on f.id = r.ferramenta_id
  left join public.perfis r_u on r_u.id = r.utilizador_id
  where r.cancelada_em is null and r.inicio <= now() and r.fim > now()
    and f.disponibilidade = 'em_uso' and f.utilizador_em_posse <> r.utilizador_id and not f.arquivada
  on conflict (destinatario_id, chave) do nothing;
  get diagnostics v_n = row_count;
  v_total := v_total + v_n;

  -- 3b. Reserva em conflito: a gestão
  insert into public.notificacoes (destinatario_id, tipo, titulo, corpo, url, ferramenta_id, chave)
  select
    g.id,
    'conflito_reserva',
    'Reserva em conflito: ' || f.nome,
    coalesce(r_u.nome, 'Um utilizador') || ' tem a reserva em curso, mas a ferramenta está na posse de '
      || coalesce(h.nome, 'outro utilizador') || '.',
    '/ferramentas/' || f.id || '?separador=reservas',
    f.id,
    'reserva:' || r.id
  from public.reservas r
  join public.ferramentas f on f.id = r.ferramenta_id
  left join public.perfis r_u on r_u.id = r.utilizador_id
  left join public.perfis h on h.id = f.utilizador_em_posse
  cross join public.perfis g
  where r.cancelada_em is null and r.inicio <= now() and r.fim > now()
    and f.disponibilidade = 'em_uso' and f.utilizador_em_posse <> r.utilizador_id and not f.arquivada
    and g.ativo and g.papel in ('responsavel', 'administrador')
    and g.id <> f.utilizador_em_posse
  on conflict (destinatario_id, chave) do nothing;
  get diagnostics v_n = row_count;
  v_total := v_total + v_n;

  return v_total;
end;
$$;

-- ---------------------------------------------------------------------
-- dashboard_utilizacao: as ferramentas pessoais ficam fora das estatísticas de utilização
-- da ferramentaria. Os vencimentos continuam a incluí-las.
-- ---------------------------------------------------------------------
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
    where not f.arquivada and f.dono_id is null and f.criado_em < v_fim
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
    'ferramentas_total', (select count(*) from public.ferramentas where not arquivada and dono_id is null),
    'ferramentas_em_uso', (select count(*) from public.ferramentas where not arquivada and dono_id is null and disponibilidade = 'em_uso'),
    'ferramentas_disponiveis', (select count(*) from public.ferramentas where not arquivada and dono_id is null and disponibilidade = 'disponivel'),
    'ferramentas_indisponiveis', (select count(*) from public.ferramentas where not arquivada and dono_id is null and disponibilidade = 'indisponivel')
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
    where not f.arquivada and f.dono_id is null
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
    where not f.arquivada and f.dono_id is null and f.disponibilidade = 'indisponivel' and f.motivo_indisponibilidade is not null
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
