import { addDays, startOfDay, subMonths } from 'date-fns'
import { formatarDuracao } from '../utilizacoes/modelo'

export const MAX_DIAS_PERIODO = 400

export type PredefinicaoPeriodo = '7d' | '30d' | '90d' | '12m' | 'personalizado'

export const ROTULOS_PERIODO: Record<PredefinicaoPeriodo, string> = {
  '7d': 'Últimos 7 dias',
  '30d': 'Últimos 30 dias',
  '90d': 'Últimos 90 dias',
  '12m': 'Últimos 12 meses',
  personalizado: 'Personalizado',
}

export type Periodo = { desde: Date; ate: Date }

/** Períodos predefinidos: do início do dia de partida até ao início de amanhã (limite exclusivo). */
export function periodoPredefinido(p: Exclude<PredefinicaoPeriodo, 'personalizado'>, agora: Date): Periodo {
  const ate = startOfDay(addDays(agora, 1))
  const hoje = startOfDay(agora)
  const desde = p === '7d' ? addDays(hoje, -6) : p === '30d' ? addDays(hoje, -29) : p === '90d' ? addDays(hoje, -89) : addDays(startOfDay(subMonths(agora, 12)), 1)
  return { desde, ate }
}

/** Converte duas datas (AAAA-MM-DD, inclusivas) num período. */
export function periodoDeDatas(desde: string, ate: string): Periodo | undefined {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(desde) || !/^\d{4}-\d{2}-\d{2}$/.test(ate)) return undefined
  const [a, m, d] = desde.split('-').map(Number)
  const [a2, m2, d2] = ate.split('-').map(Number)
  return { desde: new Date(a, m - 1, d), ate: addDays(new Date(a2, m2 - 1, d2), 1) }
}

export function validarPeriodo(p: Periodo | undefined): string | undefined {
  if (!p) return 'Indique as duas datas.'
  if (p.ate <= p.desde) return 'A data final não pode ser anterior à inicial.'
  if ((p.ate.getTime() - p.desde.getTime()) / 86_400_000 > MAX_DIAS_PERIODO + 1) {
    return `O período não pode ser superior a ${MAX_DIAS_PERIODO} dias.`
  }
  return undefined
}

export function formatarSegundos(segundos: number | null | undefined): string {
  if (segundos === null || segundos === undefined) return '-'
  return formatarDuracao(segundos / 60)
}

export function formatarPercentagem(fracao: number | null | undefined): string {
  if (fracao === null || fracao === undefined) return '-'
  return `${(fracao * 100).toLocaleString('pt-PT', { maximumFractionDigits: 1 })} %`
}

/** Largura (0 a 100) de uma barra relativamente ao maior valor da lista. */
export function larguraBarra(valor: number, maximo: number): number {
  if (maximo <= 0 || valor <= 0) return 0
  return Math.max(2, Math.min(100, (valor / maximo) * 100))
}

export type FerramentaRanking = {
  ferramenta_id: string
  nome: string
  codigo_interno: string
  categoria: string | null
  requisicoes: number
  tempo_medio_segundos: number | null
  tempo_total_segundos: number
}

export type Dashboard = {
  periodo: { desde: string; ate: string; fim_efetivo: string; semanal: boolean }
  resumo: {
    requisicoes: number
    concluidas: number
    em_curso: number
    tempo_medio_segundos: number | null
    ocupacao: number | null
    ferramentas_total: number
    ferramentas_em_uso: number
    ferramentas_disponiveis: number
    ferramentas_indisponiveis: number
  }
  mais_requisitadas: FerramentaRanking[]
  por_categoria: Array<{ categoria: string; requisicoes: number; tempo_medio_segundos: number | null }>
  por_utilizador: Array<{ utilizador_id: string; nome: string; requisicoes: number; tempo_total_segundos: number }>
  serie: { granularidade: 'dia' | 'semana'; pontos: Array<{ dia: string; requisicoes: number }> }
  sem_uso: {
    total: number
    lista: Array<{ ferramenta_id: string; nome: string; codigo_interno: string; ultimo_uso: string | null }>
  }
  indisponiveis_por_motivo: Record<string, number>
  vencimentos: { vencidos: number; a_vencer: number; em_dia: number }
  atrasos: {
    total: number
    lista: Array<{
      ferramenta_id: string
      nome: string
      codigo_interno: string
      utilizador: string | null
      devolucao_prevista: string
    }>
  }
}
