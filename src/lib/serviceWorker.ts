/** Regista o service worker (notificações push). Falhar não impede a aplicação de funcionar. */
export function registarServiceWorker(): void {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {
      // Sem service worker, só ficam sem push; os avisos continuam dentro da aplicação
    })
  })
}
