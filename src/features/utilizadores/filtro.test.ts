import { describe, expect, it } from 'vitest'
import { perfilTeste } from '../../test/auth'
import { contarUtilizadores, FILTRO_INICIAL, filtrarUtilizadores, normalizar } from './filtro'

const lista = [
  perfilTeste({ id: '1', nome: 'João Matos', email: 'joao@empresa.pt', papel: 'administrador' }),
  perfilTeste({ id: '2', nome: 'Ana Costa', email: 'ana@empresa.pt', papel: 'responsavel' }),
  perfilTeste({ id: '3', nome: 'Rui Sá', email: 'rui@empresa.pt', papel: 'utilizador', ativo: false }),
  perfilTeste({ id: '4', nome: 'Inês Lopes', email: 'ines@empresa.pt', papel: 'utilizador' }),
]

describe('filtrarUtilizadores', () => {
  it('sem filtros devolve todos', () => {
    expect(filtrarUtilizadores(lista, FILTRO_INICIAL)).toHaveLength(4)
  })

  it('pesquisa sem acentos e sem distinguir maiúsculas', () => {
    expect(normalizar(' JOÃO ')).toBe('joao')
    expect(filtrarUtilizadores(lista, { ...FILTRO_INICIAL, pesquisa: 'joao' }).map((p) => p.id)).toEqual(['1'])
    expect(filtrarUtilizadores(lista, { ...FILTRO_INICIAL, pesquisa: 'INES@' }).map((p) => p.id)).toEqual(['4'])
  })

  it('filtra por papel e estado', () => {
    expect(filtrarUtilizadores(lista, { ...FILTRO_INICIAL, papel: 'utilizador' }).map((p) => p.id)).toEqual(['3', '4'])
    expect(filtrarUtilizadores(lista, { ...FILTRO_INICIAL, estado: 'desativadas' }).map((p) => p.id)).toEqual(['3'])
    expect(
      filtrarUtilizadores(lista, { ...FILTRO_INICIAL, papel: 'utilizador', estado: 'ativas' }).map((p) => p.id),
    ).toEqual(['4'])
  })
})

describe('contarUtilizadores', () => {
  it('conta papéis só de contas ativas e as desativadas à parte', () => {
    expect(contarUtilizadores(lista)).toEqual({
      total: 4,
      desativadas: 1,
      administrador: 1,
      responsavel: 1,
      utilizador: 1,
    })
  })
})
