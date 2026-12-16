import writeXlsxFile from 'write-excel-file/universal-single-thread'
import type { Tabela } from './tabela'

/** Largura de cada coluna em caracteres, pelo maior conteúdo (limitada). */
export function largurasColunas(t: Pick<Tabela, 'colunas' | 'linhas'>): number[] {
  return t.colunas.map((c, i) => {
    const maior = t.linhas.reduce((m, l) => Math.max(m, String(l[i] ?? '').length), c.length)
    return Math.min(60, Math.max(10, maior + 2))
  })
}

export async function paraXlsx(t: Tabela): Promise<Blob> {
  const cabecalho = t.colunas.map((c) => ({ value: c, fontWeight: 'bold' as const }))
  const dados = t.linhas.map((l) => l.map((c) => (c === null ? null : c)))
  return writeXlsxFile([cabecalho, ...dados] as never, {
    sheet: t.titulo.slice(0, 31).replace(/[\\/?*[\]:]/g, ' '),
    columns: largurasColunas(t).map((width) => ({ width })),
    stickyRowsCount: 1,
  }).toBlob()
}
