import type { jsPDF } from 'jspdf'
import type { FerramentaRow } from '../../lib/database.types'
import { codigoEtiqueta, urlLigacao } from '../leitura/codigos'

export type FormatoEtiqueta = 'a4' | 'rolo'

type Geometria = {
  rotulo: string
  /** Largura e altura da página, em mm. */
  pagina: [number, number]
  /** Largura e altura de cada etiqueta, em mm. */
  etiqueta: [number, number]
  colunas: number
  linhas: number
  margemX: number
  margemY: number
  espacoX: number
  espacoY: number
}

export const FORMATOS: Record<FormatoEtiqueta, Geometria> = {
  // Folhas autocolantes A4 de 21 etiquetas (3 x 7), medida habitual de 63,5 x 38,1 mm
  a4: {
    rotulo: 'Folha A4 (21 etiquetas de 63,5 x 38,1 mm)',
    pagina: [210, 297],
    etiqueta: [63.5, 38.1],
    colunas: 3,
    linhas: 7,
    margemX: 7.2,
    margemY: 15.15,
    espacoX: 2.5,
    espacoY: 0,
  },
  // Impressoras de rolo: uma etiqueta por página
  rolo: {
    rotulo: 'Rolo, uma etiqueta por página (62 x 29 mm)',
    pagina: [62, 29],
    etiqueta: [62, 29],
    colunas: 1,
    linhas: 1,
    margemX: 0,
    margemY: 0,
    espacoX: 0,
    espacoY: 0,
  },
}

export function etiquetasPorPagina(formato: FormatoEtiqueta): number {
  const g = FORMATOS[formato]
  return g.colunas * g.linhas
}

/** Página (a partir de 0) e canto superior esquerdo, em mm, da etiqueta de ordem `indice`. */
export function posicaoEtiqueta(indice: number, formato: FormatoEtiqueta) {
  const g = FORMATOS[formato]
  const porPagina = etiquetasPorPagina(formato)
  const naPagina = indice % porPagina
  const coluna = naPagina % g.colunas
  const linha = Math.floor(naPagina / g.colunas)
  return {
    pagina: Math.floor(indice / porPagina),
    x: g.margemX + coluna * (g.etiqueta[0] + g.espacoX),
    y: g.margemY + linha * (g.etiqueta[1] + g.espacoY),
  }
}

export type DadosEtiqueta = {
  codigoInterno: string
  nome: string
  /** Ligação codificada no QR: abre a ferramenta na aplicação. */
  url: string
}

export function dadosEtiqueta(
  f: Pick<FerramentaRow, 'nome' | 'codigo_interno' | 'id_rastreamento'>,
  origem: string,
): DadosEtiqueta {
  return { codigoInterno: f.codigo_interno, nome: f.nome, url: urlLigacao(codigoEtiqueta(f), origem) }
}

function limitarLinhas(doc: jsPDF, texto: string, largura: number, maximo: number): string[] {
  const linhas = doc.splitTextToSize(texto, largura) as string[]
  if (linhas.length <= maximo) return linhas
  const cortadas = linhas.slice(0, maximo)
  cortadas[maximo - 1] = `${cortadas[maximo - 1].replace(/\s*\S{0,3}$/, '')}...`
  return cortadas
}

function desenharEtiqueta(doc: jsPDF, item: DadosEtiqueta, qr: string, x: number, y: number, [w, h]: [number, number]) {
  const margem = 2.5
  const lado = Math.min(h - 2 * margem, 30)
  doc.addImage(qr, 'PNG', x + margem, y + (h - lado) / 2, lado, lado, undefined, 'FAST')

  const xTexto = x + margem + lado + 3
  const largura = w - (xTexto - x) - margem

  doc.setFont('helvetica', 'bold')
  doc.setFontSize(h < 35 ? 11 : 13)
  doc.setTextColor(0, 32, 96)
  const codigo = limitarLinhas(doc, item.codigoInterno, largura, 1)
  doc.text(codigo, xTexto, y + margem + 4)

  doc.setFont('helvetica', 'normal')
  doc.setFontSize(8)
  doc.setTextColor(40, 40, 40)
  doc.text(limitarLinhas(doc, item.nome, largura, h < 35 ? 3 : 5), xTexto, y + margem + 9, { lineHeightFactor: 1.25 })
}

/** Gera o PDF com uma etiqueta QR por ferramenta. As bibliotecas só são carregadas quando é preciso. */
export async function gerarEtiquetasPdf(itens: DadosEtiqueta[], formato: FormatoEtiqueta): Promise<Blob> {
  const [{ jsPDF: JsPdf }, qrcode] = await Promise.all([import('jspdf'), import('qrcode')])
  const g = FORMATOS[formato]
  const orientacao = g.pagina[0] > g.pagina[1] ? 'landscape' : 'portrait'
  const doc = new JsPdf({ orientation: orientacao, unit: 'mm', format: g.pagina, compress: true })

  let paginaAtual = 0
  for (const [i, item] of itens.entries()) {
    const { pagina, x, y } = posicaoEtiqueta(i, formato)
    while (paginaAtual < pagina) {
      doc.addPage(g.pagina, orientacao)
      paginaAtual++
    }
    const qr = await qrcode.toDataURL(item.url, {
      errorCorrectionLevel: 'M',
      margin: 0,
      width: 320,
      color: { dark: '#000000', light: '#ffffff' },
    })
    desenharEtiqueta(doc, item, qr, x, y, g.etiqueta)
  }
  return doc.output('blob')
}

export function descarregarBlob(blob: Blob, nome: string) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = nome
  document.body.append(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}
