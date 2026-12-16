import { useId, useRef, type KeyboardEvent, type ReactNode } from 'react'
import { cn } from '../../lib/cn'

export type Separador = { id: string; rotulo: string; conteudo: ReactNode }

type TabsProps = {
  separadores: Separador[]
  ativo: string
  aoMudar: (id: string) => void
}

/** Separadores acessíveis (setas esquerda e direita mudam de separador). */
export function Tabs({ separadores, ativo, aoMudar }: TabsProps) {
  const base = useId()
  const refs = useRef<Record<string, HTMLButtonElement | null>>({})
  const atual = separadores.find((s) => s.id === ativo) ?? separadores[0]

  function tecla(e: KeyboardEvent, indice: number) {
    const delta = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0
    if (!delta) return
    e.preventDefault()
    const seguinte = separadores[(indice + delta + separadores.length) % separadores.length]
    aoMudar(seguinte.id)
    refs.current[seguinte.id]?.focus()
  }

  return (
    <div>
      <div role="tablist" className="mb-6 flex gap-1 overflow-x-auto border-b border-linha">
        {separadores.map((s, i) => {
          const selecionado = s.id === atual.id
          return (
            <button
              key={s.id}
              ref={(el) => {
                refs.current[s.id] = el
              }}
              type="button"
              role="tab"
              id={`${base}-tab-${s.id}`}
              aria-selected={selecionado}
              aria-controls={`${base}-painel-${s.id}`}
              tabIndex={selecionado ? 0 : -1}
              onClick={() => aoMudar(s.id)}
              onKeyDown={(e) => tecla(e, i)}
              className={cn(
                'rotulo -mb-px border-b-[3px] px-4 py-2.5 text-[13px] whitespace-nowrap transition-colors',
                selecionado
                  ? 'border-destaque text-marinho'
                  : 'border-transparent text-texto-suave hover:text-marinho',
              )}
            >
              {s.rotulo}
            </button>
          )
        })}
      </div>
      <div role="tabpanel" id={`${base}-painel-${atual.id}`} aria-labelledby={`${base}-tab-${atual.id}`}>
        {atual.conteudo}
      </div>
    </div>
  )
}
