const CACHE = 'esquiliano-shell-39cc59ad16ec2c35';
const SHELL = [
  ...new Set([
    ...Array.from({ length: 31 }, (_, i) => './assets/stickers/' + i + '.webp'),
    './',
    './assets/fonts/source-sans-3-semibold.woff2',
    './workspace-shell.css?v=39cc59ad16ec2c35',
    './workspace-navigation.js?v=39cc59ad16ec2c35',
    './index.html',
    './brand-theme.css?v=39cc59ad16ec2c35',
    './assets/christmas-clock.png?v=2',
    './assets/christmas-ornaments.jpg',
    './app.css?v=39cc59ad16ec2c35',
    './schedule.js?v=39cc59ad16ec2c35',
    './subscriptions.js?v=39cc59ad16ec2c35',
    './session-transport.js?v=39cc59ad16ec2c35',
    './app.js?v=39cc59ad16ec2c35',
    './app-updates.js?v=39cc59ad16ec2c35',
    './app-updates.css?v=39cc59ad16ec2c35',
    './portfolio.js?v=39cc59ad16ec2c35',
    './portfolio-contracts.js?v=39cc59ad16ec2c35',
    './portfolio-signature-pad.js?v=39cc59ad16ec2c35',
    './portfolio-gov-docs.js?v=39cc59ad16ec2c35',
    './portfolio-gov-docs.css?v=39cc59ad16ec2c35',
    './portfolio-template-editor.js?v=39cc59ad16ec2c35',
    './portfolio-contracts.css?v=39cc59ad16ec2c35',
    './portfolio-contract-pdf.js?v=39cc59ad16ec2c35',
    './portfolio-contract-document-pdf.js?v=39cc59ad16ec2c35',
    './vendor/pdf-lib.min.js',
    './assets/portfolio/video-cover.jpg',
    './assets/portfolio/flyers-cover.jpg',
    './assets/portfolio/commercial-cover.jpg',
    './portfolio.css?v=39cc59ad16ec2c35',
    './workspace.js?v=39cc59ad16ec2c35',
    './workspace.css?v=39cc59ad16ec2c35',
    './attendance-state.js?v=39cc59ad16ec2c35',
    './bobby.css?v=39cc59ad16ec2c35',
    './bobby-facts.js?v=39cc59ad16ec2c35',
    './bobby-commands.js?v=39cc59ad16ec2c35',
    './bobby.js?v=39cc59ad16ec2c35',
    './music.js?v=39cc59ad16ec2c35',
    './loop-viewport.js?v=39cc59ad16ec2c35',
    './loop.js?v=39cc59ad16ec2c35',
    './loop.css?v=39cc59ad16ec2c35',
    './departments.js?v=39cc59ad16ec2c35',
    './departments.css?v=39cc59ad16ec2c35',
    './loop-call-output.js?v=39cc59ad16ec2c35',
    './loop-sounds.js?v=39cc59ad16ec2c35',
    './loop-calls.js?v=39cc59ad16ec2c35',
    './loop-calls.css?v=39cc59ad16ec2c35',
    './config.js',
    './work-hours.js?v=39cc59ad16ec2c35',
    './timesheet-export.js?v=39cc59ad16ec2c35',
    './vendor/exceljs.min.js',
    './assets/report-header.png',
    './staff.js?v=39cc59ad16ec2c35',
    './staff-week.js?v=39cc59ad16ec2c35',
    './staff.css?v=39cc59ad16ec2c35',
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
