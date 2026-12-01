const CACHE = 'esquiliano-shell-fc5bfbadc4e3ba47';
const SHELL = [
  ...new Set([
    ...Array.from({ length: 31 }, (_, i) => './assets/stickers/' + i + '.webp'),
    './',
    './assets/fonts/source-sans-3-semibold.woff2',
    './workspace-shell.css?v=fc5bfbadc4e3ba47',
    './workspace-navigation.js?v=fc5bfbadc4e3ba47',
    './index.html',
    './brand-theme.css?v=fc5bfbadc4e3ba47',
    './assets/christmas-clock.png?v=2',
    './assets/christmas-ornaments.jpg',
    './app.css?v=fc5bfbadc4e3ba47',
    './schedule.js?v=fc5bfbadc4e3ba47',
    './subscriptions.js?v=fc5bfbadc4e3ba47',
    './session-transport.js?v=fc5bfbadc4e3ba47',
    './app.js?v=fc5bfbadc4e3ba47',
    './profile-contacts.js?v=fc5bfbadc4e3ba47',
    './app-updates.js?v=fc5bfbadc4e3ba47',
    './app-updates.css?v=fc5bfbadc4e3ba47',
    './portfolio.js?v=fc5bfbadc4e3ba47',
    './portfolio-contracts.js?v=fc5bfbadc4e3ba47',
    './portfolio-signature-pad.js?v=fc5bfbadc4e3ba47',
    './portfolio-gov-docs.js?v=fc5bfbadc4e3ba47',
    './portfolio-gov-docs.css?v=fc5bfbadc4e3ba47',
    './portfolio-template-editor.js?v=fc5bfbadc4e3ba47',
    './portfolio-contracts.css?v=fc5bfbadc4e3ba47',
    './portfolio-contract-pdf.js?v=fc5bfbadc4e3ba47',
    './portfolio-contract-document-pdf.js?v=fc5bfbadc4e3ba47',
    './vendor/pdf-lib.min.js',
    './assets/portfolio/video-cover.jpg',
    './assets/portfolio/flyers-cover.jpg',
    './assets/portfolio/commercial-cover.jpg',
    './portfolio.css?v=fc5bfbadc4e3ba47',
    './workspace.js?v=fc5bfbadc4e3ba47',
    './workspace.css?v=fc5bfbadc4e3ba47',
    './attendance-state.js?v=fc5bfbadc4e3ba47',
    './bobby.css?v=fc5bfbadc4e3ba47',
    './bobby-facts.js?v=fc5bfbadc4e3ba47',
    './bobby-commands.js?v=fc5bfbadc4e3ba47',
    './bobby.js?v=fc5bfbadc4e3ba47',
    './music.js?v=fc5bfbadc4e3ba47',
    './loop-viewport.js?v=fc5bfbadc4e3ba47',
    './loop.js?v=fc5bfbadc4e3ba47',
    './loop.css?v=fc5bfbadc4e3ba47',
    './departments.js?v=fc5bfbadc4e3ba47',
    './departments.css?v=fc5bfbadc4e3ba47',
    './loop-call-output.js?v=fc5bfbadc4e3ba47',
    './loop-sounds.js?v=fc5bfbadc4e3ba47',
    './loop-calls.js?v=fc5bfbadc4e3ba47',
    './loop-calls.css?v=fc5bfbadc4e3ba47',
    './config.js',
    './work-hours.js?v=fc5bfbadc4e3ba47',
    './timesheet-export.js?v=fc5bfbadc4e3ba47',
    './vendor/exceljs.min.js',
    './assets/report-header.png',
    './staff.js?v=fc5bfbadc4e3ba47',
    './staff-week.js?v=fc5bfbadc4e3ba47',
    './staff.css?v=fc5bfbadc4e3ba47',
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
