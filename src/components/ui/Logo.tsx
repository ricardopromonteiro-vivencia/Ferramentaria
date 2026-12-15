import { cn } from '../../lib/cn'

/**
 * Componente único do logótipo. Para trocar o ficheiro, substitua public/logo.png
 * (ou altere LOGO_SRC para /logo.svg).
 */
const LOGO_SRC = '/logo.png'

type LogoProps = {
  className?: string
  /** Versão clara para fundos escuros. */
  claro?: boolean
}

export function Logo({ className, claro = false }: LogoProps) {
  return (
    <img
      src={LOGO_SRC}
      alt="Cimertex"
      className={cn('h-5 w-auto select-none', claro && 'brightness-0 invert', className)}
      draggable={false}
    />
  )
}
