// Edge Function "enviar-push": envia por push os avisos por enviar.
//
// É chamada de 2 em 2 minutos pelo pg_cron (ver supabase/scripts/agendar_notificacoes.sql).
// Variáveis necessárias (supabase secrets set ...):
//   CRON_SECRET        segredo partilhado com o agendamento (cabeçalho x-cron-secret)
//   VAPID_PUBLIC_KEY   chave pública VAPID (a mesma de VITE_VAPID_PUBLIC_KEY)
//   VAPID_PRIVATE_KEY  chave privada VAPID
//   VAPID_SUBJECT      contacto, por exemplo mailto:ti@empresa.pt
// SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY já existem nas Edge Functions.
import { createClient } from 'npm:@supabase/supabase-js@2'
import { processar, type LinhaPendente } from './logica.ts'
import { cabecalhoVapid, enviarPush, type ChavesVapid } from './webpush.ts'

const resposta = (corpo: unknown, estado = 200) =>
  new Response(JSON.stringify(corpo), { status: estado, headers: { 'Content-Type': 'application/json' } })

/** Comparação que não revela, pelo tempo de resposta, quantos carateres do segredo estão certos. */
function segredoValido(recebido: string | null, esperado: string | undefined): boolean {
  if (!recebido || !esperado || recebido.length !== esperado.length) return false
  let diferenca = 0
  for (let i = 0; i < esperado.length; i++) diferenca |= recebido.charCodeAt(i) ^ esperado.charCodeAt(i)
  return diferenca === 0
}

Deno.serve(async (pedido) => {
  if (pedido.method !== 'POST') return resposta({ erro: 'Método não permitido.' }, 405)
  if (!segredoValido(pedido.headers.get('x-cron-secret'), Deno.env.get('CRON_SECRET'))) {
    return resposta({ erro: 'Não autorizado.' }, 401)
  }

  const vapid: ChavesVapid = {
    publicKey: Deno.env.get('VAPID_PUBLIC_KEY') ?? '',
    privateKey: Deno.env.get('VAPID_PRIVATE_KEY') ?? '',
    subject: Deno.env.get('VAPID_SUBJECT') ?? '',
  }
  if (!vapid.publicKey || !vapid.privateKey || !vapid.subject) {
    return resposta({ erro: 'Faltam as chaves VAPID nos segredos da função.' }, 500)
  }

  // Chaves mal configuradas: dizer logo, em vez de falhar em cada dispositivo
  try {
    await cabecalhoVapid('https://push.exemplo.pt', vapid)
  } catch (e) {
    return resposta({ erro: `As chaves VAPID dos segredos da função não são válidas: ${(e as Error).message}` }, 500)
  }

  const supabase = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
    auth: { persistSession: false },
  })

  const { data, error } = await supabase.rpc('reservar_notificacoes_push', { p_limite: 50 })
  if (error) return resposta({ erro: error.message }, 500)

  const linhas = (data ?? []) as LinhaPendente[]
  if (linhas.length === 0) return resposta({ avisos: 0, enviados: 0, falhas: 0 })

  const resumo = await processar(linhas, (subscricao, payload) => enviarPush(subscricao, payload, vapid))

  const { error: erroConclusao } = await supabase.rpc('concluir_envio_push', {
    p_concluidas: resumo.concluidas,
    p_expiradas: resumo.expiradas,
  })
  if (erroConclusao) return resposta({ erro: erroConclusao.message }, 500)

  return resposta({
    avisos: new Set(linhas.map((l) => l.notificacao_id)).size,
    concluidos: resumo.concluidas.length,
    enviados: resumo.enviados,
    falhas: resumo.falhas,
    dispositivos_removidos: resumo.expiradas.length,
  })
})
