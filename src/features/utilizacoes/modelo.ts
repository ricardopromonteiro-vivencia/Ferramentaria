import { differenceInMinutes, format } from 'date-fns'
import { formatarDataHoraCurta } from '../../lib/datas'
import type { Utilizacao } from '../../lib/database.types'

type Pessoa = { id: string; nome: string }

/** Utilização com os nomes das pessoas envolvidas (resultado da consulta com joins). */
export type UtilizacaoDetalhada = Utilizacao & {
  utilizador: Pessoa | null
  registado: Pessoa | null
}

/** Utilização com a ferramenta (página "As minhas ferramentas"). */
export type UtilizacaoComFerramenta = Utilizacao & {
  ferramenta: { id: string; nome: string; codigo_interno: string } | null
}

export type ModoEntrega = 'prevista' | 'indeterminada'

export function emAtraso(
  u: Pick<Utilizacao, 'devolvido_em' | 'devolucao_prevista'>,
  agora: Date = new Date(),
): boolean {
  return !u.devolvido_em && u.devolucao_prevista !== null && new Date(u.devolucao_prevista) < agora
}

export function formatarDuracao(minutos: number): string {
  const total = Math.max(0, Math.floor(minutos))
  if (total < 1) return 'menos de 1 min'
  if (total < 60) return `${total} min`
  const horas = Math.floor(total / 60)
  const min = total % 60
  if (horas < 24) return min ? `${horas} h ${min} min` : `${horas} h`
  const dias = Math.floor(horas / 24)
  const resto = horas % 24
  const rotuloDias = `${dias} ${dias === 1 ? 'dia' : 'dias'}`
  return resto ? `${rotuloDias} ${resto} h` : rotuloDias
}

/** Duração da utilização; se ainda estiver aberta, até agora. */
export function duracaoUtilizacao(
  u: Pick<Utilizacao, 'inicio' | 'devolvido_em'>,
  agora: Date = new Date(),
): string {
  const fim = u.devolvido_em ? new Date(u.devolvido_em) : agora
  return formatarDuracao(differenceInMinutes(fim, new Date(u.inicio)))
}

export function textoPrevisao(u: Pick<Utilizacao, 'indeterminada' | 'devolucao_prevista'>): string {
  if (u.indeterminada || !u.devolucao_prevista) return 'Indeterminada'
  return formatarDataHoraCurta(u.devolucao_prevista)
}

/** Próximas 17:00 (hoje, ou amanhã se já passou): valor sugerido para a devolução prevista. */
export function proximaEntrega(agora: Date): Date {
  const d = new Date(agora)
  d.setHours(17, 0, 0, 0)
  if (d <= agora) d.setDate(d.getDate() + 1)
  return d
}

/** Formato do campo datetime-local: "2026-12-15T17:00". */
export function paraInputLocal(d: Date): string {
  return format(d, "yyyy-MM-dd'T'HH:mm")
}

export function validarEntrega(modo: ModoEntrega, valorLocal: string, agora: Date): string | undefined {
  if (modo === 'indeterminada') return undefined
  if (!valorLocal) return 'Indique a data e hora previstas, ou escolha entrega indeterminada.'
  const data = new Date(valorLocal)
  if (Number.isNaN(data.getTime())) return 'Data inválida.'
  if (data <= agora) return 'A data prevista tem de ser futura.'
  return undefined
}

/** Argumentos da base de dados para a entrega escolhida. */
export function entregaParaRpc(
  modo: ModoEntrega,
  valorLocal: string,
): { p_devolucao_prevista: string | null; p_indeterminada: boolean } {
  if (modo === 'indeterminada') return { p_devolucao_prevista: null, p_indeterminada: true }
  return { p_devolucao_prevista: new Date(valorLocal).toISOString(), p_indeterminada: false }
}
