const assert = require('node:assert/strict');
const fs = require('node:fs');
const { JSDOM } = require('../tmp/test-runtime/node_modules/jsdom');
const dom = new JSDOM('<nav id="desktop"></nav><nav id="mobile"></nav>', {
  runScripts: 'outside-only',
});
const w = dom.window;
w.eval(fs.readFileSync(__dirname + '/../workspace-navigation.js', 'utf8'));
const items = [
  ['clock', 'Clock'],
  ['work', 'Work'],
  ['history', 'History'],
  ['loop', 'Loop'],
  ['portfolio', 'Portfolio'],
  ['profile', 'Profile'],
  ['admin', 'Admin'],
];
const icons = Object.fromEntries(items.map(([key]) => [key, '<path d="M1 1h2"/>']));
const desktop = w.document.getElementById('desktop'),
  mobile = w.document.getElementById('mobile');
const render = (active) => {
  w.WorkspaceNavigation.render(desktop, items, active, icons, true);
  w.WorkspaceNavigation.render(mobile, items, active, icons);
};
render('clock');
assert.deepEqual(
  [...desktop.querySelectorAll('button')].map((b) => b.dataset.view),
  ['work', 'portfolio', 'clock', 'history', 'loop', 'admin', 'profile'],
);
assert.deepEqual(
  [...mobile.querySelectorAll('button')].map((b) => b.dataset.view),
  items.map(([key]) => key),
);
assert.equal(desktop.querySelectorAll('.workspace-nav-label').length, 2);
const original = [...desktop.querySelectorAll('button')];
const focused = desktop.querySelector('[data-view=loop]');
focused.focus();
for (let i = 0; i < 100; i++) render(i % 2 ? 'loop' : 'clock');
assert.equal(w.document.activeElement, focused);
assert(
  original.every((button, i) => button === desktop.querySelectorAll('button')[i]),
  'navigation updates reuse all button nodes',
);
assert.equal(desktop.querySelectorAll('[aria-current=page]').length, 1);
assert.equal(desktop.querySelector('[aria-current=page]').dataset.view, 'loop');
w.WorkspaceNavigation.render(
  desktop,
  items.filter(([key]) => key !== 'admin'),
  'profile',
  icons,
  true,
);
assert.equal(desktop.querySelector('[data-view=admin]'), null);
assert.equal(desktop.querySelector('[data-view=profile]').textContent, 'My account');
console.log(
  'Navigation passed: identical routes, mobile order, grouped desktop layout, account permissions and zero button replacements across 100 updates.',
);
dom.window.close();
