-- =====================================================================
-- Reforço de segurança (auditoria)
-- Executar no SQL Editor depois de 20261215000016_estado_ao_atribuir.sql
--
--   1. Limite de pedidos (rate limiting) no servidor: tabela limites_pedidos e consumir_limite().
--   2. Notificações push: o endereço do dispositivo só pode ser de um serviço de push conhecido
--      (Chrome/Edge/Android, Firefox, Safari, Windows). Antes aceitava qualquer endereço https, e a
--      Edge Function faz um pedido a esse endereço (SSRF). Máximo de 10 dispositivos por utilizador.
--   3. Notificação de teste limitada a 5 por hora por utilizador.
--   4. Funções de trigger deixam de ser executáveis pelos papéis da API.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. Limite de pedidos
-- ---------------------------------------------------------------------
create table if not exists public.limites_pedidos (
  chave         text primary key check (char_length(chave) <= 200),
  janela_inicio timestamptz not null default now(),
  total         integer not null default 0
);

comment on table public.limites_pedidos is 'Contadores do limite de pedidos (janela fixa). Só acessível por funções do servidor.';

alter table public.limites_pedidos enable row level security;
revoke all on public.limites_pedidos from anon, authenticated;

-- Conta um pedido na janela e devolve true se ainda está dentro do limite.
-- Atómica: pedidos simultâneos não passam o limite.
create or replace function public.consumir_limite(p_chave text, p_max integer, p_janela interval)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_total integer;
begin
  if p_chave is null or p_max is null or p_max < 1 or p_janela is null or p_janela <= interval '0' then
    raise exception 'Parâmetros do limite inválidos.' using errcode = 'P0001';
  end if;

  insert into public.limites_pedidos as l (chave, janela_inicio, total)
  values (p_chave, now(), 1)
  on conflict (chave) do update
    set janela_inicio = case when l.janela_inicio <= now() - p_janela then now() else l.janela_inicio end,
        total         = case when l.janela_inicio <= now() - p_janela then 1 else l.total + 1 end
  returning total into v_total;

  -- Limpeza ocasional de contadores antigos
  if random() < 0.02 then
    delete from public.limites_pedidos where janela_inicio < now() - interval '2 days';
  end if;

  return v_total <= p_max;
end;
$$;

revoke execute on function public.consumir_limite(text, integer, interval) from public, anon, authenticated;
grant execute on function public.consumir_limite(text, integer, interval) to service_role;

-- ---------------------------------------------------------------------
-- 2. Push: só serviços de push conhecidos
-- ---------------------------------------------------------------------
-- O endereço tem de ser exatamente https://<serviço>/..., sem utilizador, palavra-passe nem desvios
-- do género https://fcm.googleapis.com@outro.sitio/. Linhas antigas ficam como estão (NOT VALID);
-- a Edge Function também recusa estes endereços antes de os contactar.
alter table public.push_subscricoes
  drop constraint if exists push_subscricoes_endpoint_servico;

alter table public.push_subscricoes
  add constraint push_subscricoes_endpoint_servico
  check (endpoint ~ '^https://(fcm\.googleapis\.com|([a-z0-9-]+\.)+push\.services\.mozilla\.com|([a-z0-9-]+\.)+notify\.windows\.com|([a-z0-9-]+\.)*push\.apple\.com)(:443)?/')
  not valid;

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
  v_id  uuid;
  v_uid uuid := (select auth.uid());
begin
  if not public.e_ativo() then
    raise exception 'Não tem permissão para ativar notificações.' using errcode = '42501';
  end if;

  if p_endpoint is null
     or char_length(p_endpoint) > 1000
     or p_endpoint !~ '^https://(fcm\.googleapis\.com|([a-z0-9-]+\.)+push\.services\.mozilla\.com|([a-z0-9-]+\.)+notify\.windows\.com|([a-z0-9-]+\.)*push\.apple\.com)(:443)?/'
  then
    raise exception 'Este dispositivo ou navegador não é suportado para notificações.' using errcode = 'P0001';
  end if;

  if (select count(*) from public.push_subscricoes where utilizador_id = v_uid and endpoint <> p_endpoint) >= 10 then
    raise exception 'Já tem 10 dispositivos com notificações ativas. Desative-as noutro dispositivo primeiro.' using errcode = 'P0001';
  end if;

  insert into public.push_subscricoes (utilizador_id, endpoint, p256dh, auth, agente)
  values (v_uid, p_endpoint, p_p256dh, p_auth, left(p_agente, 300))
  on conflict (endpoint) do update
    set utilizador_id = excluded.utilizador_id,
        p256dh = excluded.p256dh,
        auth = excluded.auth,
        agente = excluded.agente
  returning id into v_id;
  return v_id;
end;
$$;

-- ---------------------------------------------------------------------
-- 3. Notificação de teste: no máximo 5 por hora
-- ---------------------------------------------------------------------
create or replace function public.enviar_notificacao_teste()
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id  uuid;
  v_uid uuid := (select auth.uid());
begin
  if not public.e_ativo() then
    raise exception 'Não tem permissão para enviar notificações de teste.' using errcode = '42501';
  end if;
  if not public.consumir_limite('teste:' || v_uid::text, 5, interval '1 hour') then
    raise exception 'Pediu demasiados testes seguidos. Aguarde um pouco e tente novamente.' using errcode = 'P0001';
  end if;
  insert into public.notificacoes (destinatario_id, tipo, titulo, corpo, url, chave)
  values (
    v_uid, 'teste', 'Notificação de teste',
    'Se está a ver esta mensagem, as notificações estão a funcionar neste dispositivo.',
    '/notificacoes', 'teste:' || gen_random_uuid()::text
  )
  returning id into v_id;
  return v_id;
end;
$$;

-- ---------------------------------------------------------------------
-- 4. Funções de trigger: não são chamáveis pela API
-- (os triggers continuam a funcionar: o Postgres não verifica EXECUTE ao disparar um trigger)
-- ---------------------------------------------------------------------
revoke execute on function public.definir_atualizado_em() from public, anon, authenticated;
revoke execute on function public.normalizar_alerta() from public, anon, authenticated;
revoke execute on function public.normalizar_ferramenta() from public, anon, authenticated;
revoke execute on function public.impedir_alteracao_auditoria() from public, anon, authenticated;
revoke execute on function public.proteger_perfil() from public, anon, authenticated;
