import { useState } from 'react'
import { addMonths, format, isSameDay, isSameMonth, startOfMonth, subMonths } from 'date-fns'
import { pt } from 'date-fns/locale/pt'
import { Button } from '../../components/ui'
import { cn } from '../../lib/cn'
import { DIAS_DA_SEMANA, reservasDoDia, semanasDoMes } from './modelo'
import type { Reserva } from '../../lib/database.types'

type CalendarioProps = {
  reservas: Array<Pick<Reserva, 'id' | 'inicio' | 'fim' | 'cancelada_em' | 'utilizador_id'>>
  /** Para destacar as reservas do próprio. */
  euId: string
  selecionado: Date | null
  /** Tocar no dia já selecionado limpa a seleção. */
  aoSelecionar: (dia: Date | null) => void
  mesInicial?: Date
}

const maiuscula = (t: string) => t.charAt(0).toUpperCase() + t.slice(1)

/** Calendário mensal (semana a começar à segunda-feira) com as reservas de cada dia. */
export function Calendario({ reservas, euId, selecionado, aoSelecionar, mesInicial }: CalendarioProps) {
  const [mes, setMes] = useState(() => startOfMonth(mesInicial ?? new Date()))
  const [hoje] = useState(() => new Date())
  const semanas = semanasDoMes(mes)

  return (
    <div>
      <div className="mb-3 flex items-center justify-between gap-2">
        <Button tamanho="sm" variante="secundario" onClick={() => setMes((m) => subMonths(m, 1))}>
          Anterior
        </Button>
        <h3 className="text-base" aria-live="polite">
          {maiuscula(format(mes, 'MMMM yyyy', { locale: pt }))}
        </h3>
        <Button tamanho="sm" variante="secundario" onClick={() => setMes((m) => addMonths(m, 1))}>
          Seguinte
        </Button>
      </div>

      <div className="grid grid-cols-7 gap-px rounded-base border border-linha bg-linha">
        {DIAS_DA_SEMANA.map((d) => (
          <div key={d} className="rotulo bg-fundo py-1.5 text-center text-[11px] text-texto-suave">
            {d}
          </div>
        ))}
        {semanas.flat().map((dia) => {
          const doDia = reservasDoDia(reservas, dia)
          const minhas = doDia.filter((r) => r.utilizador_id === euId).length
          const outras = doDia.length - minhas
          const escolhido = selecionado !== null && isSameDay(selecionado, dia)
          const descricao = `${format(dia, "d 'de' MMMM", { locale: pt })}${
            doDia.length ? `, ${doDia.length} ${doDia.length === 1 ? 'reserva' : 'reservas'}` : ''
          }`
          return (
            <button
              key={dia.toISOString()}
              type="button"
              aria-label={descricao}
              aria-pressed={escolhido}
              onClick={() => aoSelecionar(escolhido ? null : dia)}
              className={cn(
                'flex min-h-14 flex-col items-center gap-1 bg-superficie px-1 py-1.5 text-sm hover:bg-fundo',
                !isSameMonth(dia, mes) && 'text-texto-suave/50',
                isSameDay(dia, hoje) && 'font-bold text-marinho',
                escolhido && 'bg-em-uso-fundo ring-2 ring-destaque ring-inset',
              )}
            >
              <span>{format(dia, 'd')}</span>
              <span className="flex w-full flex-col gap-0.5" aria-hidden>
                {minhas > 0 && <span className="h-1 rounded-full bg-destaque" />}
                {outras > 0 && <span className="h-1 rounded-full bg-reservado" />}
              </span>
            </button>
          )
        })}
      </div>

      <p className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-texto-suave">
        <span className="flex items-center gap-1.5">
          <span aria-hidden className="inline-block h-1 w-4 rounded-full bg-destaque" />
          As minhas reservas
        </span>
        <span className="flex items-center gap-1.5">
          <span aria-hidden className="inline-block h-1 w-4 rounded-full bg-reservado" />
          Reservas de outros
        </span>
      </p>
    </div>
  )
}
