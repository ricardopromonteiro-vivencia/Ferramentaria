import { cn } from '../../lib/cn'

export type Variante = 'primario' | 'destaque' | 'secundario' | 'perigo' | 'fantasma'
export type Tamanho = 'sm' | 'md' | 'lg'

const variantes: Record<Variante, string> = {
  primario: 'bg-marinho text-white hover:bg-marinho-700 disabled:bg-marinho/50',
  destaque: 'bg-destaque text-white hover:bg-destaque-700 disabled:bg-destaque/50',
  secundario:
    'bg-superficie text-marinho border border-marinho/30 hover:border-marinho hover:bg-fundo disabled:text-marinho/40',
  perigo: 'bg-indisponivel text-white hover:brightness-90 disabled:opacity-50',
  fantasma: 'bg-transparent text-marinho hover:bg-marinho/5 disabled:text-marinho/40',
}

const tamanhos: Record<Tamanho, string> = {
  sm: 'h-8 px-3 text-xs',
  md: 'h-10 px-4 text-sm',
  lg: 'h-12 px-6 text-base',
}

/** Classes do botão, para aplicar também a ligações (Link) com aspeto de botão. */
export function classesBotao(variante: Variante = 'primario', tamanho: Tamanho = 'md', extra?: string) {
  return cn(
    'rotulo inline-flex items-center justify-center gap-2 rounded-base transition-colors disabled:cursor-not-allowed',
    variantes[variante],
    tamanhos[tamanho],
    extra,
  )
}
