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
        className="relative w-full max-w-md rounded-t-base bg-superficie p-5 shadow-xl sm:rounded-base sm:p-6"
      >
        <h2 id={idTitulo} className="text-xl">
          {titulo}
        </h2>
        {children && <div className="mt-3 text-sm text-texto">{children}</div>}
        <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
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
