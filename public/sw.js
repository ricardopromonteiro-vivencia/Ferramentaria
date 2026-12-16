/*
 * Service worker da Ferramentaria.
 * Por agora só trata das notificações push. O modo offline e o manifesto completo chegam na Task 15.
 * Sem cache: não guarda nenhuma página, por isso não há versões antigas da aplicação presas no dispositivo.
 */

self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', (evento) => evento.waitUntil(self.clients.claim()))

// O servidor envia JSON: { titulo, corpo, url, tag }
self.addEventListener('push', (evento) => {
  let dados = {}
  try {
    dados = evento.data ? evento.data.json() : {}
  } catch {
    dados = { titulo: 'Ferramentaria', corpo: evento.data ? evento.data.text() : '' }
  }

  const titulo = dados.titulo || 'Ferramentaria'
  evento.waitUntil(
    self.registration.showNotification(titulo, {
      body: dados.corpo || '',
      // Avisos com a mesma etiqueta substituem-se em vez de se acumularem
      tag: dados.tag,
      data: { url: dados.url || '/notificacoes' },
    }),
  )
})

// Ao tocar na notificação: foca a aplicação se já estiver aberta, senão abre-a
self.addEventListener('notificationclick', (evento) => {
  evento.notification.close()

  // Só abre endereços da própria aplicação
  let destino = new URL('/notificacoes', self.location.origin).href
  try {
    const candidato = new URL((evento.notification.data && evento.notification.data.url) || '/notificacoes', self.location.origin)
    if (candidato.origin === self.location.origin) destino = candidato.href
  } catch {
    // Endereço inválido: fica o centro de notificações
  }

  evento.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(async (janelas) => {
      for (const janela of janelas) {
        if (new URL(janela.url).origin === self.location.origin) {
          await janela.focus()
          if ('navigate' in janela) await janela.navigate(destino)
          return
        }
      }
      await self.clients.openWindow(destino)
    }),
  )
})
