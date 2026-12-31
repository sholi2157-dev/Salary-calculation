// One currency rule on every screen: the workplace's own, else the default, and it can be chosen wherever a shift starts.
// Saved amounts and currencies never change by themselves. Synthetic data; iPhone and Android. BROWSER=webkit: Safari's engine.
const assert = require('node:assert/strict'), http = require('node:http'), fs = require('node:fs'), path = require('node:path');
const pw = require(process.env.PLAYWRIGHT_MODULE || 'playwright'), engine = process.env.BROWSER || 'chromium';
const ROOT = path.resolve('public'), OUT = process.env.SCREENSHOT_DIR;
const server = http.createServer((q, r) => {
  const p = new URL(q.url, 'http://x').pathname;
  if (p === '/api/config') { r.setHeader('content-type', 'application/json'); return r.end('{}'); }
  const f = path.join(ROOT, p === '/' ? 'index.html' : p);
  if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
  r.setHeader('content-type', ({ '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css' })[path.extname(f)] || 'application/octet-stream');
  fs.createReadStream(f).pipe(r);
});
const tid = t => `[data-testid="${t}"]`;
async function phone(browser, device) {
  const ctx = await browser.newContext({ ...pw.devices[device], locale: 'he-IL', serviceWorkers: 'block' });
  await ctx.route('**/*', r => new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort());
  await ctx.addInitScript(() => {
    if (localStorage.work_complete_backup) return;
    const row = (id, o) => ({ id, category: 'מסעדה', date: Date.now() - 3 * 864e5, createdAt: 1, isTimeRange: false, hours: 2, hourlyRate: 50, totalEarnings: 99.99, currency: '₪', isPaid: false, notes: '', isGroupShift: false, groupWorkersJson: '', startTime: null, endTime: null, ...o });
    localStorage.work_complete_backup = JSON.stringify({ entries: [row('saved'), row('norate', { hourlyRate: 0, totalEarnings: 0, payKnown: false }), row('norate2', { hourlyRate: 0, totalEarnings: 0, payKnown: false, currency: '$' })],
      categories: [{ name: 'מסעדה', defaultRate: 50 }, { name: 'אירועים', defaultRate: 70 }], workers: [], webPreferences: { mainCurrency: '₪', defaultCategory: 'מסעדה', categoryCurrencies: { מסעדה: '₪' } } });
    localStorage.kis_web_v1 = JSON.stringify({ launched: 2, tourDone: true, whatsNewSeen: '9.9.9' }); localStorage.kis_signin_skip_v1 = '1'; localStorage.kis_ai_invited_v1 = '1';
  });
  const page = await ctx.newPage(), errors = []; page.setDefaultTimeout(8000);
  // At a person's pace: a window lands before the next press (two presses on one spot within 300ms count as one).
  const click = page.click.bind(page); page.click = async (...a) => { await page.waitForTimeout(320); await page.waitForFunction(() => !document.getAnimations().some(x => x.playState === 'running' && x.effect.getComputedTiming().endTime !== Infinity)); return click(...a); }; page.on('pageerror', e => errors.push(e.message));
  await page.goto(`http://127.0.0.1:${server.address().port}`); await page.waitForSelector(tid('home-hero'));
  const at = `${engine} ${device}: `, wait = ms => page.waitForTimeout(ms), saved = () => page.evaluate(() => JSON.parse(localStorage.work_complete_backup));
  const pick = async t => { await page.waitForSelector(tid(t)); await wait(550); await page.click(tid(t)); await closed('main-currency-sheet'); }; // a person presses once the menu has landed
  const chosen = root => page.locator(`${root} [aria-pressed="true"]`).textContent();
  const timer = () => page.evaluate(() => Kis.store.timer());
  const shot = async n => { if (OUT) { fs.mkdirSync(OUT, { recursive: true }); await wait(600); await page.screenshot({ path: path.join(OUT, `currency-${engine}-${device.replace(/\W/g, '')}-${n}.png`) }); } };
  // On Android the settings are cards that open; on the iPhone every row is in view.
  const reveal = async (sel, group) => { if (!await page.locator(sel).first().isVisible()) { await page.getByText(group, { exact: true }).first().click(); await wait(250); } };
  const tab = async t => { await page.click(tid('tab-' + t)); await wait(150); if (t === 'settings') await reveal(tid('main-currency'), 'עבודה'); };
  const closed = s => page.waitForSelector(tid(s), { state: 'detached' });
  const first = (await saved()).entries;
  const editorCurrency = async () => { await tab('home'); await page.click(tid('add-shift')); await page.waitForSelector(tid('editor-currency')); await wait(100);
    const out = {}; for (const c of await page.locator('.editor [data-cat]').all()) { await c.click(); await wait(60); out[await page.locator('.editor [data-cat][aria-pressed="true"]').getAttribute('data-cat')] = await page.getAttribute(tid('editor-currency'), 'data-currency'); }
    await page.keyboard.press('Escape'); await wait(150); const ok = page.locator(tid('confirm-ok')); if (await ok.count()) await ok.click(); await page.waitForSelector('.editor', { state: 'detached' }); return out; };

  // Starting a shift now: the place's currency is offered, the other one can be chosen, and what was typed stays.
  await page.click(tid('live-start')); await page.waitForSelector(tid('live-start-currency'));
  assert.equal(await chosen(tid('live-start-currency')), '₪');
  await page.fill('[data-f=r]', '33'); await page.click(`${tid('live-start-currency')} [data-m="$"]`);
  assert.equal(await chosen(tid('live-start-currency')), '$'); assert.equal(await page.inputValue('[data-f=r]'), '33', at + 'the typed rate stays'); await shot('start');
  await page.click(`${tid('live-start-sheet')} [data-c="אירועים"]`); assert.equal(await chosen(tid('live-start-currency')), '₪', at + 'another place brings its own');
  await page.click(`${tid('live-start-currency')} [data-m="$"]`); await page.click(tid('live-go')); await page.waitForSelector(tid('live-card'));
  const t = await timer(); assert.deepEqual([t.category, t.rate, t.currency], ['אירועים', 70, '$']); assert.match(await page.textContent(tid('live-money')), /\$/);
  // While it runs: the currency changes, the clock does not start again; also after a reload.
  await page.click(`${tid('live-currency')} [data-live-cur="₪"]`); await wait(80); assert.deepEqual(await timer(), { ...t, currency: '₪' }); assert.match(await page.textContent(tid('live-money')), /₪/);
  await page.reload(); await page.waitForSelector(tid('live-card')); assert.equal(await chosen(tid('live-currency')), '₪');
  await page.click(`${tid('live-currency')} [data-live-cur="$"]`); await wait(80); await shot('live');
  await page.evaluate(() => { const k = Object.keys(localStorage).find(k => k.startsWith('work_active_shift_v1')), x = JSON.parse(localStorage[k]); x.startedAt -= 7200000; localStorage[k] = JSON.stringify(x); });
  await page.reload(); await page.click(tid('live-stop')); await wait(200);
  const live = (await saved()).entries.find(e => e.category === 'אירועים'); assert.equal(live.currency, '$'); assert.equal(live.hourlyRate, 70); assert.ok(Math.abs(live.totalEarnings - 140) < 1, at + live.totalEarnings);
  assert.equal(await page.evaluate(() => WorkCategories.currency('אירועים', Kis.store.data.webPreferences)), '₪', 'one shift does not change its place');

  // The default currency. Closing the question changes nothing.
  await tab('settings'); await page.click('[data-cur="$"]'); await page.waitForSelector(tid('main-currency-sheet')); await shot('default');
  await page.keyboard.press('Escape'); await closed('main-currency-sheet'); assert.equal((await saved()).webPreferences.mainCurrency, '₪'); assert.equal(await chosen(tid('main-currency')), '₪');
  // Only new places: the existing ones keep ₪, a new place gets $.
  await page.click('[data-cur="$"]'); await pick('currency-new'); await wait(100); assert.equal(await chosen(tid('main-currency')), '$');
  assert.deepEqual(await editorCurrency(), { 'מסעדה': '₪', 'אירועים': '₪' });
  await tab('settings'); await page.click(tid('places-button')); await page.click(tid('place-add')); await page.waitForSelector(tid('place-currency')); assert.equal(await chosen(tid('place-currency')), '$');
  await page.fill(tid('place-name'), 'חדש'); await page.fill(tid('place-rate'), '30'); await page.click(tid('place-save')); await wait(150); assert.match(await page.textContent(tid('place-row-חדש')), /\$30/); assert.match(await page.textContent(tid('place-row-מסעדה')), /₪50/);
  await page.keyboard.press('Escape'); await closed('places-sheet');
  // Every place: all of them, in every screen that starts a shift.
  await page.click('[data-cur="₪"]'); await pick('currency-all'); await wait(100); assert.deepEqual(await editorCurrency(), { 'מסעדה': '₪', 'אירועים': '₪', 'חדש': '₪' });
  await tab('settings'); await page.click('[data-cur="$"]'); await pick('currency-all'); await wait(100); assert.deepEqual(await editorCurrency(), { 'מסעדה': '$', 'אירועים': '$', 'חדש': '$' });
  await page.click(tid('live-start')); assert.equal(await chosen(tid('live-start-currency')), '$'); await page.keyboard.press('Escape'); await closed('live-start-sheet');
  // All of that left the saved shifts exactly as they were.
  assert.deepEqual((await saved()).entries.filter(e => e.id !== live.id), first, at + 'saved shifts');

  // A missing rate: the currency is chosen with it, in one or in several; undo brings everything back.
  const rate = async (ids, pick, value) => { await page.evaluate(ids => { KisHistory.state.selection = new Set(ids); KisHistory.bulkRate(Kis, () => Kis.refresh()); }, ids); await page.waitForSelector(tid('rate-sheet'));
    const now = await page.locator(`${tid('bulk-rate-currency')} [aria-pressed="true"]`).allTextContents(); await page.fill(tid('bulk-rate-input'), value); if (pick) await page.click(`${tid('bulk-rate-currency')} [data-bc="${pick}"]`);
    const text = await page.textContent('[data-f=p]'); await shot('rate'); await page.click(tid('bulk-rate-apply')); await closed('rate-sheet'); return [now, text]; };
  const pay = async () => (await saved()).entries.filter(e => e.id.startsWith('norate')).map(e => [e.totalEarnings, e.currency]);
  let [now, text] = await rate(['norate', 'norate2'], null, '10'); assert.deepEqual(now, []); assert.match(text, /₪20.*\$20|\$20.*₪20/); assert.deepEqual(await pay(), [[20, '₪'], [20, '$']]);
  await page.click('#toast button'); await wait(100); assert.deepEqual((await saved()).entries.filter(e => e.id !== live.id), first, at + 'undo');
  [now, text] = await rate(['norate'], '$', '10'); assert.deepEqual(now, ['₪']); assert.match(text, /\$20/); assert.deepEqual(await pay(), [[20, '$'], [0, '$']]);
  await page.click('#toast button'); await wait(100);

  // A recurring shift: its currency changes from today on.
  await page.evaluate(() => Kis.store.updatePlans(p => p.series.push({ id: 's', category: 'מסעדה', daysMask: 127, startTime: '09:00', endTime: '17:00', hourlyRate: 50, currency: '₪', fromDate: KisPlan.dateOf(Date.now() - 2 * 864e5), untilDate: KisPlan.dateOf(Date.now() + 9 * 864e5), createdAt: 1 })));
  await tab('settings'); await page.click(tid('series-button')); await page.click('[data-rate="s"]'); assert.equal(await chosen(tid('series-currency')), '₪'); await page.click(`${tid('series-currency')} [data-sc="$"]`); await page.fill(tid('series-rate'), '20'); await shot('series');
  await page.click(`${tid('series-rate-sheet')} [data-a=ok]`); await closed('series-rate-sheet');
  const days = await page.evaluate(() => { const today = KisPlan.dateOf(Date.now()); return KisPlans.occurrences(Kis.store).map(o => [o.date < today, o.currency, o.rate]); });
  assert.equal(days.length, 12); assert.ok(days.every(([past, c, r]) => past ? c === '₪' && r === 50 : c === '$' && r === 20), JSON.stringify(days));
  await page.keyboard.press('Escape'); await closed('series-sheet');
  // A pasted table without a currency takes the place's.
  await reveal(tid('import-button'), 'חשבון'); await page.click(tid('import-button')); await page.fill(tid('import-text'), 'category,date,hours,rate\nמסעדה,2026-01-05,2,50'); await page.click(tid('import-check')); assert.match(await page.textContent(tid('import-summary')), /\$100/); await page.keyboard.press('Escape');
  assert.deepEqual(errors, [], at + 'page errors'); await ctx.close();
}
// An empty site shows its zero in the default currency.
async function empty(browser) {
  const ctx = await browser.newContext({ ...pw.devices['iPhone 15'], serviceWorkers: 'block' });
  await ctx.addInitScript(() => { localStorage.work_complete_backup = JSON.stringify({ entries: [], categories: [{ name: 'א', defaultRate: 1 }], workers: [], webPreferences: { mainCurrency: '$', defaultCategory: 'א', categoryCurrencies: {} } }); localStorage.kis_web_v1 = JSON.stringify({ launched: 2, tourDone: true }); localStorage.kis_signin_skip_v1 = '1'; });
  const page = await ctx.newPage(); await page.goto(`http://127.0.0.1:${server.address().port}`); await page.waitForSelector(tid('home-hero'));
  const text = await page.textContent(tid('home-hero')); assert.match(text, /\$/); assert.doesNotMatch(text, /₪/); await ctx.close();
}
(async () => {
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const browser = await pw[engine].launch(engine === 'chromium' ? { executablePath: process.env.CHROMIUM_PATH || undefined, args: ['--no-sandbox'] } : {});
  try { await Promise.all([phone(browser, 'iPhone 15'), phone(browser, 'Galaxy S9+'), empty(browser)]); console.log(`PASS (${engine}): one currency rule in the start, live, editor, places, default, missing-rate, recurring and import screens; saved shifts unchanged.`); }
  finally { await browser.close(); server.close(); }
})().catch(e => { console.error(e); process.exit(1); });
