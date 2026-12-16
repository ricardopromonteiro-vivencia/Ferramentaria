-- =====================================================================
-- Agendar as notificações (executar uma única vez, depois da migração 0010)
--
-- ANTES DE EXECUTAR
--   1. Supabase > Database > Extensions: ativar "pg_cron" e "pg_net".
--   2. Substituir abaixo:
--        <REFERENCIA_DO_PROJETO>  por winbvnfguubvjxohtcpo
--        <SEGREDO_DO_AGENDAMENTO> por um texto longo e aleatório (o mesmo que vai guardar como
--                                 CRON_SECRET na Edge Function; ver docs/notificacoes.md)
--   3. Não grave este ficheiro com o segredo preenchido no repositório.
--
-- As horas do pg_cron são UTC. Os avisos só são criados entre as 08:00 e as 20:00 de Lisboa
-- (a própria função controla o horário), por isso a frequência pode ser constante.
-- =====================================================================

-- Avisos automáticos (vencimentos, devoluções em atraso, reservas em conflito): de 15 em 15 minutos
select cron.schedule(
  'ferramentaria-gerar-notificacoes',
  '*/15 * * * *',
  $$ select public.gerar_notificacoes(); $$
);

-- Envio de push: de 2 em 2 minutos, a Edge Function envia os avisos por enviar
select cron.schedule(
  'ferramentaria-enviar-push',
  '*/2 * * * *',
  $$
    select net.http_post(
      url := 'https://<REFERENCIA_DO_PROJETO>.supabase.co/functions/v1/enviar-push',
      headers := jsonb_build_object(
        'Content-Type', 'application/json',
        'x-cron-secret', '<SEGREDO_DO_AGENDAMENTO>'
      ),
      body := '{}'::jsonb,
      timeout_milliseconds := 20000
    );
  $$
);

-- Limpeza semanal: apaga avisos com mais de 180 dias (domingo, 03:30 UTC)
select cron.schedule(
  'ferramentaria-limpar-notificacoes',
  '30 3 * * 0',
  $$ select public.limpar_notificacoes(); $$
);

-- Ver o que ficou agendado:
--   select jobid, jobname, schedule, active from cron.job where jobname like 'ferramentaria-%';
-- Ver as últimas execuções:
--   select jobname, status, return_message, start_time from cron.job_run_details d
--   join cron.job j using (jobid) where j.jobname like 'ferramentaria-%' order by start_time desc limit 20;
-- Remover um agendamento:
--   select cron.unschedule('ferramentaria-enviar-push');
