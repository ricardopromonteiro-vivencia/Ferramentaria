import { describe, expect, it } from 'vitest'
import {
  formatarPercentagem,
  formatarSegundos,
  larguraBarra,
  periodoDeDatas,
  periodoPredefinido,
  validarPeriodo,
} from './modelo'

const agora = new Date(2026, 5, 15, 14, 30)

describe('periodos', () => {
  it('30 dias termina no início de amanhã e começa 29 dias antes de hoje', () => {
    const p = periodoPredefinido('30d', agora)
    expect(p.ate).toEqual(new Date(2026, 5, 16))
    expect(p.desde).toEqual(new Date(2026, 4, 17))
  })

  it('7 dias cobre hoje e os 6 anteriores', () => {
    const p = periodoPredefinido('7d', agora)
    expect(p.desde).toEqual(new Date(2026, 5, 9))
  })

  it('12 meses é válido', () => {
    expect(validarPeriodo(periodoPredefinido('12m', agora))).toBeUndefined()
  })

  it('datas personalizadas incluem o último dia', () => {
    const p = periodoDeDatas('2026-06-01', '2026-06-10')
    expect(p?.ate).toEqual(new Date(2026, 5, 11))
  })

  it('rejeita datas em falta, invertidas e períodos longos', () => {
    expect(validarPeriodo(periodoDeDatas('', '2026-06-10'))).toMatch(/duas datas/)
    expect(validarPeriodo(periodoDeDatas('2026-06-10', '2026-06-01'))).toMatch(/anterior/)
    expect(validarPeriodo(periodoDeDatas('2024-01-01', '2026-01-01'))).toMatch(/400 dias/)
  })

  it('aceita exatamente 400 dias', () => {
    expect(validarPeriodo(periodoDeDatas('2026-01-01', '2027-02-04'))).toBeUndefined()
  })
})

describe('formatação', () => {
  it('converte segundos em duração', () => {
    expect(formatarSegundos(66600)).toBe('18 h 30 min')
    expect(formatarSegundos(null)).toBe('-')
  })

  it('formata percentagens em pt-PT', () => {
    expect(formatarPercentagem(0.0975)).toMatch(/^9,75 %$|^9,8 %$/)
    expect(formatarPercentagem(null)).toBe('-')
  })

  it('calcula a largura das barras', () => {
    expect(larguraBarra(5, 10)).toBe(50)
    expect(larguraBarra(0, 10)).toBe(0)
    expect(larguraBarra(1, 1000)).toBe(2)
    expect(larguraBarra(3, 0)).toBe(0)
  })
})
