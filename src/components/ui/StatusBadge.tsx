import { cn } from '../../lib/cn'
import { ROTULOS_ESTADO, type Estado } from './estado'

const estilos: Record<Estado, string> = {
  disponivel: 'bg-disponivel-fundo text-disponivel border-disponivel/30',
  em_uso: 'bg-em-uso-fundo text-em-uso border-em-uso/30',
  reservado: 'bg-reservado-fundo text-reservado border-reservado/30',
  indisponivel: 'bg-indisponivel-fundo text-indisponivel border-indisponivel/30',
  a_vencer: 'bg-a-vencer-fundo text-a-vencer border-a-vencer/30',
}

type StatusBadgeProps = {
  estado: Estado
  /** Texto alternativo, por exemplo o motivo de indisponibilidade. */
  texto?: string
  className?: string
}

export function StatusBadge({ estado, texto, className }: StatusBadgeProps) {
  return (
    <span
      className={cn(
        'rotulo inline-flex items-center rounded-base border px-2 py-0.5 text-[11px] whitespace-nowrap',
        estilos[estado],
        className,
      )}
    >
      {texto ?? ROTULOS_ESTADO[estado]}
    </span>
  )
}
