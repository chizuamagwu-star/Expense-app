// Service worker for the website's reminders (10pm check-in, Monday 9am week summary). It only shows the notification and the badge.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));

self.addEventListener('push', (event) => {
  let data = {};
  try { data = event.data ? event.data.json() : {}; } catch (_e) { data = {}; }
  const title = data.title || 'Did you forget anything today?';
  event.waitUntil(Promise.all([
    self.registration.showNotification(title, { body: data.body || 'Add it in two taps.', icon: '/icon-192.png', badge: '/icon-192.png', tag: data.tag || 'evening-checkin', data: { url: data.url || '/' } }),
    data.badge !== false && self.navigator && self.navigator.setAppBadge ? self.navigator.setAppBadge(1).catch(() => {}) : Promise.resolve(),
  ]));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const url = (event.notification.data && event.notification.data.url) || '/';
  event.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
    for (const c of list) {
      if ('focus' in c) return (url !== '/' && 'navigate' in c ? c.navigate(url).catch(() => c) : Promise.resolve(c)).then((w) => (w || c).focus());
    }
    return self.clients.openWindow(url);
  }));
});
