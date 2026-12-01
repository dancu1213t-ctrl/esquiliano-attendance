const CACHE = 'esquiliano-shell-3672215c68ad95d5';
const SHELL = [
  ...new Set([
    ...Array.from({ length: 31 }, (_, i) => './assets/stickers/' + i + '.webp'),
    './',
    './assets/fonts/source-sans-3-semibold.woff2',
    './workspace-shell.css?v=3672215c68ad95d5',
    './workspace-navigation.js?v=3672215c68ad95d5',
    './index.html',
    './brand-theme.css?v=3672215c68ad95d5',
    './assets/christmas-clock.png?v=2',
    './assets/christmas-ornaments.jpg',
    './app.css?v=3672215c68ad95d5',
    './schedule.js?v=3672215c68ad95d5',
    './subscriptions.js?v=3672215c68ad95d5',
    './session-transport.js?v=3672215c68ad95d5',
    './app.js?v=3672215c68ad95d5',
    './app-updates.js?v=3672215c68ad95d5',
    './app-updates.css?v=3672215c68ad95d5',
    './portfolio.js?v=3672215c68ad95d5',
    './portfolio-contracts.js?v=3672215c68ad95d5',
    './portfolio-signature-pad.js?v=3672215c68ad95d5',
    './portfolio-gov-docs.js?v=3672215c68ad95d5',
    './portfolio-gov-docs.css?v=3672215c68ad95d5',
    './portfolio-template-editor.js?v=3672215c68ad95d5',
    './portfolio-contracts.css?v=3672215c68ad95d5',
    './portfolio-contract-pdf.js?v=3672215c68ad95d5',
    './portfolio-contract-document-pdf.js?v=3672215c68ad95d5',
    './vendor/pdf-lib.min.js',
    './assets/portfolio/video-cover.jpg',
    './assets/portfolio/flyers-cover.jpg',
    './assets/portfolio/commercial-cover.jpg',
    './portfolio.css?v=3672215c68ad95d5',
    './workspace.js?v=3672215c68ad95d5',
    './workspace.css?v=3672215c68ad95d5',
    './attendance-state.js?v=3672215c68ad95d5',
    './bobby.css?v=3672215c68ad95d5',
    './bobby-facts.js?v=3672215c68ad95d5',
    './bobby-commands.js?v=3672215c68ad95d5',
    './bobby.js?v=3672215c68ad95d5',
    './music.js?v=3672215c68ad95d5',
    './loop-viewport.js?v=3672215c68ad95d5',
    './loop.js?v=3672215c68ad95d5',
    './loop.css?v=3672215c68ad95d5',
    './departments.js?v=3672215c68ad95d5',
    './departments.css?v=3672215c68ad95d5',
    './loop-call-output.js?v=3672215c68ad95d5',
    './loop-sounds.js?v=3672215c68ad95d5',
    './loop-calls.js?v=3672215c68ad95d5',
    './loop-calls.css?v=3672215c68ad95d5',
    './config.js',
    './work-hours.js?v=3672215c68ad95d5',
    './timesheet-export.js?v=3672215c68ad95d5',
    './vendor/exceljs.min.js',
    './assets/report-header.png',
    './staff.js?v=3672215c68ad95d5',
    './staff-week.js?v=3672215c68ad95d5',
    './staff.css?v=3672215c68ad95d5',
    './assets/favicon.png?v=10',
    './manifest.webmanifest',
    './vendor/supabase.js',
    './vendor/jsqr.js',
    './vendor/qrcode.js',
    './assets/icon-192.png?v=10',
    './assets/icon-512.png?v=10',
  ]),
];
self.addEventListener('install', (e) => {
  const precache = caches
    .open(CACHE)
    .then((c) => Promise.allSettled(SHELL.map((path) => c.add(path))))
    .catch(() => {});
  let timer;
  e.waitUntil(
    Promise.race([precache, new Promise((resolve) => (timer = setTimeout(resolve, 8000)))])
      .finally(() => clearTimeout(timer))
      .then(() => self.skipWaiting()),
  );
});
self.addEventListener('activate', (e) =>
  e.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => k.startsWith('esquiliano-shell-') && k !== CACHE)
            .map((k) => caches.delete(k)),
        ),
      )
      .catch(() => {})
      .then(() => self.clients.claim()),
  ),
);
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== self.location.origin) return;
  e.respondWith(
    fetch(e.request)
      .then((r) => {
        if (r.ok && SHELL.some((p) => new URL(p, self.location).href === e.request.url)) {
          const copy = r.clone();
          caches
            .open(CACHE)
            .then((c) => c.put(e.request, copy))
            .catch(() => {});
        }
        return r;
      })
      .catch(() =>
        caches.match(e.request).then((r) => r || new Response('Offline', { status: 503 })),
      ),
  );
});
self.addEventListener('push', (e) => {
  let data = { title: 'Esquiliano', body: 'You have a new notification.' };
  try {
    data = { ...data, ...e.data.json() };
  } catch {}
  e.waitUntil(
    self.registration.showNotification(data.title, {
      body: data.body,
      icon: 'assets/icon-192.png?v=10',
      badge: 'assets/icon-192.png?v=10',
      tag: data.id || 'esquiliano',
      data: {
        url: /^Incoming (voice|video) call|^Message from /.test(data.title)
          ? './?view=loop'
          : './?view=inbox',
      },
    }),
  );
});
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  e.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true }).then(async (list) => {
      for (const c of list) {
        if (new URL(c.url).origin === self.location.origin) {
          await c.focus();
          c.postMessage({
            type: e.notification.data?.url?.includes('view=loop') ? 'open-loop' : 'open-inbox',
          });
          return;
        }
      }
      return clients.openWindow(
        e.notification.data?.url?.includes('view=loop') ? './?view=loop' : './?view=inbox',
      );
    }),
  );
});

self.addEventListener('message', (event) => {
  if (event.data?.type === 'SKIP_WAITING') event.waitUntil(self.skipWaiting());
});
