// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { validarPalavraPasse } from '../../../src/lib/validacao.ts'
import { gerarPalavraPasse, TAMANHO_PALAVRA_PASSE, validarPedido } from './logica.ts'

describe('gerarPalavraPasse', () => {
  it('tem 14 caracteres, com minúsculas, maiúsculas, números e símbolos, sem carateres ambíguos', () => {
    for (let i = 0; i < 300; i++) {
      const p = gerarPalavraPasse()
      expect(p).toHaveLength(TAMANHO_PALAVRA_PASSE)
      expect(p).toMatch(/[a-z]/)
      expect(p).toMatch(/[A-Z]/)
      expect(p).toMatch(/\d/)
      expect(p).toMatch(/[!#$%&*+\-=?@_]/)
      expect(p).not.toMatch(/[01lIOo]/)
      expect(p).toMatch(/^[A-Za-z2-9!#$%&*+\-=?@_]+$/)
    }
  })

  it('cumpre sempre a regra de palavra-passe da aplicação e do Supabase', () => {
    for (let i = 0; i < 300; i++) expect(validarPalavraPasse(gerarPalavraPasse())).toBeUndefined()
  })

  it('gera valores diferentes', () => {
    const conjunto = new Set(Array.from({ length: 50 }, () => gerarPalavraPasse()))
    expect(conjunto.size).toBe(50)
  })

  it('usa a fonte de aleatoriedade recebida, sem enviesar com valores altos', () => {
    // Valores acima do limite de rejeição são ignorados: o resultado tem de ser possível na mesma
    let n = 0
    const p = gerarPalavraPasse((tam) => new Uint32Array(tam).fill(n++ % 2 === 0 ? 0xffffffff : 7))
    expect(p).toHaveLength(TAMANHO_PALAVRA_PASSE)
  })
})

describe('validarPedido', () => {
  it('aceita nome e email e normaliza-os', () => {
    expect(validarPedido({ nome: '  Ana Costa ', email: ' Ana@Exemplo.PT ' })).toEqual({
      ok: true,
      nome: 'Ana Costa',
      email: 'ana@exemplo.pt',
    })
  })

  it('exige nome e email', () => {
    expect(validarPedido({ email: 'a@b.pt' })).toEqual({ ok: false, erro: 'Indique o nome.' })
    expect(validarPedido({ nome: '   ', email: 'a@b.pt' })).toEqual({ ok: false, erro: 'Indique o nome.' })
    expect(validarPedido({ nome: 'Ana' })).toEqual({ ok: false, erro: 'Indique o email.' })
    expect(validarPedido(null)).toEqual({ ok: false, erro: 'Indique o nome.' })
  })

  it('recusa email inválido, nome comprido e tipos errados', () => {
    expect(validarPedido({ nome: 'Ana', email: 'sem-arroba' })).toEqual({ ok: false, erro: 'Email inválido.' })
    expect(validarPedido({ nome: 'x'.repeat(121), email: 'a@b.pt' }).ok).toBe(false)
    expect(validarPedido({ nome: 123, email: 'a@b.pt' })).toEqual({ ok: false, erro: 'Indique o nome.' })
    expect(validarPedido({ nome: 'Ana', email: { x: 1 } })).toEqual({ ok: false, erro: 'Indique o email.' })
  })
})
