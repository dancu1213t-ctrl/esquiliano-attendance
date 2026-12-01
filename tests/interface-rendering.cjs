const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const source = fs.readFileSync(__dirname + '/../app.js', 'utf8');
const code = source.slice(
  source.indexOf('function setInterfaceText('),
  source.indexOf('function deviceLabel('),
);
const elements = new Map();
let writes = 0,
  renders = 0,
  time = Date.parse('2026-11-30T18:00:10Z');
class ClockDate extends Date {
  constructor(value) {
    super(value === undefined ? time : value);
  }
  static now() {
    return time;
  }
}
const element = (id) => {
  if (!elements.has(id)) {
    let text = '';
    elements.set(id, {
      get textContent() {
        return text;
      },
      set textContent(value) {
        text = value;
        writes++;
      },
      classList: { toggle() {} },
      value: 0,
      max: 540,
      parentElement: { style: { setProperty() {} }, classList: { toggle() {} } },
    });
  }
  return elements.get(id);
};
const context = {
  Date: ClockDate,
  Intl,
  document: { hidden: false },
  settings: { timezone: 'America/Belize' },
  activeView: 'clock',
  $: element,
  fmtTime: (d) => String(Math.floor(d.getTime() / 60000)),
  localMinutes: () => 720,
  renderClock: () => renders++,
};
vm.createContext(context);
vm.runInContext(code, context);
context.tick();
assert.equal(renders, 1);
writes = 0;
time += 1000;
context.tick();
assert.equal(writes, 1, 'only the live seconds value changes within a minute');
assert.equal(renders, 2, 'visible clock state still checks each second');
context.activeView = 'loop';
writes = 0;
time += 1000;
context.tick();
assert.equal(writes, 0);
assert.equal(renders, 2, 'hidden Clock panel does not repaint on another page');
context.document.hidden = true;
time += 60000;
context.tick();
assert.equal(writes, 0);
context.document.hidden = false;
context.activeView = 'clock';
context.tick(true);
assert.equal(renders, 3);
assert(writes > 0);
assert.equal(element('clockTime').textContent, String(Math.floor(time / 60000)));
console.log(
  'Rendering passed: one countdown write per visible second, no off-page clock rendering, no background writes and immediate foreground catch-up.',
);
