// Live AI Classroom PRO Service Worker — Web Push & Android Notification Handler
self.addEventListener('install', (event) => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('push', (event) => {
  let payload = {
    title: 'Live AI Classroom PRO',
    body: 'You have a new classroom notification.',
    url: '/#student/home',
    tag: 'classroom-alert'
  };

  if (event.data) {
    try {
      const parsed = event.data.json();
      payload = { ...payload, ...parsed };
    } catch {
      const text = event.data.text();
      if (text) payload.body = text;
    }
  }

  const options = {
    body: payload.body,
    tag: payload.tag || 'classroom-alert',
    renotify: true,
    vibrate: [200, 100, 200],
    data: {
      url: payload.url || '/#student/home'
    }
  };

  event.waitUntil(
    self.registration.showNotification(payload.title || 'Live AI Classroom PRO', options)
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const targetPath = (event.notification.data && event.notification.data.url) || '/#student/home';
  const normalizedUrl = targetPath.startsWith('http')
    ? targetPath
    : `${self.location.origin}${targetPath.startsWith('/') ? targetPath : '/' + targetPath}`;

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientsList) => {
      for (const client of clientsList) {
        if ('focus' in client) {
          client.focus();
          if ('navigate' in client) {
            return client.navigate(normalizedUrl);
          }
          return client;
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(normalizedUrl);
      }
      return undefined;
    })
  );
});
