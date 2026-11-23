const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { JSDOM } = require('../tmp/test-runtime/node_modules/jsdom');
const dom = new JSDOM(
  '<meta name="app-version" content="v1"><button id="updateApp"></button><p id="appUpdateStatus"></p>',
);
const w = dom.window;
let version = 'v1',
  offline = false,
  stamp = 100000,
  navigation = null,
  updates = 0,
  interval;
const registration = {
  installing: null,
  waiting: null,
  update: async () => {
    updates++;
  },
};
const sw = new w.EventTarget();
sw.getRegistration = async () => registration;
const storage = { employee: 'signed-in', admin: 'signed-in' };
const context = {
  document: w.document,
  window: w,
  navigator: { serviceWorker: sw },
  location: {
    href: 'https://example.test/?view=profile',
    replace: (url) => {
      navigation = url;
    },
  },
  URL,
  Date: { now: () => stamp },
  setInterval: (fn) => {
    interval = fn;
  },
  setTimeout,
  clearTimeout,
  fetch: async (url, options) => {
    assert.equal(url, 'app-release.json');
    assert.equal(options.cache, 'no-store');
    if (offline) throw Error('Offline');
    return { ok: true, json: async () => ({ version }) };
  },
  localStorage: storage,
};
const tick = () => new Promise(setImmediate);
vm.createContext(context);
vm.runInContext(fs.readFileSync(__dirname + '/../app-updates.js', 'utf8'), context);
(async () => {
  await tick();
  const notice = w.document.querySelector('.app-update-notice');
  const button = w.document.querySelector('#updateApp');
  assert(notice.classList.contains('hidden'));
  assert.equal(updates, 0, 'checking must not reload or replace a working session');
  version = 'v2';
  stamp += 31000;
  interval();
  await tick();
  assert(!notice.classList.contains('hidden'));
  assert(button.textContent.includes('New version'));
  const later = [...notice.querySelectorAll('button')].find((b) => b.textContent === 'Later');
  later.onclick();
  stamp += 31000;
  interval();
  await tick();
  assert(notice.classList.contains('hidden'));
  version = 'v3';
  stamp += 31000;
  interval();
  await tick();
  assert(!notice.classList.contains('hidden'));
  await button.onclick();
  assert.equal(updates, 1);
  assert.equal(new URL(navigation).searchParams.get('_app_release'), 'v3');
  assert.equal(new URL(navigation).searchParams.get('view'), 'profile');
  assert.deepEqual(storage, { employee: 'signed-in', admin: 'signed-in' });
  navigation = null;
  offline = true;
  await button.onclick();
  assert.equal(navigation, null);
  assert(w.document.querySelector('#appUpdateStatus').textContent.includes('Offline'));
  assert.equal(button.disabled, false);
  offline = false;
  const worker = new w.EventTarget();
  worker.state = 'installing';
  worker.postMessage = () => {};
  registration.update = async () => {
    registration.installing = worker;
    setImmediate(() => {
      worker.state = 'activated';
      worker.dispatchEvent(new w.Event('statechange'));
    });
  };
  await button.onclick();
  assert(navigation);
  console.log(
    'App updates passed: new-release notices, defer, session preservation, cache bypass, installation wait and offline retry.',
  );
  dom.window.close();
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
  dom.window.close();
});
