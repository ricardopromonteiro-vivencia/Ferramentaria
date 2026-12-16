import { MAX_LINHAS, nomeFicheiro, paraCsv, type FormatoExportacao, type Tabela } from './tabela'

/** Faz o descarregamento de um ficheiro gerado no navegador. */
export function descarregar(blob: Blob, nome: string): void {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = nome
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}

/** Gera o ficheiro de uma tabela no formato pedido. Excel e PDF só são carregados quando usados. */
export async function gerarFicheiro(t: Tabela, formato: FormatoExportacao): Promise<{ blob: Blob; nome: string }> {
  if (t.linhas.length > MAX_LINHAS) {
    throw new Error(`A exportação tem ${t.linhas.length} linhas. O máximo é ${MAX_LINHAS}: reduza o período ou use filtros.`)
  }
  const nome = nomeFicheiro(t.titulo, formato)
  if (formato === 'csv') return { blob: new Blob([paraCsv(t)], { type: 'text/csv;charset=utf-8' }), nome }
  if (formato === 'xlsx') {
    const { paraXlsx } = await import('./xlsx')
    return { blob: await paraXlsx(t), nome }
  }
  const { gerarPdf, documentoDeTabela } = await import('./pdf')
  return { blob: await gerarPdf(documentoDeTabela(t)), nome }
}

export async function exportarTabela(t: Tabela, formato: FormatoExportacao): Promise<void> {
  const { blob, nome } = await gerarFicheiro(t, formato)
  descarregar(blob, nome)
}
