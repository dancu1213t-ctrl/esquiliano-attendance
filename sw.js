const CACHE = 'esquiliano-shell-627f369ad1d32928';
const SHELL = [
  ...new Set([
    ...Array.from({ length: 31 }, (_, i) => './assets/stickers/' + i + '.webp'),
    './',
    './workspace-shell.css?v=627f369ad1d32928',
    './workspace-navigation.js?v=627f369ad1d32928',
    './index.html',
    './brand-theme.css?v=627f369ad1d32928',
    './assets/christmas-clock.png?v=2',
    './assets/christmas-ornaments.jpg',
    './app.css?v=627f369ad1d32928',
    './schedule.js?v=627f369ad1d32928',
    './subscriptions.js?v=627f369ad1d32928',
    './session-transport.js?v=627f369ad1d32928',
    './app.js?v=627f369ad1d32928',
    './app-updates.js?v=627f369ad1d32928',
    './app-updates.css?v=627f369ad1d32928',
    './portfolio.js?v=627f369ad1d32928',
    './portfolio-contracts.js?v=627f369ad1d32928',
    './portfolio-signature-pad.js?v=627f369ad1d32928',
    './portfolio-gov-docs.js?v=627f369ad1d32928',
    './portfolio-gov-docs.css?v=627f369ad1d32928',
    './portfolio-template-editor.js?v=627f369ad1d32928',
    './portfolio-contracts.css?v=627f369ad1d32928',
    './portfolio-contract-pdf.js?v=627f369ad1d32928',
    './portfolio-contract-document-pdf.js?v=627f369ad1d32928',
    './vendor/pdf-lib.min.js',
    './assets/portfolio/video-cover.jpg',
    './assets/portfolio/flyers-cover.jpg',
    './assets/portfolio/commercial-cover.jpg',
    './portfolio.css?v=627f369ad1d32928',
    './workspace.js?v=627f369ad1d32928',
    './workspace.css?v=627f369ad1d32928',
    './attendance-state.js?v=627f369ad1d32928',
    './bobby.css?v=627f369ad1d32928',
    './bobby-facts.js?v=627f369ad1d32928',
    './bobby-commands.js?v=627f369ad1d32928',
    './bobby.js?v=627f369ad1d32928',
    './music.js?v=627f369ad1d32928',
    './loop-viewport.js?v=627f369ad1d32928',
    './loop.js?v=627f369ad1d32928',
    './loop.css?v=627f369ad1d32928',
    './departments.js?v=627f369ad1d32928',
    './departments.css?v=627f369ad1d32928',
    './loop-call-output.js?v=627f369ad1d32928',
    './loop-sounds.js?v=627f369ad1d32928',
    './loop-calls.js?v=627f369ad1d32928',
    './loop-calls.css?v=627f369ad1d32928',
    './config.js',
    './work-hours.js?v=627f369ad1d32928',
    './timesheet-export.js?v=627f369ad1d32928',
    './vendor/exceljs.min.js',
    './assets/report-header.png',
    './staff.js?v=627f369ad1d32928',
    './staff-week.js?v=627f369ad1d32928',
    './staff.css?v=627f369ad1d32928',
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
