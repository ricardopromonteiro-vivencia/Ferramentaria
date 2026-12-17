import { describe, expect, it } from 'vitest'
import { NAVEGACAO } from '../../app/navegacao'
import { ajudaParaPapel, filtrarAjuda, SECCOES_AJUDA } from './conteudo'

const titulos = (papel: Parameters<typeof ajudaParaPapel>[0]) =>
  ajudaParaPapel(papel).flatMap((s) => s.topicos.map((t) => t.titulo))

describe('ajuda por papel', () => {
  it('o utilizador não vê tópicos de gestão nem de administração', () => {
    const t = titulos('utilizador')
    expect(t).toContain('Levantar uma ferramenta')
    expect(t).toContain('Reservas')
    expect(t).not.toContain('Dashboard')
    expect(t).not.toContain('Auditoria')
    expect(t).not.toContain('Gerir utilizadores')
    expect(ajudaParaPapel('utilizador').map((s) => s.id)).not.toContain('administracao')
  })

  it('o responsável vê a gestão mas não a administração de contas', () => {
    const t = titulos('responsavel')
    expect(t).toContain('Dashboard')
    expect(t).toContain('Exportar para Excel, CSV e PDF')
    expect(t).not.toContain('Gerir utilizadores')
  })

  it('o administrador vê tudo', () => {
    const total = SECCOES_AJUDA.reduce((n, s) => n + s.topicos.length, 0)
    expect(titulos('administrador')).toHaveLength(total)
  })

  it('sem papel só aparece o que é para todos', () => {
    expect(titulos(undefined)).not.toContain('Dashboard')
  })

  it('cada ligação da ajuda leva a um ecrã a que o papel do tópico tem acesso', () => {
    for (const s of SECCOES_AJUDA)
      for (const t of s.topicos) {
        if (!t.rota) continue
        const item = NAVEGACAO.find((i) => i.rota === t.rota)
        if (!item) continue // rotas fora do menu (nova ferramenta, categorias) são só de gestão
        const quem = t.papeis ?? ['utilizador', 'responsavel', 'administrador']
        expect(quem.every((p) => item.papeis.includes(p)), `${t.id} -> ${t.rota}`).toBe(true)
      }
  })

  it('os identificadores são únicos', () => {
    const ids = SECCOES_AJUDA.flatMap((s) => [s.id, ...s.topicos.map((t) => t.id)])
    expect(new Set(ids).size).toBe(ids.length)
  })
})

describe('pesquisa na ajuda', () => {
  const base = ajudaParaPapel('administrador')

  it('ignora acentos e maiúsculas', () => {
    const r = filtrarAjuda(base, 'DEVOLUCAO').flatMap((s) => s.topicos.map((t) => t.id))
    expect(r).toContain('devolver')
  })

  it('só pesquisa dentro do que o papel pode ver', () => {
    const r = filtrarAjuda(ajudaParaPapel('utilizador'), 'dashboard')
    expect(r.flatMap((s) => s.topicos).some((t) => t.id === 'dashboard')).toBe(false)
  })

  it('devolve tudo com pesquisa vazia e nada quando não há resultados', () => {
    expect(filtrarAjuda(base, '  ')).toEqual(base)
    expect(filtrarAjuda(base, 'zzzzzz')).toEqual([])
  })
})