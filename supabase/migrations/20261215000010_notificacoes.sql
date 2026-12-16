-- =====================================================================
-- Task 12: Notificações dentro da aplicação e push
-- Executar no SQL Editor depois de 20261215000009_consulta_auditoria.sql
--
-- O que faz:
--   * notificacoes: avisos de cada utilizador (centro de notificações da aplicação)
--   * push_subscricoes: dispositivos que aceitaram notificações push
--   * gerar_notificacoes(): cria os avisos automáticos (vencimentos, atrasos, reservas em conflito)
--   * transferência de uma ferramenta: avisa quem a tinha
--   * fila de envio de push, lida pela Edge Function "enviar-push"
-- O agendamento fica em supabase/scripts/agendar_notificacoes.sql.
-- =====================================================================

-- ---------------------------------------------------------------------
-- Notificações
-- ---------------------------------------------------------------------
create table public.notificacoes (
  id               uuid primary key default gen_random_uuid(),
  destinatario_id  uuid not null,
  tipo             text not null check (tipo in ('vencimento', 'atraso', 'conflito_reserva', 'transferencia', 'teste')),
  titulo           text not null check (char_length(titulo) between 1 and 200),
  corpo            text not null check (char_length(corpo) <= 500),
  -- Caminho dentro da aplicação, por exemplo /ferramentas/<id>
  url              text,
  ferramenta_id    uuid,
  -- Identifica o aviso para nunca o repetir ao mesmo destinatário
  chave            text not null,
  criada_em        timestamptz not null default now(),
  lida_em          timestamptz,
  push_enviado_em  timestamptz,
  push_tentativas  integer not null default 0,

  constraint notificacoes_destinatario_id_fkey
    foreign key (destinatario_id) references public.perfis (id) on delete cascade,
  constraint notificacoes_ferramenta_id_fkey
    foreign key (ferramenta_id) references public.ferramentas (id) on delete cascade,
  constraint notificacoes_chave_unica unique (destinatario_id, chave)
);

comment on table public.notificacoes is 'Avisos para cada utilizador. A chave impede avisos repetidos.';

create index notificacoes_destinatario_idx on public.notificacoes (destinatario_id, criada_em desc);
create index notificacoes_por_ler_idx on public.notificacoes (destinatario_id) where lida_em is null;
create index notificacoes_push_pendente_idx on public.notificacoes (criada_em) where push_enviado_em is null;

alter table public.notificacoes enable row level security;
revoke all on public.notificacoes from anon, authenticated;
grant select on public.notificacoes to authenticated;
create policy notificacoes_ler on public.notificacoes for select to authenticated
  using (destinatario_id = (select auth.uid()));

-- ---------------------------------------------------------------------
-- Dispositivos com push ativado
-- ---------------------------------------------------------------------
create table public.push_subscricoes (
  id             uuid primary key default gen_random_uuid(),
  utilizador_id  uuid not null,
  endpoint       text not null,
  p256dh         text not null,
  auth           text not null,
  agente         text,
  criada_em      timestamptz not null default now(),

  constraint push_subscricoes_utilizador_id_fkey
    foreign key (utilizador_id) references public.perfis (id) on delete cascade,
  constraint push_subscricoes_endpoint_unico unique (endpoint),
  constraint push_subscricoes_endpoint_valido check (endpoint like 'https://%' and char_length(endpoint) <= 1000),
  constraint push_subscricoes_chaves_validas check (char_length(p256dh) = 87 and char_length(auth) = 22)
);

create index push_subscricoes_utilizador_idx on public.push_subscricoes (utilizador_id);

alter table public.push_subscricoes enable row level security;
revoke all on public.push_subscricoes from anon, authenticated;
grant select (id, utilizador_id, agente, criada_em) on public.push_subscricoes to authenticated;
create policy push_subscricoes_ler on public.push_subscricoes for select to authenticated
  using (utilizador_id = (select auth.uid()));

-- Guarda o dispositivo atual. Se o mesmo browser passar de um utilizador para outro, passa a pertencer ao novo.
create or replace function public.guardar_subscricao_push(
  p_endpoint text,
  p_p256dh   text,
  p_auth     text,
  p_agente   text default null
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
    raise exception 'Não tem permissão para ativar notificações.' using errcode = '42501';
  end if;

  insert into public.push_subscricoes (utilizador_id, endpoint, p256dh, auth, agente)
  values ((select auth.uid()), p_endpoint, p_p256dh, p_auth, left(p_agente, 300))
  on conflict (endpoint) do update
    set utilizador_id = excluded.utilizador_id,
        p256dh = excluded.p256dh,
        auth = excluded.auth,
        agente = excluded.agente
  returning id into v_id;

  return v_id;
end;
$$;

create or replace function public.remover_subscricao_push(p_endpoint text)
returns void
language sql
security definer
set search_path = ''
as $$
  delete from public.push_subscricoes
  where endpoint = p_endpoint and utilizador_id = (select auth.uid())
$$;

-- ---------------------------------------------------------------------
-- Marcar como lidas (as próprias; sem lista, todas)
-- ---------------------------------------------------------------------
create or replace function public.marcar_notificacoes_lidas(p_ids uuid[] default null)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_n integer;
begin
  update public.notificacoes
  set lida_em = now()
  where destinatario_id = (select auth.uid())
    and lida_em is null
    and (p_ids is null or id = any(p_ids));
  get diagnostics v_n = row_count;
  return v_n;
end;
$$;

-- Notificação de teste para quem a pede (verifica que o push chega ao dispositivo)
create or replace function public.enviar_notificacao_teste()
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
begin
  if not public.e_ativo() then
    raise exception 'Não tem permissão para enviar notificações de teste.' using errcode = '42501';
  end if;
  insert into public.notificacoes (destinatario_id, tipo, titulo, corpo, url, chave)
  values (
    (select auth.uid()), 'teste', 'Notificação de teste',
    'Se está a ver esta mensagem, as notificações estão a funcionar neste dispositivo.',
    '/notificacoes', 'teste:' || gen_random_uuid()::text
  )
  returning id into v_id;
  return v_id;
end;
$$;

-- ---------------------------------------------------------------------
-- Avisos automáticos
--
-- Corre a cada 15 minutos (ver agendar_notificacoes.sql), só entre as 08:00 e as 20:00 de Lisboa,
-- para não enviar avisos de madrugada. Cada aviso tem uma chave: correr várias vezes não repete nada.
--
--   1. Vencimentos: para cada alerta ativo, avisa os administradores e responsáveis no primeiro aviso
--      configurado em que a data já entrou (30, 15, 7 dias...), no dia do vencimento e uma vez
--      quando vence. Se o alerta for criado depois do primeiro aviso, recebe-se o aviso que já se aplica.
--   2. Devolução em atraso: o utilizador é avisado todos os dias até devolver; a gestão, uma vez.
--   3. Reserva em conflito: quando uma reserva começa e a ferramenta ainda está na posse de outra pessoa,
--      avisa essa pessoa e a gestão, uma vez.
--
-- Devolve o número de avisos criados. p_forcar ignora o horário (testes e execução manual).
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

  -- 1. Vencimentos, para administradores e responsáveis ativos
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
      a.id as alerta_id, a.ferramenta_id, a.tipo, a.data_vencimento, f.nome as ferramenta,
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
    and p.ativo and p.papel in ('responsavel', 'administrador')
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

-- Apaga avisos com mais de 180 dias (agendado semanalmente)
create or replace function public.limpar_notificacoes()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_n integer;
begin
  delete from public.notificacoes where criada_em < now() - interval '180 days';
  get diagnostics v_n = row_count;
  return v_n;
end;
$$;

-- ---------------------------------------------------------------------
-- Transferência: avisa quem tinha a ferramenta
-- (abrir_utilizacao da migração 0005, com o aviso acrescentado)
-- ---------------------------------------------------------------------
create or replace function public.abrir_utilizacao(
  p_ferramenta     uuid,
  p_utilizador     uuid,
  p_prevista       timestamptz,
  p_indeterminada  boolean,
  p_notas          text,
  p_posse_esperada uuid
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_f       public.ferramentas;
  v_id      uuid;
  v_antiga  uuid;
  v_atual   text;
  v_novo    text;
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
    if v_f.utilizador_em_posse is distinct from p_posse_esperada then
      select nome into v_atual from public.perfis where id = v_f.utilizador_em_posse;
      raise exception 'A ferramenta mudou de mãos entretanto e está agora na posse de %. Atualize a página e confirme.',
        coalesce(v_atual, 'outro utilizador') using errcode = 'P0001';
    end if;

    -- Transferência: fecha a utilização anterior e avisa quem tinha a ferramenta
    select nome into v_novo from public.perfis where id = p_utilizador;
    update public.utilizacoes
    set devolvido_em = now(),
        devolvido_por = (select auth.uid()),
        notas_devolucao = 'Transferida para ' || coalesce(v_novo, 'outro utilizador') || '.'
    where ferramenta_id = p_ferramenta and devolvido_em is null
    returning id into v_antiga;

    if v_f.utilizador_em_posse is distinct from (select auth.uid()) then
      insert into public.notificacoes (destinatario_id, tipo, titulo, corpo, url, ferramenta_id, chave)
      values (
        v_f.utilizador_em_posse, 'transferencia', 'Ferramenta transferida: ' || v_f.nome,
        coalesce(v_novo, 'Outro utilizador') || ' levantou esta ferramenta. Deixa de a ter registada em seu nome.',
        '/minhas', v_f.id, 'transf:' || v_antiga
      )
      on conflict (destinatario_id, chave) do nothing;
    end if;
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
-- Fila de envio de push (usada só pela Edge Function, com a chave de serviço)
-- ---------------------------------------------------------------------

-- Reserva até p_limite avisos por enviar (cada um, no máximo 3 tentativas, nos últimos 2 dias),
-- com os dispositivos de cada destinatário. "skip locked" evita enviar duas vezes se
-- duas execuções se sobrepuserem. Avisos sem dispositivos aparecem com a subscrição vazia.
create or replace function public.reservar_notificacoes_push(p_limite integer default 50)
returns table (
  notificacao_id uuid,
  titulo         text,
  corpo          text,
  url            text,
  subscricao_id  uuid,
  endpoint       text,
  p256dh         text,
  auth           text
)
language sql
security definer
set search_path = ''
as $$
  with pendentes as (
    select n.id
    from public.notificacoes n
    where n.push_enviado_em is null
      and n.push_tentativas < 3
      and n.criada_em > now() - interval '2 days'
    order by n.criada_em
    limit least(greatest(p_limite, 1), 200)
    for update skip locked
  ),
  marcadas as (
    update public.notificacoes n
    set push_tentativas = n.push_tentativas + 1
    from pendentes p
    where n.id = p.id
    returning n.id, n.destinatario_id, n.titulo, n.corpo, n.url
  )
  select m.id, m.titulo, m.corpo, m.url, s.id, s.endpoint, s.p256dh, s.auth
  from marcadas m
  left join public.push_subscricoes s on s.utilizador_id = m.destinatario_id
$$;

-- Conclui o envio: marca os avisos como enviados e apaga os dispositivos que já não existem
create or replace function public.concluir_envio_push(p_concluidas uuid[], p_expiradas uuid[])
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.notificacoes
  set push_enviado_em = now()
  where id = any(coalesce(p_concluidas, '{}')) and push_enviado_em is null;

  delete from public.push_subscricoes where id = any(coalesce(p_expiradas, '{}'));
end;
$$;

-- ---------------------------------------------------------------------
-- Permissões
-- ---------------------------------------------------------------------
revoke execute on function public.guardar_subscricao_push(text, text, text, text) from public, anon;
revoke execute on function public.remover_subscricao_push(text) from public, anon;
revoke execute on function public.marcar_notificacoes_lidas(uuid[]) from public, anon;
revoke execute on function public.enviar_notificacao_teste() from public, anon;
grant execute on function public.guardar_subscricao_push(text, text, text, text) to authenticated;
grant execute on function public.remover_subscricao_push(text) to authenticated;
grant execute on function public.marcar_notificacoes_lidas(uuid[]) to authenticated;
grant execute on function public.enviar_notificacao_teste() to authenticated;

-- Tarefas internas: só a base de dados (pg_cron) e a Edge Function (chave de serviço)
revoke execute on function public.gerar_notificacoes(boolean) from public, anon, authenticated;
revoke execute on function public.limpar_notificacoes() from public, anon, authenticated;
revoke execute on function public.reservar_notificacoes_push(integer) from public, anon, authenticated;
revoke execute on function public.concluir_envio_push(uuid[], uuid[]) from public, anon, authenticated;
grant execute on function public.reservar_notificacoes_push(integer) to service_role;
grant execute on function public.concluir_envio_push(uuid[], uuid[]) to service_role;
