// The currency follows one rule everywhere: a workplace's own currency, else the default; a saved amount never changes.
const { test } = require('node:test'), assert = require('node:assert/strict');
globalThis.WorkRuntime = require('../web/runtime.js');
const C = globalThis.WorkCategories = require('../web/categories.js'), T = globalThis.WorkTransfer = require('../web/transfer.js'), Plan = require('../web/v2/plan.js');
const { createStore } = require('../web/kis/store.js');
const places = [{ name: 'קיים', defaultRate: 50 }, { name: 'עוקב', defaultRate: 40 }, { name: 'דולרי', defaultRate: 20 }];
const prefs = C.preferences({ mainCurrency: '₪', defaultCategory: 'קיים', categoryCurrencies: { קיים: '₪', דולרי: '$' } });
const all = p => places.map(x => C.currency(x.name, p));
const storage = () => { const m = new Map(); return { getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k) }; };

test('a new default asks only about the places that would stay different', () => {
  assert.deepEqual(C.others(places, prefs, '$'), ['קיים', 'עוקב']);
  assert.deepEqual(C.others(places, C.setMain(places, prefs, '$', true), '$'), []);
});
test('"all places": every place and every new one takes the new default', () => {
  const p = C.setMain(places, prefs, '$', true);
  assert.equal(p.mainCurrency, '$'); assert.deepEqual(all(p), ['$', '$', '$']); assert.equal(C.currency('חדש', p), '$'); assert.equal(p.defaultCategory, 'קיים');
});
test('"new places only": no existing place moves, also one that only followed the default', () => {
  const p = C.setMain(places, prefs, '$', false);
  assert.equal(p.mainCurrency, '$'); assert.deepEqual(all(p), ['₪', '₪', '$']); assert.equal(C.currency('חדש', p), '$');
});
test('names like __proto__ are plain names', () => {
  const p = C.setMain([{ name: '__proto__' }], prefs, '$', true);
  assert.equal(C.currency('__proto__', p), '$'); assert.equal(C.currency('אחר', p), '$'); assert.equal({}.mainCurrency, undefined);
});
test('a running shift changes its currency only: same start, place and rate; never another shift', () => {
  const s = createStore(storage(), { now: () => 1000 }); s.load();
  s.startTimer('קיים', 50, '₪'); const t = s.timer();
  assert.equal(s.setTimerCurrency('other', '$'), false); assert.equal(s.setTimerCurrency(t.id, '€'), false); assert.deepEqual(s.timer(), t);
  assert.equal(s.setTimerCurrency(t.id, '$'), true); assert.deepEqual(s.timer(), { ...t, currency: '$' });
  assert.equal(WorkRuntime.stopEntry(s.timer(), 1000 + 7200000).currency, '$');
  s.cancelTimer(); assert.equal(s.setTimerCurrency(t.id, '₪'), false); assert.equal(s.timer(), null);
});
test('a table row that names no currency takes the place\'s; one that names it keeps it', () => {
  const head = 'category,date,hours,rate,currency\n', of = n => C.currency(n, prefs);
  const rows = T.decode(head + 'דולרי,2026-09-07,2,50,\nקיים,2026-09-07,2,50,\nדולרי,2026-09-07,2,50,₪\nקיים,2026-09-07,2,$50,', of).entries;
  assert.deepEqual(rows.map(e => e.currency), ['$', '₪', '₪', '$']); assert.deepEqual(rows.map(e => e.totalEarnings), [100, 100, 100, 100]);
  assert.equal(T.decode(head + 'דולרי,2026-09-07,2,50,').entries[0].currency, '₪', 'without a rule: as before');
});
test('a place that comes with imported shifts takes their latest currency, existing places and chosen currencies stay', () => {
  const d = { categories: [...places, { name: 'חדש' }, { name: 'קבוע' }, { name: 'ריק' }], webPreferences: C.preferences(prefs) };
  T.pinCurrencies(d, new Set(places.map(p => p.name)), [{ category: 'חדש', date: 1, currency: '₪' }, { category: 'חדש', date: 2, currency: '$' }, { category: 'עוקב', date: 3, currency: '$' }], [{ category: 'קבוע', currency: '$' }]);
  assert.deepEqual(['חדש', 'קבוע', 'ריק', 'עוקב', 'קיים'].map(n => C.currency(n, d.webPreferences)), ['$', '$', '₪', '₪', '₪']);
});
test('another currency for a recurring shift starts today: earlier days, recorded days and one-day hours stay right', () => {
  const s = { id: 's', category: 'קיים', daysMask: 127, startTime: '09:00', endTime: '17:00', hourlyRate: 50, currency: '₪', fromDate: '2026-12-01', untilDate: '2026-12-31', createdAt: 1 };
  const x = (date, o) => Plan.exception({ seriesId: 's', date, ...o });
  const ex = [x('2026-12-05', { cancelled: true }), x('2026-12-20', { cancelled: true }), x('2026-12-21', { startTime: '10:00', endTime: '12:00' }), x('2026-12-22', { rateOverridden: true, hourlyRate: 70 })];
  const before = JSON.stringify([s, ex]), done = ['2026-12-14', '2026-12-15', '2026-12-23'].map(d => Plan.key('s', d));
  const r = Plan.applyCurrencyFromToday(s, ex, 20, '$', '2026-12-15', 'n', 9, new Set(done));
  assert.equal(JSON.stringify([s, ex]), before, 'nothing given is changed');
  assert.equal(r.old.untilDate, '2026-12-14'); assert.equal(r.old.currency, '₪');
  const exs = [...ex.filter(e => !r.dropped.some(d => d.date === e.date)), ...r.moved];
  const occ = Plan.occurrences([r.old, r.new], exs, new Set(done), '2026-12-01', '2026-12-31', 0), on = d => occ.filter(o => o.date === d);
  assert.equal(new Set(occ.map(o => o.date)).size, occ.length, 'no day twice');
  for (const d of ['2026-12-05', '2026-12-14', '2026-12-15', '2026-12-20', '2026-12-23']) assert.equal(on(d).length, 0, d + ' stays recorded or skipped');
  assert.ok(occ.filter(o => o.date < '2026-12-15').every(o => o.currency === '₪' && o.rate === 50));
  assert.ok(occ.filter(o => o.date > '2026-12-15').every(o => o.currency === '$' && o.rate === 20));
  assert.equal(on('2026-12-21')[0].start, '10:00'); assert.equal(occ.length, 31 - 5);
});
test('no screen keeps a fixed currency or a currency choice that cannot be pressed', () => {
  const fs = require('node:fs'), src = ['app', 'home', 'history', 'plans', 'settings', 'editor'].map(f => fs.readFileSync(`${__dirname}/../web/kis/${f}.js`, 'utf8')).join('\n');
  assert.doesNotMatch(src, /'₪', '\$'\]\.map\(/, 'the choice is drawn by KisUi.currencySeg only');
  assert.doesNotMatch(src, /moneyHtml\(0, '₪'\)/);
});
