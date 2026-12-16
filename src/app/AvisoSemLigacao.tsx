import { useSyncExternalStore } from 'react'

function subscrever(aoMudar: () => void): () => void {
  window.addEventListener('online', aoMudar)
  window.addEventListener('offline', aoMudar)
  return () => {
    window.removeEventListener('online', aoMudar)
    window.removeEventListener('offline', aoMudar)
  }
}

/** A aplicação precisa de ligação à internet: avisa quando ela falha, em vez de mostrar erros soltos. */
export function AvisoSemLigacao() {
  const online = useSyncExternalStore(subscrever, () => navigator.onLine, () => true)
  if (online) return null
  return (
    <div role="status" className="border-b border-indisponivel/30 bg-indisponivel/10 px-4 py-2 text-sm text-indisponivel sm:px-6 lg:px-10">
      Sem ligação à internet. A aplicação não funciona sem ligação; volte a tentar quando a rede regressar.
    </div>
  )
}
