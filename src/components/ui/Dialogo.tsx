import { useEffect, useId, useRef, type ReactNode } from 'react'
import { Button } from './Button'

type DialogoProps = {
  aberto: boolean
  titulo: string
  children?: ReactNode
  textoConfirmar?: string
  textoCancelar?: string
  perigo?: boolean
  aProcessar?: boolean
  aoConfirmar: () => void
  aoCancelar: () => void
}

/** Diálogo de confirmação modal. Fecha com Escape ou ao clicar fora. */
export function Dialogo({
  aberto,
  titulo,
  children,
  textoConfirmar = 'Confirmar',
  textoCancelar = 'Cancelar',
  perigo = false,
  aProcessar = false,
  aoConfirmar,
  aoCancelar,
}: DialogoProps) {
  const idTitulo = useId()
  const refCancelar = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (!aberto) return
    refCancelar.current?.focus()
    const tecla = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !aProcessar) aoCancelar()
    }
    document.addEventListener('keydown', tecla)
    return () => document.removeEventListener('keydown', tecla)
  }, [aberto, aProcessar, aoCancelar])

  if (!aberto) return null

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-4">
      <button
        type="button"
        aria-label="Fechar"
        tabIndex={-1}
        className="absolute inset-0 bg-painel/60"
        onClick={() => !aProcessar && aoCancelar()}
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={idTitulo}
        className="relative flex max-h-[92dvh] w-full max-w-md flex-col rounded-t-base bg-superficie shadow-xl sm:max-h-[calc(100dvh-2rem)] sm:rounded-base"
      >
        <h2 id={idTitulo} className="shrink-0 px-5 pt-5 text-xl sm:px-6 sm:pt-6">
          {titulo}
        </h2>
        {children && (
          <div className="mt-3 min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 text-sm text-texto sm:px-6">{children}</div>
        )}
        <div className="mt-4 flex shrink-0 flex-col-reverse gap-2 border-t border-linha px-5 pt-4 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:flex-row sm:justify-end sm:px-6 sm:pb-6">
          <Button ref={refCancelar} variante="secundario" onClick={aoCancelar} disabled={aProcessar}>
            {textoCancelar}
          </Button>
          <Button variante={perigo ? 'perigo' : 'primario'} onClick={aoConfirmar} aCarregar={aProcessar}>
            {textoConfirmar}
          </Button>
        </div>
      </div>
    </div>
  )
}
