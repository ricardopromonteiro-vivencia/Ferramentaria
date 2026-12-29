import { addDays, differenceInCalendarDays, format, parseISO } from 'date-fns'
import type { Estado } from '../../components/ui'
import type { AlertaConfig, EventoManutencaoRow, TipoAlerta, TipoEventoManutencao } from '../../lib/database.types'

/** dono só existe nas ferramentas pessoais. */
type Basica = {
  id: string
  nome: string
  codigo_interno: string
  arquivada: boolean
  dono?: { nome: string } | null
}

/** Alerta com a ferramenta a que pertence (página "A vencer e vencidos"). */
export type AlertaComFerramenta = AlertaConfig & { ferramenta: Basica | null }

/** Registo de manutenção com o documento associado. */
export type EventoManutencao = EventoManutencaoRow & {
  anexo: { id: string; nome: string; bucket: 'fotos' | 'anexos'; caminho: string } | null
}

export const ROTULOS_TIPO_ALERTA: Record<TipoAlerta, string> = {
  inspecao: 'Inspeção',
  licenca: 'Licença',
  manutencao: 'Manutenção',
  calibracao: 'Calibração',
}

export const ROTULOS_TIPO_EVENTO: Record<TipoEventoManutencao, string> = {
  renovacao: 'Renovação',
  reparacao: 'Reparação',
  inspecao: 'Inspeção',
  licenca: 'Licença',
  calibracao: 'Calibração',
}

/** Alerta que um registo atualiza quando tem validade. */
export const ALERTA_DO_EVENTO: Record<TipoEventoManutencao, TipoAlerta> = {
  inspecao: 'inspecao',
  licenca: 'licenca',
  renovacao: 'manutencao',
  reparacao: 'manutencao',
  calibracao: 'calibracao',
}

export const DIAS_AVISO_POR_DEFEITO = [30, 15, 7]
export const MAX_AVISOS = 6
export const MAX_DIAS_AVISO = 365

/** "2026-12-15", o formato dos campos de data. */
export function paraInputData(d: Date): string {
  return format(d, 'yyyy-MM-dd')
}

/** Dias de calendário até ao vencimento; negativo se já passou. */
export function diasAte(vencimento: string, hoje: Date): number {
  return differenceInCalendarDays(parseISO(vencimento), hoje)
}

export type NivelAlerta = 'vencido' | 'a_vencer' | 'em_dia'

/**
 * Vencido depois da data de vencimento. "A vencer" a partir do primeiro aviso
 * (o maior número de dias antes), incluindo o próprio dia.
 */
export function estadoAlerta(
  a: Pick<AlertaConfig, 'data_vencimento' | 'dias_antecedencia'>,
  hoje: Date,
): { nivel: NivelAlerta; dias: number } {
  const dias = diasAte(a.data_vencimento, hoje)
  if (dias < 0) return { nivel: 'vencido', dias }
  const primeiroAviso = Math.max(0, ...a.dias_antecedencia)
  return { nivel: dias <= primeiroAviso ? 'a_vencer' : 'em_dia', dias }
}

export function descreverPrazo(dias: number): string {
  if (dias === 0) return 'Vence hoje'
  if (dias === 1) return 'Vence amanhã'
  if (dias > 1) return `Vence em ${dias} dias`
  if (dias === -1) return 'Vencido desde ontem'
  return `Vencido há ${-dias} dias`
}

export const ESTADO_UI: Record<NivelAlerta, Estado> = {
  vencido: 'indisponivel',
  a_vencer: 'a_vencer',
  em_dia: 'disponivel',
}

/** Datas em que se avisa: cada "dias antes" e o dia do vencimento, da mais antiga para a mais recente. */
export function datasDeAviso(vencimento: string, dias: number[]): Date[] {
  const fim = parseISO(vencimento)
  const datas = [...new Set(dias)].sort((a, b) => b - a).map((d) => addDays(fim, -d))
  return [...datas, fim]
}

export type ResultadoDias = { dias: number[]; erro?: undefined } | { dias?: undefined; erro: string }

/** Lê "30, 15 e 7" ou "30;15;7" e devolve os dias sem repetições, do maior para o menor. */
export function lerDias(texto: string): ResultadoDias {
  const partes = texto
    .split(/[^0-9]+/)
    .filter(Boolean)
    .map(Number)
  if (partes.length === 0) return { erro: 'Indique pelo menos um número de dias, por exemplo 30, 15, 7.' }
  const unicos = [...new Set(partes)].sort((a, b) => b - a)
  if (unicos.some((d) => d < 1 || d > MAX_DIAS_AVISO)) return { erro: `Cada aviso tem de ser entre 1 e ${MAX_DIAS_AVISO} dias.` }
  if (unicos.length > MAX_AVISOS) return { erro: `No máximo ${MAX_AVISOS} avisos.` }
  return { dias: unicos }
}

export function formatarDias(dias: number[]): string {
  const ordenados = [...dias].sort((a, b) => b - a)
  if (ordenados.length === 1) return `${ordenados[0]} ${ordenados[0] === 1 ? 'dia' : 'dias'} antes`
  return `${ordenados.slice(0, -1).join(', ')} e ${ordenados.at(-1)} dias antes`
}

/** Mais urgentes primeiro: vencidos (há mais tempo primeiro), depois os que vencem mais cedo. */
export function ordenarPorUrgencia<T extends Pick<AlertaConfig, 'data_vencimento'>>(lista: T[]): T[] {
  return [...lista].sort((a, b) => a.data_vencimento.localeCompare(b.data_vencimento))
}

export type FiltroVencimentos = {
  tipo: TipoAlerta | 'todos'
  nivel: NivelAlerta | 'todos'
}

export const FILTRO_VENCIMENTOS_INICIAL: FiltroVencimentos = { tipo: 'todos', nivel: 'todos' }

/** Só alertas ativos de ferramentas não arquivadas; mais urgentes primeiro. */
export function filtrarVencimentos(
  lista: AlertaComFerramenta[],
  filtro: FiltroVencimentos,
  hoje: Date,
): Array<AlertaComFerramenta & { nivel: NivelAlerta; dias: number }> {
  return ordenarPorUrgencia(lista)
    .filter((a) => a.ativo && a.ferramenta && !a.ferramenta.arquivada)
    .filter((a) => filtro.tipo === 'todos' || a.tipo === filtro.tipo)
    .map((a) => ({ ...a, ...estadoAlerta(a, hoje) }))
    .filter((a) => filtro.nivel === 'todos' || a.nivel === filtro.nivel)
}

export function contarNiveis(lista: Array<{ nivel: NivelAlerta }>): Record<NivelAlerta, number> {
  const c: Record<NivelAlerta, number> = { vencido: 0, a_vencer: 0, em_dia: 0 }
  for (const a of lista) c[a.nivel]++
  return c
}
