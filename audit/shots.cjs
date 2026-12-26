// Liquid glass review: iPhone 15 (WebKit), light and dark, the bar over the top of Home and over History's list.
// Also: a slide along the bar opens the tab it ends on, and the computer side bar stays solid. Synthetic data only.
const http = require('node:http'), fs = require('node:fs'), path = require('node:path');
const { webkit, chromium, devices } = require(process.env.PLAYWRIGHT_MODULE);
const ROOT = path.resolve('public'), OUT = path.resolve('shots'); fs.mkdirSync(OUT, { recursive: true });
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.ttf': 'font/ttf', '.png': 'image/png', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json' };
const server = http.createServer((q, r) => { let p = decodeURIComponent(new URL(q.url, 'http://x').pathname); if (p === '/') p = '/index.html';
  if (p === '/api/config') { r.writeHead(200, { 'content-type': 'application/json' }); return r.end('{}'); }
  const f = path.join(ROOT, p); if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { 'content-type': types[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r); });
const rich = JSON.parse(fs.readFileSync('web-tests/fixtures/synthetic/rich-v2.json', 'utf8'));
const seed = d => { if (sessionStorage.getItem('seeded')) return; sessionStorage.setItem('seeded', '1');
  for (const [k, v] of Object.entries(d)) localStorage.setItem(k, JSON.stringify(v));
  localStorage.setItem('kis_web_v1', JSON.stringify({ launched: 2, tourDone: true, whatsNewSeen: '2.4.3', notifyMonthly: false }));
  localStorage.setItem('kis_ai_invited_v1', '1'); localStorage.setItem('kis_signin_skip_v1', '1'); };
const navInfo = page => page.evaluate(() => { const n = document.querySelector('.nav'), r = n.getBoundingClientRect();
  return { glass: n.dataset.glass || '', nav: [r.left, r.top, r.width, r.height].map(Math.round), dpr: devicePixelRatio,
    tabs: [...n.querySelectorAll('[data-page]')].map(b => { const q = b.getBoundingClientRect(); return { page: b.dataset.page, on: b.getAttribute('aria-current') === 'page', box: [q.left, q.top, q.width, q.height].map(Math.round) }; }) }; });
(async () => {
  await new Promise(r => server.listen(0, '127.0.0.1', r)); const base = 'http://127.0.0.1:' + server.address().port;
  const report = {};
  const browser = await webkit.launch();
  for (const scheme of ['light', 'dark']) {
    const ctx = await browser.newContext({ ...devices['iPhone 15'], colorScheme: scheme, locale: 'he-IL', timezoneId: 'America/New_York', serviceWorkers: 'block' });
    await ctx.route('**/*', route => new URL(route.request().url()).hostname === '127.0.0.1' ? route.continue() : route.abort());
    await ctx.addInitScript(seed, rich);
    const page = await ctx.newPage(); const errs = []; page.on('pageerror', e => errs.push(e.message)); page.on('console', m => m.type() === 'error' && errs.push('console: ' + m.text()));
    const over = () => page.evaluate(() => [...document.querySelectorAll('body *')].filter(e => { const r = e.getBoundingClientRect(); return r.width && (r.right > innerWidth + 1 || r.left < -1) && !e.closest('.lg-skin, .lg-tint, [aria-hidden=true], .days, .places, .chips, .scroll-x, .ruler'); }).slice(0, 5).map(e => e.className || e.tagName));
    await page.goto(base); await page.waitForSelector('[data-testid=home-hero]'); await page.waitForTimeout(700);
    report[`ios-${scheme}`] = await page.evaluate(() => document.documentElement.className);
    report[`topbar-rest-${scheme}`] = await page.evaluate(() => getComputedStyle(document.querySelector('.header-bar')).opacity);
    await page.screenshot({ path: path.join(OUT, `home-${scheme}.png`) });
    report[`tabs-${scheme}`] = await page.evaluate(() => [...document.querySelectorAll('.nav [data-page]')].map(b => Math.round(b.getBoundingClientRect().width)));
    await page.click('[data-testid=tab-settings]'); await page.waitForTimeout(600);
    await page.screenshot({ path: path.join(OUT, `settings-top-${scheme}.png`) });
    await page.screenshot({ path: path.join(OUT, `settings-full-${scheme}.png`), fullPage: true });
    report[`settings-groups-${scheme}`] = await page.evaluate(() => [...document.querySelectorAll('.ios-cap')].map(h => h.textContent));
    report[`settings-gone-${scheme}`] = await page.evaluate(() => ['copy-backup', 'share-backup', 'csv'].filter(a => document.querySelector(`[data-a=${a}]`)));
    await page.click('[data-testid=feedback-open]'); await page.waitForTimeout(700);
    report[`feedback-sheet-${scheme}`] = await page.locator('[data-testid=feedback-sheet] [data-testid=feedback-message]').isVisible();
    await page.keyboard.press('Escape'); await page.waitForTimeout(300);
    await page.evaluate(() => { const g = document.querySelector('.switch')?.closest('.set-group'); const h = g?.querySelector('.set-head'); if (g && !g.classList.contains('on') && h) h.click(); }); await page.waitForTimeout(500);
    const sw = page.locator('.switch:visible').first(); await sw.scrollIntoViewIfNeeded({ timeout: 5000 }); await page.evaluate(() => scrollBy(0, 120)); await page.waitForTimeout(400);
    report[`switch-${scheme}`] = await sw.evaluate(e => { const c = getComputedStyle(e); return [c.width, c.height, c.borderTopWidth, getComputedStyle(e, '::after').width]; });
    report[`btn-${scheme}`] = await page.evaluate(() => { const b = document.querySelector('.btn'); return b ? getComputedStyle(b).borderTopLeftRadius : null; });
    await page.screenshot({ path: path.join(OUT, `settings-switches-${scheme}.png`) });
    report[`over-settings-${scheme}`] = await over();
    await page.click('[data-testid=tab-history]'); await page.waitForSelector('[data-testid=history-list]'); await page.waitForTimeout(400);
    await page.evaluate(() => scrollTo(0, 500)); await page.waitForTimeout(600);
    report[`scrolled-${scheme}`] = await page.evaluate(() => [document.documentElement.className, document.querySelector('.hb-title')?.textContent]);
    await page.screenshot({ path: path.join(OUT, `history-scrolled-${scheme}.png`) });
    await page.screenshot({ path: path.join(OUT, `history-scrolled-top-${scheme}.png`), clip: { x: 0, y: 0, width: 393, height: 120 } });
    await page.evaluate(() => scrollTo(0, 0)); await page.waitForTimeout(400); await page.click('[data-testid=history-filters]'); await page.waitForSelector('.scrim .sheet'); await page.waitForTimeout(700);
    await page.waitForTimeout(900);
    report[`pop-${scheme}`] = await page.evaluate(() => { const s = document.querySelector('.scrim .sheet'); const r = s.getBoundingClientRect(), c = getComputedStyle(s); return { cls: s.className, box: [r.left, r.top, r.width, r.height].map(Math.round), op: c.opacity, tf: c.transform, anim: s.getAnimations().map(a => a.playState + ':' + a.currentTime) }; });
    await page.screenshot({ path: path.join(OUT, `sheet-${scheme}.png`) });
    report[`over-sheet-${scheme}`] = await over();
    await page.click('.scrim', { position: { x: 20, y: 20 } }); await page.waitForTimeout(300);
    report[`sheet-closed-${scheme}`] = await page.locator('.scrim').count();
    await page.evaluate(() => Kis.openDetail(Kis.store.data.entries.find(e => !e.isGroupShift && e.isTimeRange).id)); await page.waitForSelector('[data-testid=shift-detail]'); await page.waitForTimeout(700);
    await page.screenshot({ path: path.join(OUT, `detail-${scheme}.png`) });
    report[`over-detail-${scheme}`] = await over();
    // A drag down on the sheet's top closes it (synthetic touches; the real finger is checked on the phone).
    report[`drag-${scheme}`] = await page.evaluate(async () => {
      const s = document.querySelector('[data-testid=shift-detail]'), r = s.getBoundingClientRect(), x = r.left + r.width / 2;
      const t = y => new Touch({ identifier: 1, target: s, clientX: x, clientY: y });
      try {
        s.dispatchEvent(new TouchEvent('touchstart', { touches: [t(r.top + 20)], bubbles: true, cancelable: true }));
        for (let k = 1; k <= 10; k++) s.dispatchEvent(new TouchEvent('touchmove', { touches: [t(r.top + 20 + k * 40)], bubbles: true, cancelable: true }));
        s.dispatchEvent(new TouchEvent('touchend', { touches: [], changedTouches: [t(r.top + 420)], bubbles: true, cancelable: true }));
      } catch (err) { return 'no touch: ' + err.message; }
      await new Promise(z => setTimeout(z, 700)); return document.querySelector('[data-testid=shift-detail]') ? 'still open' : 'closed';
    });
    await page.keyboard.press('Escape'); await page.waitForTimeout(300);
    await page.click('[data-testid=add-shift]'); await page.waitForTimeout(900);
    await page.screenshot({ path: path.join(OUT, `editor-${scheme}.png`) });
    await page.click('[data-testid=mode-hours]').catch(() => {}); await page.waitForTimeout(300); await page.click('[data-testid=editor-close]'); await page.waitForTimeout(600);
    await page.waitForTimeout(900);
    report[`alert-${scheme}`] = await page.evaluate(() => { const s = document.querySelector('[data-testid=confirm-sheet]'); if (!s) return 'none'; const r = s.getBoundingClientRect(), c = getComputedStyle(s); return { cls: s.className, box: [r.left, r.top, r.width, r.height].map(Math.round), op: c.opacity, z: getComputedStyle(s.parentElement).zIndex, top: document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)?.className, anim: s.getAnimations().map(a => a.playState + ':' + a.currentTime) }; });
    await page.screenshot({ path: path.join(OUT, `alert-${scheme}.png`) });
    report[`over-editor-${scheme}`] = await over();
    report[`errors-${scheme}`] = errs;
    await ctx.close();
  }
  await browser.close();
  { const cb = await chromium.launch(); const ctx = await cb.newContext({ ...devices['iPhone 15'], locale: 'he-IL', serviceWorkers: 'block' });
    await ctx.route('**/*', route => new URL(route.request().url()).hostname === '127.0.0.1' ? route.continue() : route.abort());
    await ctx.addInitScript(seed, rich); const p = await ctx.newPage(); await p.goto(base); await p.waitForSelector('[data-testid=home-hero]');
    await p.evaluate(() => Kis.openDetail(Kis.store.data.entries.find(e => !e.isGroupShift).id)); await p.waitForSelector('[data-testid=shift-detail]'); await p.waitForTimeout(700);
    const drag = async (dist) => p.evaluate(async (dist) => { const s = document.querySelector('[data-testid=shift-detail]'); if (!s) return 'gone'; const r = s.getBoundingClientRect(), x = r.left + r.width / 2;
      const t = y => new Touch({ identifier: 1, target: s, clientX: x, clientY: y });
      s.dispatchEvent(new TouchEvent('touchstart', { touches: [t(r.top + 20)], changedTouches: [t(r.top + 20)], bubbles: true, cancelable: true }));
      for (let k = 1; k <= 10; k++) s.dispatchEvent(new TouchEvent('touchmove', { touches: [t(r.top + 20 + k * dist / 10)], changedTouches: [t(r.top + 20 + k * dist / 10)], bubbles: true, cancelable: true }));
      s.dispatchEvent(new TouchEvent('touchend', { touches: [], changedTouches: [t(r.top + 20 + dist)], bubbles: true, cancelable: true }));
      await new Promise(z => setTimeout(z, 800)); return document.querySelector('[data-testid=shift-detail]') ? 'open' : 'closed'; }, dist);
    report.dragShort = await drag(30); report.dragLong = await drag(420);
    await p.click('[data-testid=tab-history]'); await p.waitForSelector('[data-testid=history-list]'); await p.waitForTimeout(500);
    report.swipe = await p.evaluate(async () => {
      const row = [...document.querySelectorAll('#page .week-card > .shift[data-id]')].find(r => { const e = Kis.store.data.entries.find(x => String(x.id) === r.dataset.id); return e && !e.isGroupShift && !e.isPaid; });
      if (!row) return 'no row'; const id = row.dataset.id, r = row.getBoundingClientRect(), y = r.top + r.height / 2;
      const t = x => new Touch({ identifier: 2, target: row, clientX: x, clientY: y }), fire = (type, x) => row.dispatchEvent(new TouchEvent(type, { touches: type === 'touchend' ? [] : [t(x)], changedTouches: [t(x)], bubbles: true, cancelable: true }));
      fire('touchstart', 60); for (let k = 1; k <= 10; k++) fire('touchmove', 60 + k * 20); fire('touchend', 260);
      await new Promise(z => setTimeout(z, 500));
      const acts = document.querySelector('.swipe-acts'); if (!acts) return 'no actions';
      const shown = Math.round(row.getBoundingClientRect().left - r.left);
      acts.querySelector('[data-sw=paid]').click(); await new Promise(z => setTimeout(z, 300));
      return { shown, paid: Kis.store.data.entries.find(x => String(x.id) === id).isPaid };
    });
    await p.screenshot({ path: path.join(OUT, 'swipe-after.png') });
    await cb.close(); }
  console.log('@@REPORT ' + JSON.stringify(report));
  server.close();
})().catch(e => { console.error(e); process.exit(1); });
