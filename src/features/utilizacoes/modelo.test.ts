import { describe, expect, it } from 'vitest'
import {
  duracaoUtilizacao,
  emAtraso,
  entregaParaRpc,
  formatarDuracao,
  paraInputLocal,
  proximaEntrega,
  textoPrevisao,
  validarEntrega,
} from './modelo'

const agora = new Date(2026, 11, 15, 10, 0, 0)

describe('emAtraso', () => {
  it('só está em atraso se estiver aberta, com previsão e já passada', () => {
    const passada = new Date(2026, 11, 15, 9, 0).toISOString()
    const futura = new Date(2026, 11, 15, 18, 0).toISOString()
    expect(emAtraso({ devolvido_em: null, devolucao_prevista: passada }, agora)).toBe(true)
    expect(emAtraso({ devolvido_em: null, devolucao_prevista: futura }, agora)).toBe(false)
    expect(emAtraso({ devolvido_em: null, devolucao_prevista: null }, agora)).toBe(false)
    expect(emAtraso({ devolvido_em: passada, devolucao_prevista: passada }, agora)).toBe(false)
  })
})

describe('formatarDuracao', () => {
  it('formata minutos, horas e dias em português', () => {
    expect(formatarDuracao(0)).toBe('menos de 1 min')
    expect(formatarDuracao(45)).toBe('45 min')
    expect(formatarDuracao(60)).toBe('1 h')
    expect(formatarDuracao(135)).toBe('2 h 15 min')
    expect(formatarDuracao(24 * 60)).toBe('1 dia')
    expect(formatarDuracao(24 * 60 + 5 * 60)).toBe('1 dia 5 h')
    expect(formatarDuracao(3 * 24 * 60)).toBe('3 dias')
  })

  it('calcula a duração até à devolução, ou até agora se ainda estiver aberta', () => {
    const inicio = new Date(2026, 11, 15, 8, 0).toISOString()
    const fim = new Date(2026, 11, 15, 10, 30).toISOString()
    expect(duracaoUtilizacao({ inicio, devolvido_em: fim }, agora)).toBe('2 h 30 min')
    expect(duracaoUtilizacao({ inicio, devolvido_em: null }, agora)).toBe('2 h')
  })
})

describe('entrega', () => {
  it('descreve a previsão', () => {
    expect(textoPrevisao({ indeterminada: true, devolucao_prevista: null })).toBe('Indeterminada')
    expect(textoPrevisao({ indeterminada: false, devolucao_prevista: new Date(2026, 11, 16, 17, 30).toISOString() })).toBe(
      '16/12/2026 17:30',
    )
  })

  it('sugere as próximas 17:00', () => {
    expect(paraInputLocal(proximaEntrega(new Date(2026, 11, 15, 10, 0)))).toBe('2026-12-15T17:00')
    expect(paraInputLocal(proximaEntrega(new Date(2026, 11, 15, 17, 0)))).toBe('2026-12-16T17:00')
    expect(paraInputLocal(proximaEntrega(new Date(2026, 11, 15, 20, 30)))).toBe('2026-12-16T17:00')
  })

  it('valida a data prevista', () => {
    expect(validarEntrega('indeterminada', '', agora)).toBeUndefined()
    expect(validarEntrega('prevista', '', agora)).toMatch(/Indique a data/)
    expect(validarEntrega('prevista', '2026-12-15T09:00', agora)).toMatch(/futura/)
    expect(validarEntrega('prevista', '2026-12-15T17:00', agora)).toBeUndefined()
  })

  it('converte a entrega para a base de dados', () => {
    expect(entregaParaRpc('indeterminada', '')).toEqual({ p_devolucao_prevista: null, p_indeterminada: true })
    const r = entregaParaRpc('prevista', '2026-12-15T17:00')
    expect(r.p_indeterminada).toBe(false)
    expect(new Date(r.p_devolucao_prevista!).getTime()).toBe(new Date(2026, 11, 15, 17, 0).getTime())
  })
})
