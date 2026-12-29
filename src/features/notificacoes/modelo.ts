import type { TipoNotificacao } from '../../lib/database.types'

export const ROTULOS_TIPO_NOTIFICACAO: Record<TipoNotificacao, string> = {
  vencimento: 'Vencimento',
  atraso: 'Devolução',
  devolucao_prevista: 'Devolução',
  conflito_reserva: 'Reserva',
  transferencia: 'Transferência',
  teste: 'Teste',
}

/** Só caminhos dentro da aplicação: nunca segue ligações para fora. */
export function destinoSeguro(url: string | null): string {
  return url && url.startsWith('/') && !url.startsWith('//') ? url : '/notificacoes'
}

/** O dispositivo e o browser, em linguagem corrente, a partir do texto técnico do browser. */
export function descreverDispositivo(agente: string | null): string {
  if (!agente) return 'Dispositivo desconhecido'
  const sistema = /Android/.test(agente)
    ? 'Android'
    : /iPhone|iPad|iPod/.test(agente)
      ? 'iPhone ou iPad'
      : /Windows/.test(agente)
        ? 'Windows'
        : /Mac OS X/.test(agente)
          ? 'Mac'
          : /Linux/.test(agente)
            ? 'Linux'
            : 'Outro sistema'
  const browser = /Edg\//.test(agente)
    ? 'Edge'
    : /OPR\//.test(agente)
      ? 'Opera'
      : /Firefox\//.test(agente)
        ? 'Firefox'
        : /Chrome\//.test(agente)
          ? 'Chrome'
          : /Safari\//.test(agente)
            ? 'Safari'
            : 'Outro browser'
  return `${browser} em ${sistema}`
}
