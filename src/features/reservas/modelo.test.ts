import { describe, expect, it } from 'vitest'
import {
  conflitos,
  estadoReserva,
  periodoTexto,
  podeCancelar,
  proximaHora,
  reservaAtiva,
  reservasDoDia,
  semanasDoMes,
  sobrepoe,
  validarReserva,
} from './modelo'
import type { Reserva } from '../../lib/database.types'

const agora = new Date(2026, 11, 15, 10, 0)
const d = (dia: number, hora: number, mes = 11) => new Date(2026, mes, dia, hora, 0).toISOString()

function reserva(parcial: Partial<Reserva> = {}): Reserva {
  return {
    id: 'r1',
    ferramenta_id: 'f1',
    utilizador_id: 'u1',
    inicio: d(16, 9),
    fim: d(16, 17),
    notas: null,
    cancelada_em: null,
    cancelada_por: null,
    criado_em: '',
    ...parcial,
  }
}

describe('estado da reserva', () => {
  it('distingue futura, em curso, terminada e cancelada', () => {
    expect(estadoReserva(reserva(), agora)).toBe('futura')
    expect(estadoReserva(reserva({ inicio: d(15, 9), fim: d(15, 17) }), agora)).toBe('em_curso')
    expect(estadoReserva(reserva({ inicio: d(14, 9), fim: d(14, 17) }), agora)).toBe('terminada')
    expect(estadoReserva(reserva({ cancelada_em: d(14, 9) }), agora)).toBe('cancelada')
  })

  it('só está ativa se não terminou nem foi cancelada', () => {
    expect(reservaAtiva(reserva(), agora)).toBe(true)
    expect(reservaAtiva(reserva({ inicio: d(14, 9), fim: d(14, 17) }), agora)).toBe(false)
    expect(reservaAtiva(reserva({ cancelada_em: d(14, 9) }), agora)).toBe(false)
  })
})

describe('sobreposição e conflitos', () => {
  it('períodos que só se tocam nas pontas não se sobrepõem', () => {
    expect(sobrepoe({ inicio: d(16, 9), fim: d(16, 12) }, { inicio: d(16, 12), fim: d(16, 15) })).toBe(false)
    expect(sobrepoe({ inicio: d(16, 9), fim: d(16, 13) }, { inicio: d(16, 12), fim: d(16, 15) })).toBe(true)
    expect(sobrepoe({ inicio: d(16, 9), fim: d(18, 9) }, { inicio: d(17, 9), fim: d(17, 10) })).toBe(true)
  })

  it('só conta reservas ativas de outras pessoas', () => {
    const lista = [
      reserva({ id: 'a', utilizador_id: 'u2' }),
      reserva({ id: 'minha', utilizador_id: 'u1' }),
      reserva({ id: 'cancelada', utilizador_id: 'u3', cancelada_em: d(14, 9) }),
      reserva({ id: 'fora', utilizador_id: 'u4', inicio: d(20, 9), fim: d(20, 17) }),
    ]
    const r = conflitos(lista, new Date(d(16, 12)), new Date(d(16, 14)), agora, 'u1')
    expect(r.map((x) => x.id)).toEqual(['a'])
  })
})

describe('texto e cancelamento', () => {
  it('escreve o período', () => {
    expect(periodoTexto(reserva())).toBe('16/12/2026 09:00 a 17:00')
    expect(periodoTexto(reserva({ inicio: d(16, 9), fim: d(18, 17) }))).toBe('16/12/2026 09:00 a 18/12/2026 17:00')
  })

  it('o autor, o responsável e o administrador cancelam; os outros não', () => {
    const r = reserva({ utilizador_id: 'u1' })
    expect(podeCancelar(r, { id: 'u1', papel: 'utilizador' }, agora)).toBe(true)
    expect(podeCancelar(r, { id: 'u2', papel: 'utilizador' }, agora)).toBe(false)
    expect(podeCancelar(r, { id: 'u2', papel: 'responsavel' }, agora)).toBe(true)
    expect(podeCancelar(r, { id: 'u2', papel: 'administrador' }, agora)).toBe(true)
  })

  it('não se cancela uma reserva terminada ou já cancelada', () => {
    const eu = { id: 'u1', papel: 'administrador' as const }
    expect(podeCancelar(reserva({ inicio: d(14, 9), fim: d(14, 17) }), eu, agora)).toBe(false)
    expect(podeCancelar(reserva({ cancelada_em: d(14, 9) }), eu, agora)).toBe(false)
  })
})

describe('validarReserva', () => {
  it('aceita um período futuro válido', () => {
    expect(validarReserva('2026-12-16T09:00', '2026-12-16T17:00', agora)).toEqual({})
    // Já começou mas ainda não terminou
    expect(validarReserva('2026-12-15T08:00', '2026-12-15T17:00', agora)).toEqual({})
  })

  it('recusa campos em falta, fim antes do início, fim no passado e períodos longos', () => {
    expect(validarReserva('', '', agora)).toEqual({ inicio: 'Indique o início.', fim: 'Indique o fim.' })
    expect(validarReserva('2026-12-16T09:00', '2026-12-16T09:00', agora).fim).toMatch(/depois do início/)
    expect(validarReserva('2026-12-10T09:00', '2026-12-10T10:00', agora).fim).toMatch(/no futuro/)
    expect(validarReserva('2026-12-16T09:00', '2028-01-16T09:00', agora).fim).toMatch(/366 dias/)
  })

  it('sugere a próxima hora certa', () => {
    expect(proximaHora(new Date(2026, 11, 15, 9, 20)).getHours()).toBe(10)
    expect(proximaHora(new Date(2026, 11, 15, 9, 20)).getMinutes()).toBe(0)
    expect(proximaHora(new Date(2026, 11, 15, 23, 40)).getDate()).toBe(16)
  })
})

describe('calendário', () => {
  it('monta as semanas do mês a começar à segunda-feira', () => {
    const semanas = semanasDoMes(new Date(2026, 11, 1)) // dezembro de 2026
    expect(semanas).toHaveLength(5)
    expect(semanas.every((s) => s.length === 7)).toBe(true)
    expect(semanas[0][0]).toEqual(new Date(2026, 10, 30)) // segunda-feira
    expect(semanas[4][6]).toEqual(new Date(2027, 0, 3)) // domingo
  })

  it('devolve as reservas que ocupam o dia, incluindo as que atravessam vários dias', () => {
    const lista = [
      reserva({ id: 'a', inicio: d(16, 9), fim: d(18, 17) }),
      reserva({ id: 'b', inicio: d(17, 9), fim: d(17, 12) }),
      reserva({ id: 'c', inicio: d(17, 9), fim: d(17, 12), cancelada_em: d(14, 9) }),
    ]
    expect(reservasDoDia(lista, new Date(2026, 11, 16)).map((r) => r.id)).toEqual(['a'])
    expect(reservasDoDia(lista, new Date(2026, 11, 17)).map((r) => r.id)).toEqual(['a', 'b'])
    expect(reservasDoDia(lista, new Date(2026, 11, 19))).toEqual([])
  })

  it('uma reserva que acaba à meia-noite não ocupa o dia seguinte', () => {
    const lista = [reserva({ inicio: new Date(2026, 11, 16, 20).toISOString(), fim: new Date(2026, 11, 17, 0).toISOString() })]
    expect(reservasDoDia(lista, new Date(2026, 11, 17))).toEqual([])
    expect(reservasDoDia(lista, new Date(2026, 11, 16))).toHaveLength(1)
  })
})
