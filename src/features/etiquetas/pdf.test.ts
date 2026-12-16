import { describe, expect, it } from 'vitest'
import { ferramentaTeste } from '../../test/ferramentas'
import { dadosEtiqueta, etiquetasPorPagina, FORMATOS, gerarEtiquetasPdf, posicaoEtiqueta } from './pdf'

describe('posição das etiquetas', () => {
  it('a folha A4 tem 21 etiquetas (3 x 7)', () => {
    expect(etiquetasPorPagina('a4')).toBe(21)
    expect(etiquetasPorPagina('rolo')).toBe(1)
  })

  it('preenche da esquerda para a direita e de cima para baixo', () => {
    const g = FORMATOS.a4
    expect(posicaoEtiqueta(0, 'a4')).toEqual({ pagina: 0, x: 7.2, y: 15.15 })
    expect(posicaoEtiqueta(1, 'a4')).toEqual({ pagina: 0, x: 7.2 + 63.5 + 2.5, y: 15.15 })
    expect(posicaoEtiqueta(3, 'a4')).toEqual({ pagina: 0, x: 7.2, y: 15.15 + g.etiqueta[1] })
  })

  it('passa à página seguinte depois de 21 etiquetas', () => {
    expect(posicaoEtiqueta(20, 'a4').pagina).toBe(0)
    expect(posicaoEtiqueta(21, 'a4')).toEqual({ pagina: 1, x: 7.2, y: 15.15 })
  })

  it('no rolo cada etiqueta é uma página', () => {
    expect(posicaoEtiqueta(0, 'rolo')).toEqual({ pagina: 0, x: 0, y: 0 })
    expect(posicaoEtiqueta(2, 'rolo')).toEqual({ pagina: 2, x: 0, y: 0 })
  })

  it('a última etiqueta da folha cabe na página', () => {
    const g = FORMATOS.a4
    const { x, y } = posicaoEtiqueta(20, 'a4')
    expect(x + g.etiqueta[0]).toBeLessThanOrEqual(g.pagina[0])
    expect(y + g.etiqueta[1]).toBeLessThanOrEqual(g.pagina[1])
  })
})

describe('dadosEtiqueta', () => {
  it('codifica uma ligação com o ID de rastreamento, ou o código interno', () => {
    expect(dadosEtiqueta(ferramentaTeste({ id_rastreamento: 'QR-1' }), 'https://app.pt')).toEqual({
      codigoInterno: 'FER-0001',
      nome: 'Berbequim',
      url: 'https://app.pt/ler?codigo=QR-1',
    })
    expect(dadosEtiqueta(ferramentaTeste(), 'https://app.pt/').url).toBe('https://app.pt/ler?codigo=FER-0001')
  })
})

describe('gerarEtiquetasPdf', () => {
  const itens = Array.from({ length: 22 }, (_, i) =>
    dadosEtiqueta(
      ferramentaTeste({ codigo_interno: `FER-${String(i + 1).padStart(4, '0')}`, nome: 'Chave dinamométrica 40-200 Nm com maleta' }),
      'https://app.pt',
    ),
  )

  async function texto(blob: Blob): Promise<string> {
    return new Promise((resolver) => {
      const leitor = new FileReader()
      leitor.onload = () => resolver(String(leitor.result))
      leitor.readAsText(blob, 'latin1')
    })
  }

  it('gera um PDF com uma página por folha', async () => {
    const pdf = await gerarEtiquetasPdf(itens, 'a4')
    const conteudo = await texto(pdf)
    expect(conteudo.startsWith('%PDF-')).toBe(true)
    expect(conteudo.match(/\/Type \/Page\b(?!s)/g)).toHaveLength(2) // 22 etiquetas = 2 folhas
  })

  it('no rolo gera uma página por etiqueta', async () => {
    const pdf = await gerarEtiquetasPdf(itens.slice(0, 3), 'rolo')
    expect((await texto(pdf)).match(/\/Type \/Page\b(?!s)/g)).toHaveLength(3)
  })
})
