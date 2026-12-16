import type { ResultadoEnvio, Subscricao } from './webpush.ts'

/** Uma linha devolvida por reservar_notificacoes_push: um aviso e um dos dispositivos do destinatário. */
export type LinhaPendente = {
  notificacao_id: string
  titulo: string
  corpo: string
  url: string | null
  subscricao_id: string | null
  endpoint: string | null
  p256dh: string | null
  auth: string | null
}

export type Enviar = (subscricao: Subscricao, payload: string) => Promise<ResultadoEnvio>

export type Resumo = {
  /** Avisos dados por tratados: enviados, ou sem dispositivos, ou só com dispositivos expirados. */
  concluidas: string[]
  /** Dispositivos a apagar. */
  expiradas: string[]
  enviados: number
  falhas: number
}

/** O que o service worker recebe e mostra. */
export function montarPayload(l: Pick<LinhaPendente, 'notificacao_id' | 'titulo' | 'corpo' | 'url'>): string {
  return JSON.stringify({ titulo: l.titulo, corpo: l.corpo, url: l.url ?? '/notificacoes', tag: l.notificacao_id })
}

type Tarefa = { notificacaoId: string; subscricaoId: string; subscricao: Subscricao; payload: string }

/**
 * Envia cada aviso para todos os dispositivos do destinatário.
 * Um aviso fica concluído se chegou a pelo menos um dispositivo, se não há dispositivos,
 * ou se todos expiraram. Se só houve falhas que podem passar, fica por concluir (volta a tentar-se,
 * até 3 vezes, controlado pela base de dados).
 */
export async function processar(linhas: LinhaPendente[], enviar: Enviar, simultaneos = 10): Promise<Resumo> {
  const notificacoes = new Map<string, LinhaPendente>()
  const tarefas: Tarefa[] = []
  for (const l of linhas) {
    if (!notificacoes.has(l.notificacao_id)) notificacoes.set(l.notificacao_id, l)
    if (l.subscricao_id && l.endpoint && l.p256dh && l.auth) {
      tarefas.push({
        notificacaoId: l.notificacao_id,
        subscricaoId: l.subscricao_id,
        subscricao: { endpoint: l.endpoint, p256dh: l.p256dh, auth: l.auth },
        payload: montarPayload(l),
      })
    }
  }

  // Envio em lotes, para não abrir centenas de ligações ao mesmo tempo
  const resultados: Array<{ tarefa: Tarefa; resultado: ResultadoEnvio }> = []
  for (let i = 0; i < tarefas.length; i += simultaneos) {
    const lote = tarefas.slice(i, i + simultaneos)
    const feitos = await Promise.all(
      lote.map(async (tarefa) => {
        try {
          return { tarefa, resultado: await enviar(tarefa.subscricao, tarefa.payload) }
        } catch {
          return { tarefa, resultado: 'erro' as ResultadoEnvio }
        }
      }),
    )
    resultados.push(...feitos)
  }

  const expiradas = [...new Set(resultados.filter((r) => r.resultado === 'expirada').map((r) => r.tarefa.subscricaoId))]
  const concluidas: string[] = []
  for (const id of notificacoes.keys()) {
    const dela = resultados.filter((r) => r.tarefa.notificacaoId === id)
    const semDispositivos = dela.length === 0
    const chegou = dela.some((r) => r.resultado === 'enviado')
    const todasExpiradas = dela.every((r) => r.resultado === 'expirada')
    if (semDispositivos || chegou || todasExpiradas) concluidas.push(id)
  }

  return {
    concluidas,
    expiradas,
    enviados: resultados.filter((r) => r.resultado === 'enviado').length,
    falhas: resultados.filter((r) => r.resultado === 'erro').length,
  }
}
