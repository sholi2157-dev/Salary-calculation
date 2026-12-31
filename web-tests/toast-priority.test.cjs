// A warning (a save that failed) stays on screen; a lesser message waits for it. No dates, no storage.
const { test } = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), vm = require('node:vm');

function setup() {
  let timer = null, button = null;
  const host = { innerHTML: '', hidden: true, setAttribute() {},
    querySelector: () => (button = {}) };
  const context = vm.createContext({
    document: { addEventListener() {}, getElementById: () => host },
    setTimeout(fn, delay) { timer = { fn, delay }; return timer; },
    clearTimeout(t) { if (t === timer) timer = null; },
  });
  vm.runInContext(fs.readFileSync(require.resolve('../web/kis/ui.js'), 'utf8'), context);
  return { host, toast: context.KisUi.toast,
    get delay() { return timer?.delay; },
    elapse() { const t = timer; timer = null; t.fn(); },
    press() { button.onclick(); } };
}
const WARNING = 'השמירה נכשלה';

test('a lesser message does not replace a warning, and shows after it', () => {
  const h = setup(); let opened = 0;
  h.toast(WARNING, 'הורדת גיבוי', () => {}, 'error');
  h.toast('דצמבר שלך בכיס מוכן', 'לצפייה', () => opened++);
  assert.match(h.host.innerHTML, /data-kind="error"/);
  assert.equal(h.delay, 8000, 'the warning keeps its own time');
  h.elapse();
  assert.match(h.host.innerHTML, /דצמבר שלך בכיס מוכן/);
  assert.equal(h.host.hidden, false);
  assert.equal(h.delay, 6000);
  h.press();
  assert.equal(opened, 1);
});

test('pressing the warning button runs it, then shows the waiting message with its undo', () => {
  const h = setup(), calls = [];
  h.toast(WARNING, 'הורדת גיבוי', () => calls.push('backup'), 'error');
  h.toast('המשמרת נמחקה', 'ביטול', () => calls.push('undo'));
  h.press();
  assert.match(h.host.innerHTML, /המשמרת נמחקה/);
  h.press();
  assert.deepEqual(calls, ['backup', 'undo']);
  assert.equal(h.host.hidden, true);
});

test('a newer warning replaces the older one, and ordinary messages still replace each other', () => {
  const h = setup();
  h.toast('ראשונה', null, null, 'error');
  h.toast('שנייה', null, null, 'error');
  assert.match(h.host.innerHTML, /שנייה/);
  h.elapse();
  assert.equal(h.host.hidden, true);
  h.toast('הודעה');
  h.toast('הודעה חדשה');
  assert.match(h.host.innerHTML, /הודעה חדשה/);
});
