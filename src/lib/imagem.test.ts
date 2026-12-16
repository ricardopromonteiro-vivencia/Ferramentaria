import { describe, expect, it } from 'vitest'
import { calcularDimensoes, escolherQualidade, PERFIL_FOTO, planoReducao } from './imagem'

describe('calcularDimensoes', () => {
  it('reduz pelo lado maior, mantendo a proporção', () => {
    expect(calcularDimensoes(4032, 3024, 1280)).toEqual({ largura: 1280, altura: 960 })
    expect(calcularDimensoes(3024, 4032, 1280)).toEqual({ largura: 960, altura: 1280 })
  })

  it('nunca aumenta imagens pequenas', () => {
    expect(calcularDimensoes(800, 600, 1280)).toEqual({ largura: 800, altura: 600 })
  })
})

describe('planoReducao', () => {
  it('reduz por metades até ao tamanho final (nitidez)', () => {
    expect(planoReducao({ largura: 4000, altura: 3000 }, { largura: 1280, altura: 960 })).toEqual([
      { largura: 2000, altura: 1500 },
      { largura: 1280, altura: 960 },
    ])
  })

  it('limita a primeira etapa ao tamanho seguro do canvas em iPhone', () => {
    const plano = planoReducao({ largura: 8064, altura: 6048 }, { largura: 1280, altura: 960 })
    expect(plano[0]).toEqual({ largura: 4096, altura: 3072 })
    expect(plano.at(-1)).toEqual({ largura: 1280, altura: 960 })
    for (const e of plano) expect(Math.max(e.largura, e.altura)).toBeLessThanOrEqual(4096)
  })

  it('quando o tamanho já é o final, faz uma única etapa', () => {
    expect(planoReducao({ largura: 800, altura: 600 }, { largura: 800, altura: 600 })).toEqual([
      { largura: 800, altura: 600 },
    ])
    expect(planoReducao({ largura: 2560, altura: 1920 }, { largura: 1280, altura: 960 })).toEqual([
      { largura: 1280, altura: 960 },
    ])
  })
})

describe('escolherQualidade', () => {
  // Simula um codificador: o tamanho cresce com a qualidade
  const codificador = (bytesPorQualidade: number) => {
    const pedidas: number[] = []
    const codificar = async (q: number) => {
      pedidas.push(q)
      return new Blob([new Uint8Array(Math.round(q * bytesPorQualidade))])
    }
    return { codificar, pedidas }
  }

  it('usa a qualidade máxima quando já cabe no alvo', async () => {
    const { codificar, pedidas } = codificador(100_000)
    const r = await escolherQualidade(codificar, PERFIL_FOTO)
    expect(r.qualidade).toBe(0.82)
    expect(pedidas).toEqual([0.82])
  })

  it('baixa a qualidade por passos até caber no alvo', async () => {
    // 300 000 bytes por unidade de qualidade; alvo 204 800 bytes:
    // 0,82 = 246 000, 0,77 = 231 000, 0,72 = 216 000, 0,67 = 201 000 (cabe)
    const { codificar, pedidas } = codificador(300_000)
    const r = await escolherQualidade(codificar, PERFIL_FOTO)
    expect(pedidas).toEqual([0.82, 0.77, 0.72, 0.67])
    expect(r.qualidade).toBe(0.67)
    expect(r.blob.size).toBeLessThanOrEqual(PERFIL_FOTO.alvoBytes)
  })

  it('não desce abaixo da qualidade mínima, mesmo sem atingir o alvo', async () => {
    const { codificar, pedidas } = codificador(10_000_000)
    const r = await escolherQualidade(codificar, PERFIL_FOTO)
    expect(r.qualidade).toBeGreaterThanOrEqual(PERFIL_FOTO.qualidadeMin)
    expect(Math.min(...pedidas)).toBeGreaterThanOrEqual(PERFIL_FOTO.qualidadeMin)
  })
})
