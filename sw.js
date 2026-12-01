const CACHE = 'esquiliano-shell-05f9285baa735638';
const SHELL = [
  ...new Set([
    ...Array.from({ length: 31 }, (_, i) => './assets/stickers/' + i + '.webp'),
    './',
    './assets/fonts/source-sans-3-semibold.woff2',
    './workspace-shell.css?v=05f9285baa735638',
    './workspace-navigation.js?v=05f9285baa735638',
    './index.html',
    './brand-theme.css?v=05f9285baa735638',
    './assets/christmas-clock.png?v=2',
    './assets/christmas-ornaments.jpg',
    './app.css?v=05f9285baa735638',
    './schedule.js?v=05f9285baa735638',
    './subscriptions.js?v=05f9285baa735638',
    './session-transport.js?v=05f9285baa735638',
    './app.js?v=05f9285baa735638',
    './app-updates.js?v=05f9285baa735638',
    './app-updates.css?v=05f9285baa735638',
    './portfolio.js?v=05f9285baa735638',
    './portfolio-contracts.js?v=05f9285baa735638',
    './portfolio-signature-pad.js?v=05f9285baa735638',
    './portfolio-gov-docs.js?v=05f9285baa735638',
    './portfolio-gov-docs.css?v=05f9285baa735638',
    './portfolio-template-editor.js?v=05f9285baa735638',
    './portfolio-contracts.css?v=05f9285baa735638',
    './portfolio-contract-pdf.js?v=05f9285baa735638',
    './portfolio-contract-document-pdf.js?v=05f9285baa735638',
    './vendor/pdf-lib.min.js',
    './assets/portfolio/video-cover.jpg',
    './assets/portfolio/flyers-cover.jpg',
    './assets/portfolio/commercial-cover.jpg',
    './portfolio.css?v=05f9285baa735638',
    './workspace.js?v=05f9285baa735638',
    './workspace.css?v=05f9285baa735638',
    './attendance-state.js?v=05f9285baa735638',
    './bobby.css?v=05f9285baa735638',
    './bobby-facts.js?v=05f9285baa735638',
    './bobby-commands.js?v=05f9285baa735638',
    './bobby.js?v=05f9285baa735638',
    './music.js?v=05f9285baa735638',
    './loop-viewport.js?v=05f9285baa735638',
    './loop.js?v=05f9285baa735638',
    './loop.css?v=05f9285baa735638',
    './departments.js?v=05f9285baa735638',
    './departments.css?v=05f9285baa735638',
    './loop-call-output.js?v=05f9285baa735638',
    './loop-sounds.js?v=05f9285baa735638',
    './loop-calls.js?v=05f9285baa735638',
    './loop-calls.css?v=05f9285baa735638',
    './config.js',
    './work-hours.js?v=05f9285baa735638',
    './timesheet-export.js?v=05f9285baa735638',
    './vendor/exceljs.min.js',
    './assets/report-header.png',
    './staff.js?v=05f9285baa735638',
    './staff-week.js?v=05f9285baa735638',
    './staff.css?v=05f9285baa735638',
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
