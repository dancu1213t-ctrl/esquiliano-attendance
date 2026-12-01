const CACHE = 'esquiliano-shell-9184a9f8b7c598c9';
const SHELL = [
  ...new Set([
    ...Array.from({ length: 31 }, (_, i) => './assets/stickers/' + i + '.webp'),
    './',
    './assets/fonts/source-sans-3-semibold.woff2',
    './workspace-shell.css?v=9184a9f8b7c598c9',
    './workspace-navigation.js?v=9184a9f8b7c598c9',
    './index.html',
    './brand-theme.css?v=9184a9f8b7c598c9',
    './assets/christmas-clock.png?v=2',
    './assets/christmas-ornaments.jpg',
    './app.css?v=9184a9f8b7c598c9',
    './schedule.js?v=9184a9f8b7c598c9',
    './subscriptions.js?v=9184a9f8b7c598c9',
    './session-transport.js?v=9184a9f8b7c598c9',
    './app.js?v=9184a9f8b7c598c9',
    './app-updates.js?v=9184a9f8b7c598c9',
    './app-updates.css?v=9184a9f8b7c598c9',
    './portfolio.js?v=9184a9f8b7c598c9',
    './portfolio-contracts.js?v=9184a9f8b7c598c9',
    './portfolio-signature-pad.js?v=9184a9f8b7c598c9',
    './portfolio-gov-docs.js?v=9184a9f8b7c598c9',
    './portfolio-gov-docs.css?v=9184a9f8b7c598c9',
    './portfolio-template-editor.js?v=9184a9f8b7c598c9',
    './portfolio-contracts.css?v=9184a9f8b7c598c9',
    './portfolio-contract-pdf.js?v=9184a9f8b7c598c9',
    './portfolio-contract-document-pdf.js?v=9184a9f8b7c598c9',
    './vendor/pdf-lib.min.js',
    './assets/portfolio/video-cover.jpg',
    './assets/portfolio/flyers-cover.jpg',
    './assets/portfolio/commercial-cover.jpg',
    './portfolio.css?v=9184a9f8b7c598c9',
    './workspace.js?v=9184a9f8b7c598c9',
    './workspace.css?v=9184a9f8b7c598c9',
    './attendance-state.js?v=9184a9f8b7c598c9',
    './bobby.css?v=9184a9f8b7c598c9',
    './bobby-facts.js?v=9184a9f8b7c598c9',
    './bobby-commands.js?v=9184a9f8b7c598c9',
    './bobby.js?v=9184a9f8b7c598c9',
    './music.js?v=9184a9f8b7c598c9',
    './loop-viewport.js?v=9184a9f8b7c598c9',
    './loop.js?v=9184a9f8b7c598c9',
    './loop.css?v=9184a9f8b7c598c9',
    './departments.js?v=9184a9f8b7c598c9',
    './departments.css?v=9184a9f8b7c598c9',
    './loop-call-output.js?v=9184a9f8b7c598c9',
    './loop-sounds.js?v=9184a9f8b7c598c9',
    './loop-calls.js?v=9184a9f8b7c598c9',
    './loop-calls.css?v=9184a9f8b7c598c9',
    './config.js',
    './work-hours.js?v=9184a9f8b7c598c9',
    './timesheet-export.js?v=9184a9f8b7c598c9',
    './vendor/exceljs.min.js',
    './assets/report-header.png',
    './staff.js?v=9184a9f8b7c598c9',
    './staff-week.js?v=9184a9f8b7c598c9',
    './staff.css?v=9184a9f8b7c598c9',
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
