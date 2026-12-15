import type { ButtonHTMLAttributes } from 'react'
import { cn } from '../../lib/cn'
import { classesBotao, type Tamanho, type Variante } from './botao'

export type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variante?: Variante
  tamanho?: Tamanho
  aCarregar?: boolean
  larguraTotal?: boolean
}

export function Button({
  variante = 'primario',
  tamanho = 'md',
  aCarregar = false,
  larguraTotal = false,
  className,
  disabled,
  children,
  type = 'button',
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      disabled={disabled || aCarregar}
      aria-busy={aCarregar || undefined}
      className={classesBotao(variante, tamanho, cn(larguraTotal && 'w-full', className))}
      {...props}
    >
      {aCarregar ? 'A processar...' : children}
    </button>
  )
}
