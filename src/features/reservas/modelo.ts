import {
  addHours,
  eachDayOfInterval,
  endOfDay,
  endOfMonth,
  endOfWeek,
  format,
  isSameDay,
  startOfDay,
  startOfMonth,
  startOfWeek,
} from 'date-fns'
import { formatarDataHoraCurta } from '../../lib/datas'
import type { Papel, Reserva } from '../../lib/database.types'

type Pessoa = { id: string; nome: string }

/** Reserva com o nome de quem a fez (ficha da ferramenta). */
export type ReservaDetalhada = Reserva & { utilizador: Pessoa | null }

/** Reserva com a ferramenta e o nome de quem a fez (páginas de reservas). */
export type ReservaComFerramenta = Reserva & {
  ferramenta: { id: string; nome: string; codigo_interno: string } | null
  utilizador: Pessoa | null
}

export type EstadoReserva = 'em_curso' | 'futura' | 'terminada' | 'cancelada'

export const MAX_DIAS_RESERVA = 366

export function estadoReserva(r: Pick<Reserva, 'inicio' | 'fim' | 'cancelada_em'>, agora: Date): EstadoReserva {
  if (r.cancelada_em) return 'cancelada'
  if (new Date(r.fim) <= agora) return 'terminada'
  return new Date(r.inicio) <= agora ? 'em_curso' : 'futura'
}

/** Ainda não cancelada nem terminada. */
export function reservaAtiva(r: Pick<Reserva, 'fim' | 'cancelada_em'>, agora: Date): boolean {
  return !r.cancelada_em && new Date(r.fim) > agora
}

type Periodo = { inicio: string | Date; fim: string | Date }

/** Dois períodos sobrepõem-se se cada um começa antes de o outro acabar. */
export function sobrepoe(a: Periodo, b: Periodo): boolean {
  return new Date(a.inicio) < new Date(b.fim) && new Date(b.inicio) < new Date(a.fim)
}

/** Reservas ativas de outras pessoas que se sobrepõem ao período indicado. */
export function conflitos<T extends Reserva>(reservas: T[], inicio: Date, fim: Date, agora: Date, euId: string): T[] {
  return reservas.filter((r) => r.utilizador_id !== euId && reservaAtiva(r, agora) && sobrepoe(r, { inicio, fim }))
}

/** "15/12/2026 09:00 a 17:00" no mesmo dia; "15/12/2026 09:00 a 17/12/2026 17:00" em dias diferentes. */
export function periodoTexto(r: Pick<Reserva, 'inicio' | 'fim'>): string {
  const inicio = new Date(r.inicio)
  const fim = new Date(r.fim)
  const fimTexto = isSameDay(inicio, fim) ? format(fim, 'HH:mm') : formatarDataHoraCurta(fim)
  return `${formatarDataHoraCurta(inicio)} a ${fimTexto}`
}

export function podeCancelar(
  r: Pick<Reserva, 'utilizador_id' | 'fim' | 'cancelada_em'>,
  eu: { id: string; papel: Papel },
  agora: Date,
): boolean {
  return reservaAtiva(r, agora) && (r.utilizador_id === eu.id || eu.papel !== 'utilizador')
}

/** Próxima hora certa: 09:20 passa a 10:00. */
export function proximaHora(agora: Date): Date {
  const d = new Date(agora)
  d.setMinutes(0, 0, 0)
  return addHours(d, 1)
}

export function validarReserva(
  inicioLocal: string,
  fimLocal: string,
  agora: Date,
): { inicio?: string; fim?: string } {
  const erros: { inicio?: string; fim?: string } = {}
  const inicio = inicioLocal ? new Date(inicioLocal) : null
  const fim = fimLocal ? new Date(fimLocal) : null
  if (!inicio || Number.isNaN(inicio.getTime())) erros.inicio = 'Indique o início.'
  if (!fim || Number.isNaN(fim.getTime())) erros.fim = 'Indique o fim.'
  if (erros.inicio || erros.fim || !inicio || !fim) return erros
  if (fim <= inicio) erros.fim = 'O fim tem de ser depois do início.'
  else if (fim <= agora) erros.fim = 'O fim tem de ser no futuro.'
  else if (fim.getTime() - inicio.getTime() > MAX_DIAS_RESERVA * 24 * 3600 * 1000)
    erros.fim = `Uma reserva não pode durar mais de ${MAX_DIAS_RESERVA} dias.`
  return erros
}

/** Semanas do mês (segunda a domingo), incluindo os dias vizinhos que completam a grelha. */
export function semanasDoMes(mes: Date): Date[][] {
  const dias = eachDayOfInterval({
    start: startOfWeek(startOfMonth(mes), { weekStartsOn: 1 }),
    end: endOfWeek(endOfMonth(mes), { weekStartsOn: 1 }),
  })
  const semanas: Date[][] = []
  for (let i = 0; i < dias.length; i += 7) semanas.push(dias.slice(i, i + 7))
  return semanas
}

/** Reservas não canceladas que ocupam algum momento do dia. */
export function reservasDoDia<T extends Pick<Reserva, 'inicio' | 'fim' | 'cancelada_em'>>(reservas: T[], dia: Date): T[] {
  const periodo = { inicio: startOfDay(dia), fim: endOfDay(dia) }
  return reservas.filter((r) => !r.cancelada_em && sobrepoe(r, periodo))
}

export const DIAS_DA_SEMANA = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom']
