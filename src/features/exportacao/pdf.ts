import type { Celula, Tabela } from './tabela'

export type Seccao = {
  titulo?: string
  colunas: string[]
  linhas: Celula[][]
  /** Tabela de pares rótulo/valor, sem linha de cabeçalho. */
  semCabecalho?: boolean
  /** Texto quando não há linhas. */
  vazio?: string
}

export type DocumentoPdf = {
  titulo: string
  subtitulo?: string[]
  seccoes: Seccao[]
  /** Forçar o formato da página; por omissão decide-se pelo número de colunas. */
  orientacao?: 'portrait' | 'landscape'
}

const MARINHO: [number, number, number] = [0, 32, 96]
const MARGEM = 14

/** O logótipo, se estiver acessível; a falta dele não impede o documento. */
async function carregarLogotipo(): Promise<{ dados: string; largura: number; altura: number } | null> {
  try {
    const resposta = await fetch('/logo.png')
    if (!resposta.ok) return null
    const blob = await resposta.blob()
    const dados = await new Promise<string>((ok, falhou) => {
      const leitor = new FileReader()
      leitor.onload = () => ok(String(leitor.result))
      leitor.onerror = () => falhou(leitor.error)
      leitor.readAsDataURL(blob)
    })
    const dim = await new Promise<{ w: number; h: number }>((ok, falhou) => {
      const img = new Image()
      img.onload = () => ok({ w: img.naturalWidth, h: img.naturalHeight })
      img.onerror = () => falhou(new Error('imagem'))
      img.src = dados
    })
    const altura = 10
    return { dados, altura, largura: (dim.w / dim.h) * altura }
  } catch {
    return null
  }
}

export function orientacaoPara(doc: Pick<DocumentoPdf, 'seccoes' | 'orientacao'>): 'portrait' | 'landscape' {
  if (doc.orientacao) return doc.orientacao
  return doc.seccoes.some((s) => s.colunas.length > 5) ? 'landscape' : 'portrait'
}

export async function gerarPdf(doc: DocumentoPdf, agora: Date = new Date()): Promise<Blob> {
  const [{ jsPDF }, { default: autoTable }] = await Promise.all([import('jspdf'), import('jspdf-autotable')])
  const pdf = new jsPDF({ orientation: orientacaoPara(doc), unit: 'mm', format: 'a4' })
  const largura = pdf.internal.pageSize.getWidth()
  const logotipo = await carregarLogotipo()

  let y = MARGEM
  if (logotipo) {
    pdf.addImage(logotipo.dados, 'PNG', MARGEM, y - 4, logotipo.largura, logotipo.altura)
  }
  pdf.setFont('helvetica', 'normal').setFontSize(8).setTextColor(100)
  pdf.text(`Ferramentaria Cimertex | Gerado em ${agora.toLocaleString('pt-PT')}`, largura - MARGEM, y, {
    align: 'right',
  })
  y += 12
  pdf.setFont('helvetica', 'bold').setFontSize(16).setTextColor(...MARINHO)
  pdf.text(doc.titulo, MARGEM, y)
  y += 6
  pdf.setFont('helvetica', 'normal').setFontSize(9).setTextColor(60)
  for (const linha of doc.subtitulo ?? []) {
    for (const parte of pdf.splitTextToSize(linha, largura - 2 * MARGEM) as string[]) {
      pdf.text(parte, MARGEM, y)
      y += 4.5
    }
  }
  y += 3

  for (const s of doc.seccoes) {
    if (s.titulo) {
      if (y > pdf.internal.pageSize.getHeight() - 30) {
        pdf.addPage()
        y = MARGEM
      }
      pdf.setFont('helvetica', 'bold').setFontSize(11).setTextColor(...MARINHO)
      pdf.text(s.titulo, MARGEM, y)
      y += 2
    }
    if (s.linhas.length === 0) {
      pdf.setFont('helvetica', 'italic').setFontSize(9).setTextColor(100)
      pdf.text(s.vazio ?? 'Sem registos.', MARGEM, y + 5)
      y += 11
      continue
    }
    autoTable(pdf, {
      startY: y + 1,
      head: s.semCabecalho ? undefined : [s.colunas],
      body: s.linhas.map((l) => l.map((c) => (c === null ? '' : String(c)))),
      margin: { left: MARGEM, right: MARGEM, bottom: 16 },
      styles: { font: 'helvetica', fontSize: 8, cellPadding: 1.8, overflow: 'linebreak', textColor: 30 },
      headStyles: { fillColor: MARINHO, textColor: 255, fontStyle: 'bold' },
      alternateRowStyles: { fillColor: [244, 246, 250] },
      columnStyles: s.semCabecalho ? { 0: { fontStyle: 'bold', cellWidth: 55 } } : undefined,
    })
    y = ((pdf as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? y) + 8
  }

  const paginas = pdf.getNumberOfPages()
  const altura = pdf.internal.pageSize.getHeight()
  for (let p = 1; p <= paginas; p++) {
    pdf.setPage(p)
    pdf.setFont('helvetica', 'normal').setFontSize(8).setTextColor(120)
    pdf.text(`Página ${p} de ${paginas}`, largura - MARGEM, altura - 8, { align: 'right' })
  }
  return pdf.output('blob')
}

/** Uma tabela exportada como documento de uma única secção. */
export function documentoDeTabela(t: Tabela): DocumentoPdf {
  return {
    titulo: t.titulo,
    subtitulo: [...(t.subtitulo ?? []), `${t.linhas.length} ${t.linhas.length === 1 ? 'registo' : 'registos'}`],
    seccoes: [{ colunas: t.colunas, linhas: t.linhas }],
  }
}
