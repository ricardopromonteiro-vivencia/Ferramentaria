import { useEffect } from 'react'

type VisorImagemProps = {
  url: string | null
  descricao: string
  aoFechar: () => void
}

/** Mostra uma imagem em ecrã inteiro. Fecha com Escape ou ao tocar fora. */
export function VisorImagem({ url, descricao, aoFechar }: VisorImagemProps) {
  useEffect(() => {
    if (!url) return
    const tecla = (e: KeyboardEvent) => e.key === 'Escape' && aoFechar()
    document.addEventListener('keydown', tecla)
    return () => document.removeEventListener('keydown', tecla)
  }, [url, aoFechar])

  if (!url) return null
  return (
    <div role="dialog" aria-modal="true" aria-label={descricao} className="fixed inset-0 z-50 flex flex-col bg-painel/95">
      <div className="flex items-center justify-between gap-4 px-4 py-3 text-white">
        <span className="truncate text-sm">{descricao}</span>
        <button type="button" onClick={aoFechar} className="rotulo shrink-0 text-xs text-white/80 hover:text-white" autoFocus>
          Fechar
        </button>
      </div>
      <button type="button" aria-label="Fechar" onClick={aoFechar} className="flex min-h-0 flex-1 items-center justify-center p-4">
        <img src={url} alt={descricao} className="max-h-full max-w-full object-contain" />
      </button>
    </div>
  )
}
