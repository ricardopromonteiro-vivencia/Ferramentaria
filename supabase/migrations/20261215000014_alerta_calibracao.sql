-- Tipo de alerta "Calibração".
-- Executar no SQL Editor depois de 20261215000013_ferramentas_pessoais.sql.
--
-- O novo valor do enum fica numa migração própria, como em 0012: um valor acrescentado
-- não pode ser usado na mesma transação. Aqui só aparece dentro de funções, que o
-- Postgres avalia quando são executadas.
--
-- Alterações:
--   * tipo_alerta ganha 'calibracao'.
--   * registar_evento_manutencao: um registo de calibração com validade atualiza o alerta de
--     calibração (antes atualizava o de manutenção).
--   * gerar_notificacoes: o título do aviso passa a dizer "Calibração" nesses alertas.
--     O resto da função mantém-se como estava.

alter type public.tipo_alerta add value if not exists 'calibracao';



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
      when 'calibracao' then 'calibracao'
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
    case c.tipo when 'inspecao' then 'Inspeção' when 'licenca' then 'Licença' when 'calibracao' then 'Calibração' else 'Manutenção' end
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
