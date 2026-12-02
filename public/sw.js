// Service worker: recebe as notificações push e abre o app ao tocar nelas.
self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()))

self.addEventListener('push', (event) => {
  let data = {}
  try {
    data = event.data ? event.data.json() : {}
  } catch (e) {
    data = { title: 'Impulsionaí', body: event.data ? event.data.text() : '' }
  }
  const title = data.title || 'Impulsionaí'
  // Ícone colorido por tipo de aviso (o sistema do celular não deixa mudar o fundo da notificação)
  const ICONS = {
    task_due: '/notif/due.png',
    task_overdue: '/notif/overdue.png',
    client_approved: '/notif/approved.png',
    client_changes: '/notif/changes.png',
  }
  const options = {
    body: data.body || '',
    icon: ICONS[data.type] || '/icon-192.png',
    badge: '/notif/badge.png',
    tag: data.tag || undefined,
    data: { url: data.url || '/demandas' },
  }
  event.waitUntil(self.registration.showNotification(title, options))
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const url = (event.notification.data && event.notification.data.url) || '/'
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
      for (const client of list) {
        if ('focus' in client) {
          client.navigate(url)
          return client.focus()
        }
      }
      return self.clients.openWindow(url)
    })
  )
})
