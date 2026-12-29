import { describe, expect, it } from 'vitest'
import {
  FILTRO_UTILIZACOES_INICIAL,
  filtrarUtilizacoes,
  haFiltrosUtilizacoes,
  pessoasDistintas,
} from './filtro'
import type { UtilizacaoDetalhada } from './modelo'

const agora = new Date(2026, 11, 15, 10, 0, 0)
const ana = { id: 'a', nome: 'Ana' }
const rui = { id: 'r', nome: 'Rui' }

function utilizacao(id: string, extra: Partial<UtilizacaoDetalhada>): UtilizacaoDetalhada {
  return {
    id,
    inicio: new Date(2026, 11, 10, 9, 0).toISOString(),
    devolucao_prevista: null,
    indeterminada: true,
    devolvido_em: null,
    notas: null,
    notas_devolucao: null,
    utilizador: ana,
    registado: ana,
    ...extra,
  } as UtilizacaoDetalhada
}

const lista = [
  utilizacao('1', { devolvido_em: new Date(2026, 11, 11).toISOString(), notas: 'Disco novo' }),
  utilizacao('2', {
    utilizador: rui,
    registado: ana,
    indeterminada: false,
    devolucao_prevista: new Date(2026, 11, 14).toISOString(),
    inicio: new Date(2026, 11, 12, 15, 0).toISOString(),
  }),
  utilizacao('3', { utilizador: rui, registado: rui, notas_devolucao: 'Veio sujo', inicio: new Date(2026, 11, 15, 8, 0).toISOString() }),
]
const ids = (l: UtilizacaoDetalhada[]) => l.map((u) => u.id)
const filtrar = (f: Partial<typeof FILTRO_UTILIZACOES_INICIAL>) =>
  ids(filtrarUtilizacoes(lista, { ...FILTRO_UTILIZACOES_INICIAL, ...f }, agora))

describe('filtrarUtilizacoes', () => {
  it('sem filtros devolve tudo', () => {
    expect(filtrar({})).toEqual(['1', '2', '3'])
  })
  it('filtra por utilizador e por quem registou', () => {
    expect(filtrar({ utilizadorId: 'r' })).toEqual(['2', '3'])
    expect(filtrar({ registadoId: 'a' })).toEqual(['1', '2'])
  })
  it('filtra por estado', () => {
    expect(filtrar({ estado: 'devolvida' })).toEqual(['1'])
    expect(filtrar({ estado: 'em_atraso' })).toEqual(['2'])
    expect(filtrar({ estado: 'em_curso' })).toEqual(['3'])
  })
  it('filtra por intervalo de levantamento, com os dois dias incluídos', () => {
    expect(filtrar({ levantadaDesde: '2026-12-12' })).toEqual(['2', '3'])
    expect(filtrar({ levantadaAte: '2026-12-12' })).toEqual(['1', '2'])
    expect(filtrar({ levantadaDesde: '2026-12-15', levantadaAte: '2026-12-15' })).toEqual(['3'])
  })
  it('pesquisa nas notas e nas notas de devolução, sem distinguir acentos', () => {
    expect(filtrar({ notas: 'DISCO' })).toEqual(['1'])
    expect(filtrar({ notas: 'sujo' })).toEqual(['3'])
  })
  it('combina filtros', () => {
    expect(filtrar({ utilizadorId: 'r', estado: 'em_curso' })).toEqual(['3'])
  })
})

describe('haFiltrosUtilizacoes', () => {
  it('só é verdadeiro quando algum filtro difere do inicial', () => {
    expect(haFiltrosUtilizacoes(FILTRO_UTILIZACOES_INICIAL)).toBe(false)
    expect(haFiltrosUtilizacoes({ ...FILTRO_UTILIZACOES_INICIAL, notas: 'x' })).toBe(true)
  })
})

describe('pessoasDistintas', () => {
  it('remove repetidos e nulos e ordena por nome', () => {
    expect(pessoasDistintas([rui, null, ana, rui])).toEqual([ana, rui])
  })
})
