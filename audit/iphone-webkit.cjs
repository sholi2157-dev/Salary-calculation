// iPhone audit in WebKit (Playwright). Synthetic data only, disposable contexts, built site served locally.
// Writes audit-out/report.json and screenshots. Never touches production or real data.
const http = require('node:http'), fs = require('node:fs'), path = require('node:path');
const { webkit, devices } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const ROOT = path.resolve('public'), OUT = path.resolve('audit-out'); fs.mkdirSync(OUT, { recursive: true });
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.ttf': 'font/ttf', '.png': 'image/png', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json' };
const server = http.createServer((q, r) => {
  let p = decodeURIComponent(new URL(q.url, 'http://x').pathname); if (p === '/') p = '/index.html';
  if (p === '/api/config') { r.writeHead(200, { 'content-type': 'application/json' }); return r.end('{"accountSyncEnabled":true,"cloudSyncEnabled":true}'); }
  const f = path.join(ROOT, p); if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { 'content-type': types[path.extname(f)] || 'application/octet-stream', 'cache-control': 'no-store' }); fs.createReadStream(f).pipe(r);
});
const tid = t => `[data-testid="${t}"]`;
const day = d => { const t = new Date(); t.setDate(t.getDate() - d); t.setHours(12, 0, 0, 0); return t.getTime(); };
const row = (id, category, date, hours, rate, currency, notes, extra = {}) => ({ id, category, date, createdAt: date, isTimeRange: false, startTime: null, endTime: null, hours, hourlyRate: rate,
  totalEarnings: Math.round(hours * rate * 100) / 100, isPaid: false, notes, currency, isGroupShift: false, employerRate: null, workerRate: null, groupWorkersJson: '', ...extra });
const entries = [];
for (let i = 0; i < 24; i++) entries.push(row('s' + i, i % 3 ? 'מסעדה לדוגמה' : 'עבודה עם שם ארוך מאוד לבדיקת חיתוך טקסט', day(i * 2 + 1), 4 + (i % 5), 42.5, '₪', i % 4 ? '' : 'הערה סינתטית ארוכה כדי לראות איך היא נשברת בשורות במסך צר של אייפון',
  i % 6 === 0 ? { isTimeRange: true, startTime: '22:00', endTime: '06:30', hours: 8.5, totalEarnings: 361.25 } : {}));
entries.push(row('usd', 'דולר בדיקה', day(3), 2, 25.5, '$', 'דולר סינתטי', { isPaid: true }));
const seed = { entries, categories: [{ name: 'מסעדה לדוגמה', defaultRate: 42.5 }, { name: 'עבודה עם שם ארוך מאוד לבדיקת חיתוך טקסט', defaultRate: 42.5 }, { name: 'דולר בדיקה', defaultRate: 25.5 }], workers: [],
  webPreferences: { mainCurrency: '₪', defaultCategory: 'מסעדה לדוגמה', categoryCurrencies: { 'דולר בדיקה': '$' } } };
const DEV = [
  ['se', devices['iPhone SE'] || { viewport: { width: 375, height: 667 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }],
  ['iphone15', devices['iPhone 15'] || devices['iPhone 14'] || { viewport: { width: 393, height: 659 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true }],
  ['promax', devices['iPhone 15 Pro Max'] || devices['iPhone 14 Pro Max'] || { viewport: { width: 430, height: 739 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true }],
  ['landscape', devices['iPhone 15 landscape'] || devices['iPhone 14 landscape'] || { viewport: { width: 734, height: 343 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true }],
];
// Measurements run inside the page.
const measure = () => {
  const vw = innerWidth, out = { vw, vh: innerHeight, docW: document.documentElement.scrollWidth, docH: document.documentElement.scrollHeight, zoom: getComputedStyle(document.documentElement).zoom };
  const vis = el => { const r = el.getBoundingClientRect(), s = getComputedStyle(el); return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none' && r.bottom > 0 && r.top < innerHeight; };
  const name = el => (el.dataset.testid ? '#' + el.dataset.testid : el.tagName.toLowerCase() + (el.className && typeof el.className === 'string' ? '.' + el.className.trim().split(/\s+/).slice(0, 2).join('.') : '')) + (el.textContent ? ' «' + el.textContent.trim().slice(0, 24) + '»' : '');
  out.wide = [...document.querySelectorAll('body *')].filter(e => vis(e)).filter(e => { const r = e.getBoundingClientRect(); return r.right > vw + 1 || r.left < -1; }).slice(0, 12).map(e => name(e) + ' [' + Math.round(e.getBoundingClientRect().left) + '..' + Math.round(e.getBoundingClientRect().right) + ']');
  out.smallInputs = [...document.querySelectorAll('input,select,textarea')].filter(vis).filter(e => parseFloat(getComputedStyle(e).fontSize) < 16).map(e => name(e) + ' ' + getComputedStyle(e).fontSize + ' type=' + e.type);
  out.smallTargets = [...document.querySelectorAll('button,a,[role=button],input[type=checkbox],input[type=radio],summary')].filter(vis).filter(e => { const r = e.getBoundingClientRect(); return r.width < 40 || r.height < 40; }).slice(0, 15).map(e => { const r = e.getBoundingClientRect(); return name(e) + ' ' + Math.round(r.width) + 'x' + Math.round(r.height); });
  out.clipped = [...document.querySelectorAll('body *')].filter(vis).filter(e => e.children.length === 0 && e.textContent.trim() && (e.scrollWidth > e.clientWidth + 2) && /hidden|clip/.test(getComputedStyle(e).overflowX + getComputedStyle(e).textOverflow)).slice(0, 12).map(name);
  out.smallText = [...document.querySelectorAll('body *')].filter(vis).filter(e => e.children.length === 0 && e.textContent.trim() && parseFloat(getComputedStyle(e).fontSize) < 12).slice(0, 10).map(e => name(e) + ' ' + getComputedStyle(e).fontSize);
  out.fixed = [...document.querySelectorAll('body *')].filter(vis).filter(e => /fixed|sticky/.test(getComputedStyle(e).position)).slice(0, 10).map(e => { const r = e.getBoundingClientRect(); return name(e) + ' ' + getComputedStyle(e).position + ' top=' + Math.round(r.top) + ' bottom=' + Math.round(innerHeight - r.bottom); });
  out.nativeDate = [...document.querySelectorAll('input[type=date],input[type=time],input[type=datetime-local],input[type=month]')].filter(vis).map(e => name(e) + ' ' + Math.round(e.getBoundingClientRect().width) + 'x' + Math.round(e.getBoundingClientRect().height));
  out.dir = document.documentElement.dir || getComputedStyle(document.body).direction;
  return out;
};
(async () => {
  await new Promise(r => server.listen(0, '127.0.0.1', r)); const base = 'http://127.0.0.1:' + server.address().port;
  const browser = await webkit.launch(); const report = { browser: browser.version(), runs: [] };
  for (const [key, dev] of DEV) {
    const context = await browser.newContext({ ...dev, locale: 'he-IL', timezoneId: 'America/New_York', serviceWorkers: 'block' });
    await context.route('**/*', route => new URL(route.request().url()).hostname === '127.0.0.1' ? route.continue() : route.abort());
    await context.addInitScript(d => { if (sessionStorage.getItem('seeded')) return; sessionStorage.setItem('seeded', '1');
      localStorage.setItem('work_complete_backup', JSON.stringify(d)); localStorage.setItem('kis_web_v1', JSON.stringify({ launched: 2, tourDone: true }));
      localStorage.setItem('kis_ai_invited_v1', '1'); localStorage.setItem('kis_signin_skip_v1', '1'); }, seed);
    const page = await context.newPage(), run = { device: key, viewport: dev.viewport, errors: [], console: [], screens: {} }; report.runs.push(run);
    page.on('pageerror', e => run.errors.push(e.message)); page.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') run.console.push(m.type() + ': ' + m.text().slice(0, 200)); });
    page.on('dialog', d => { run.errors.push('native dialog: ' + d.message()); d.dismiss(); });
    const shot = async (label, fn) => {
      const s = run.screens[label] = {};
      try { await fn(); await page.waitForTimeout(400); s.m = await page.evaluate(measure);
        await page.screenshot({ path: path.join(OUT, `${key}-${label}.png`) }); }
      catch (e) { s.fail = String(e.message).split('\n')[0].slice(0, 200); try { await page.screenshot({ path: path.join(OUT, `${key}-${label}-FAIL.png`) }); } catch {} }
    };
    const closeAll = async () => { for (let i = 0; i < 4; i++) { if (!await page.locator('.sheet[aria-modal=true], .editor-in').count()) break; await page.keyboard.press('Escape'); await page.waitForTimeout(200);
      if (await page.isVisible(tid('confirm-ok')).catch(() => false)) await page.click(tid('confirm-ok')); } };
    await shot('home', async () => { await page.goto(base); await page.waitForSelector(tid('home-hero'), { timeout: 15000 }); });
    if (key === 'landscape') { await shot('editor', async () => { await page.click(tid('add-shift')); await page.waitForSelector(tid('save-shift')); }); await context.close(); continue; }
    await shot('home-scrolled', async () => { await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight)); });
    await shot('history', async () => { await page.evaluate(() => scrollTo(0, 0)); await page.click(tid('tab-history')); await page.waitForSelector(tid('history-list')); });
    await shot('history-scrolled', async () => { await page.evaluate(() => scrollTo(0, 1200)); });
    await shot('shift-detail', async () => { await page.evaluate(() => scrollTo(0, 0)); await page.click(tid('shift-s1')); await page.waitForSelector(tid('detail-edit')); });
    await closeAll();
    await shot('filters', async () => { await page.click(tid('history-filters')); await page.waitForTimeout(300); });
    await closeAll();
    await shot('settings', async () => { await page.click(tid('tab-settings')); await page.waitForTimeout(500); });
    await shot('settings-scrolled', async () => { await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight)); });
    await shot('places', async () => { await page.evaluate(() => scrollTo(0, 0)); if (await page.isVisible(tid('settings-open-עבודה'))) await page.click(tid('settings-open-עבודה')); await page.click(tid('places-button')); await page.waitForSelector(tid('places-panel')); });
    await closeAll();
    await shot('editor', async () => { await page.click(tid('add-shift')); await page.waitForSelector(tid('save-shift')); });
    await shot('editor-scrolled', async () => { await page.evaluate(() => { const e = document.querySelector('.editor-in') || document.scrollingElement; e.scrollTop = 9999; scrollTo(0, 9999); }); });
    // Simulated keyboard: focus the first text field and shrink the viewport like the iOS keyboard does.
    await shot('editor-keyboard', async () => { const f = page.locator('.editor-in input:visible, .editor-in textarea:visible').first(); if (await f.count()) await f.focus();
      await page.setViewportSize({ width: dev.viewport.width, height: Math.round(dev.viewport.height * 0.55) }); });
    await page.setViewportSize(dev.viewport);
    await closeAll();
    await shot('story', async () => { await page.click(tid('tab-home')).catch(() => {}); await page.click(tid('recaps-button')).catch(async () => { await page.click(tid('tab-settings')); await page.click(tid('recaps-button')); }); await page.waitForTimeout(600); });
    await closeAll();
    await context.close();
  }
  await browser.close(); server.close();
  fs.writeFileSync(path.join(OUT, 'report.json'), JSON.stringify(report, null, 1));
  console.log(JSON.stringify(report, null, 1).slice(0, 60000));
})().catch(e => { console.error(e); process.exit(1); });
