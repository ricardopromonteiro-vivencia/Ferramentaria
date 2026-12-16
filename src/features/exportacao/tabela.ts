import { format } from 'date-fns'

export type Celula = string | number | null

/** Dados prontos a exportar: o mesmo conteúdo serve para CSV, Excel e PDF. */
export type Tabela = {
  /** Título do documento e nome do separador no Excel. */
  titulo: string
  /** Linhas de contexto por baixo do título (filtros aplicados, período). */
  subtitulo?: string[]
  colunas: string[]
  linhas: Celula[][]
}

export type FormatoExportacao = 'csv' | 'xlsx' | 'pdf'

export const EXTENSAO: Record<FormatoExportacao, string> = { csv: 'csv', xlsx: 'xlsx', pdf: 'pdf' }

/** Máximo de linhas numa exportação, para não bloquear o navegador. */
export const MAX_LINHAS = 20_000

/**
 * Evita que o Excel trate texto como fórmula (injeção de CSV):
 * valores que começam por = + - @ ou tabulação ficam precedidos de apóstrofo.
 */
export function neutralizarFormula(texto: string): string {
  return /^[=+\-@\t\r]/.test(texto) ? `'${texto}` : texto
}

function campoCsv(c: Celula): string {
  if (c === null || c === undefined) return ''
  if (typeof c === 'number') return String(c).replace('.', ',')
  const t = neutralizarFormula(c)
  return /[";\r\n]/.test(t) ? `"${t.replaceAll('"', '""')}"` : t
}

/**
 * CSV para o Excel em português: separador ponto e vírgula, decimais com vírgula,
 * UTF-8 com BOM (para os acentos aparecerem bem) e quebras de linha CRLF.
 */
export function paraCsv(t: Pick<Tabela, 'colunas' | 'linhas'>): string {
  const linhas = [t.colunas, ...t.linhas].map((l) => l.map(campoCsv).join(';'))
  return '\uFEFF' + linhas.join('\r\n') + '\r\n'
}

/** "ferramentas-2026-12-15.csv" */
export function nomeFicheiro(base: string, formato: FormatoExportacao | 'pdf', agora: Date = new Date()): string {
  const limpo = base
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
  return `${limpo || 'exportacao'}-${format(agora, 'yyyy-MM-dd')}.${EXTENSAO[formato]}`
}

export function textoOuVazio(v: string | null | undefined): string {
  return v ?? ''
}
