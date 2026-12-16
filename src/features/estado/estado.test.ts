import { describe, expect, it } from 'vitest'
import { descreverEvento, validarIndisponivel } from './modelo'

type Entrada = Parameters<typeof descreverEvento>[0]

const evento = (parcial: Partial<Entrada> = {}): Entrada => ({
  tipo: 'disponibilidade',
  estado_anterior: 'disponivel',
  estado_novo: 'indisponivel',
  motivo: 'em_reparacao',
  ...parcial,
})

describe('descreverEvento', () => {
  it('descreve o estado inicial e as mudanças de conservação', () => {
    expect(descreverEvento(evento({ tipo: 'conservacao', estado_anterior: null, estado_novo: 'bom', motivo: null }))).toEqual({
      titulo: 'Estado inicial',
      detalhe: 'Conservação: Bom',
    })
    expect(descreverEvento(evento({ tipo: 'conservacao', estado_anterior: 'bom', estado_novo: 'mau', motivo: null }))).toEqual({
      titulo: 'Estado de conservação',
      detalhe: 'Bom para Mau',
    })
  })

  it('descreve a indisponibilidade com o motivo', () => {
    expect(descreverEvento(evento({ motivo: 'perdida' }))).toEqual({ titulo: 'Indisponível: Perdida', detalhe: undefined })
  })

  it('refere a devolução automática quando estava em uso', () => {
    expect(descreverEvento(evento({ estado_anterior: 'em_uso', motivo: 'abatida' })).detalhe).toMatch(/devolução foi registada automaticamente/)
  })

  it('descreve a alteração de motivo e o regresso à disponibilidade', () => {
    expect(descreverEvento(evento({ estado_anterior: 'indisponivel', motivo: 'abatida' }))).toEqual({
      titulo: 'Motivo alterado: Abatida',
    })
    expect(descreverEvento(evento({ estado_anterior: 'indisponivel', estado_novo: 'disponivel', motivo: 'em_reparacao' }))).toEqual({
      titulo: 'Voltou a ficar disponível',
      detalhe: 'Estava indisponível: em reparação',
    })
  })
})

describe('validarIndisponivel', () => {
  it('exige motivo e nota', () => {
    expect(validarIndisponivel('', '')).toEqual({
      motivo: 'Escolha o motivo.',
      nota: 'Escreva uma nota a explicar porque a ferramenta está indisponível.',
    })
    expect(validarIndisponivel('perdida', '   ').nota).toBeDefined()
    expect(validarIndisponivel('perdida', 'a'.repeat(2001)).nota).toMatch(/2000/)
    expect(validarIndisponivel('perdida', 'Não encontrada')).toEqual({})
  })
})
