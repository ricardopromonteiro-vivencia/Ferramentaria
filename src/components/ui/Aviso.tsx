import type { ReactNode } from 'react'
import { cn } from '../../lib/cn'

type Tipo = 'erro' | 'sucesso' | 'info'

const estilos: Record<Tipo, string> = {
  erro: 'border-indisponivel/30 bg-indisponivel-fundo text-indisponivel',
  sucesso: 'border-disponivel/30 bg-disponivel-fundo text-disponivel',
  info: 'border-em-uso/30 bg-em-uso-fundo text-em-uso',
}

export function Aviso({
  tipo,
  children,
  aoFechar,
  className,
}: {
  tipo: Tipo
  children: ReactNode
  aoFechar?: () => void
  className?: string
}) {
  return (
    <div
      role={tipo === 'erro' ? 'alert' : 'status'}
      className={cn('flex items-start justify-between gap-3 rounded-base border px-3 py-2 text-sm', estilos[tipo], className)}
    >
      <div>{children}</div>
      {aoFechar && (
        <button type="button" onClick={aoFechar} className="rotulo shrink-0 text-xs underline-offset-4 hover:underline">
          Fechar
        </button>
      )}
    </div>
  )
}
