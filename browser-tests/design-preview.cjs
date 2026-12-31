/*
 * Design preview (web/design): presses every button of every page and checks the motion, in Chromium or, with
 * BROWSER=webkit, in Safari's engine. Whatever opens must start on the pressed button and end inside the screen; nothing
 * else may move; closing must leave nothing behind. Synthetic data only. Several phones work side by side (WORKERS).
 */
const http = require('node:http'), fs = require('node:fs'), path = require('node:path');
const pw = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const ROOT = path.resolve('public'), OUT = process.env.SCREENSHOT_DIR;
const rich = JSON.parse(fs.readFileSync('web-tests/fixtures/synthetic/rich-v2.json', 'utf8'));
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.ttf': 'font/ttf' };
const server = http.createServer((q, r) => {
  let p = decodeURIComponent(new URL(q.url, 'http://x').pathname); if (p === '/') p = '/index.html';
  if (p === '/api/config') { r.writeHead(200, { 'content-type': 'application/json' }); return r.end('{}'); }
  const f = path.join(ROOT, p); if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { 'content-type': types[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r);
});
const problems = []; let pressed = 0, windows = 0;
const PAGES = (process.env.PAGES || 'home,history,settings,new').split(','); // a part of the check, so parts can run side by side
const BUTTONS = 'button:not([disabled]):not(.kd-tab):not([data-page])';

(async () => {
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${server.address().port}/`;
  const browser = await pw[process.env.BROWSER || 'chromium'].launch();
  if (OUT) fs.mkdirSync(OUT, { recursive: true });
  // One phone: its own storage and page.
  const phone = async () => {
  const ctx = await browser.newContext({ ...pw.devices['iPhone 15'], locale: 'he-IL', serviceWorkers: 'block', acceptDownloads: true });
  await ctx.addInitScript(({ d, now }) => {
    const shift = Date.now() - now, D = Date; // the sample's own week, on a clock that runs
    window.Date = class extends D { constructor(...a) { a.length ? super(...a) : super(D.now() - shift); } static now() { return D.now() - shift; } };
    if (sessionStorage.s) return; sessionStorage.s = 1; localStorage.clear();
    for (const [k, v] of Object.entries(d)) localStorage.setItem(k, JSON.stringify(v));
    localStorage.setItem('kis_web_v1', JSON.stringify({ launched: 2, tourDone: true })); localStorage.setItem('kis_ai_invited_v1', '1'); localStorage.setItem('kis_signin_skip_v1', '1');
    try { delete Navigator.prototype.share; } catch {}
  }, { d: rich, now: +new Date('2026-03-12T18:00:00Z') });
  let page, errors = [];
  const settle = ms => page.waitForTimeout(ms);
  const fresh = async where => {
    await page?.close(); page = await ctx.newPage(); errors = [];
    page.on('pageerror', e => errors.push(e.message)); page.on('dialog', d => d.dismiss()); page.on('popup', p => p.close());
    await page.goto(base + '?design'); await page.waitForSelector('[data-testid=home-hero]');
    await page.evaluate(() => { document.querySelector('[data-testid=whats-new-ok]')?.click(); document.getElementById('toast').style.visibility = 'hidden'; });
    if (where !== 'home') await page.click(`[data-testid=tab-${where}]`);
    await settle(350);
  };
  // Freezes the first frame of the motion: what moves, and where it starts.
  const watch = () => page.evaluate(() => {
    window.__seen = []; window.__at = null; addEventListener('click', e => { const r = e.target.closest?.('button, a, [role=button]')?.getBoundingClientRect(); window.__at ||= r && { x: r.left, y: r.top }; }, { capture: true, once: true }); const real = window.__animate ||= Element.prototype.animate;
    Element.prototype.animate = function (k, o) {
      const a = real.call(this, k, o), first = Array.isArray(k) && k[0];
      if (first && (first.transform || first.clipPath) && !this.closest('[data-kd-ghost]')) {
        a.pause(); a.currentTime = 0; const r = this.getBoundingClientRect(); a.play();
        window.__seen.push({ what: this.dataset.testid || this.className, x: r.left, y: r.top, w: r.width, h: r.height });
      } return a; };
  });
  const state = () => page.evaluate(() => {
    const top = [...document.querySelectorAll('.scrim, .editor, .story, .signin')].filter(n => !n.dataset.kdGhost).at(-1), el = top?.classList.contains('scrim') ? top.querySelector('.sheet') : top;
    const r = el?.getBoundingClientRect();
    return { open: top ? el.dataset.testid || el.className : null, box: r && [r.left, r.top, r.right, r.bottom].map(Math.round), wide: el ? el.scrollWidth - el.clientWidth : 0, menu: !!el?.matches('.popover'),
      ghosts: document.querySelectorAll('[data-kd-ghost]').length, seen: window.__seen || [], vw: innerWidth, vh: innerHeight, page: document.documentElement.scrollWidth - innerWidth };
  });
  const label = b => b.evaluate(n => (n.dataset.testid || n.getAttribute('aria-label') || n.textContent.trim()).slice(0, 34));
  /** Presses button number i inside [root] and checks what happened. Returns what opened. */
  const press = async (root, i, at) => {
    const b = page.locator(`${root} ${BUTTONS}`).nth(i);
    if (!await b.count() || !await b.isVisible()) return null;
    const name = `${at} > ${await label(b)}`, bad = t => problems.push(`${name}: ${t}`);
    await b.scrollIntoViewIfNeeded(); await settle(60); await watch();
    const before = (await state()).open;
    try { await b.click({ timeout: 1500 }); } catch { return null; } // covered by another control
    pressed++; await settle(520);
    await page.waitForFunction(() => !document.getAnimations().some(a => a.playState === 'running' && a.effect.getComputedTiming().endTime !== Infinity) && !document.querySelector('[data-kd-ghost]'), null, { timeout: 1500 }).catch(() => {});
    const s = await state(), from = await page.evaluate(() => window.__at);
    for (const m of s.seen) if (from && (Math.abs(m.x - from.x) > 6 || Math.abs(m.y - from.y) > 6)) bad(`${m.what} starts at ${Math.round(m.x)},${Math.round(m.y)} and not on the button at ${Math.round(from.x)},${Math.round(from.y)}`);
    if (s.seen.length > 1) bad('more than one thing moves: ' + s.seen.map(m => m.what).join(', '));
    if (s.ghosts) bad('a closing copy stayed');
    if (s.page > 1) bad(`the page became ${s.page}px too wide`);
    if (errors.length) { bad('error ' + errors.join(' | ')); errors = []; }
    if (!s.open || s.open === before) return null;
    windows++;
    if (!s.seen.length) bad(`${s.open} opened without growing`);
    const [l, t, r, bt] = s.box;
    if (l < -1 || t < -1 || r > s.vw + 1 || bt > s.vh + 1) bad(`${s.open} leaves the screen: ${s.box}`);
    if (s.wide > 1) bad(`${s.open} scrolls sideways by ${s.wide}px`);
    if (OUT) await page.screenshot({ path: path.join(OUT, `${String(windows).padStart(3, '0')}-${s.open.replace(/\W+/g, '-')}.png`) });
    return { ...s, name };
  };
  const shut = async (name) => {
    for (let k = 0; k < 6; k++) {
      const s = await state(); if (!s.open) break;
      if (s.open === 'confirm-sheet') await page.locator('.ios-alert .btn').last().click(); else if (s.menu) await page.mouse.click(4, s.vh - 4); else await page.keyboard.press('Escape');
      await settle(480);
    }
    await page.waitForFunction(() => !document.querySelector('[data-kd-ghost]'), null, { timeout: 1000 }).catch(() => {}); // a busy computer draws slowly
    const s = await state(), inert = await page.evaluate(() => [...document.querySelectorAll('#page, .nav-wrap')].some(n => n.inert));
    if (s.open) problems.push(`${name}: ${s.open} did not close`); if (s.ghosts) problems.push(`${name}: a copy stayed after closing`); if (inert) problems.push(`${name}: the page stayed locked`);
    return !s.open;
  };

  return { fresh, watch, state, press, shut, settle, get page() { return page; } };
  };

  const jobs = [];
  const SHEET = '.scrim:last-of-type .sheet';
  const first = await phone(), counts = {};
  for (const where of PAGES.filter(p => p !== 'new')) {
    await first.fresh(where); counts[where] = await first.page.locator(`#page ${BUTTONS}`).count();
    await first.watch(); // entering a page by its tab moves nothing
    for (const other of ['home', 'history', 'settings']) { await first.page.click(`[data-testid=tab-${other}]`); await first.settle(120); const s = await first.state(); if (s.seen.length) problems.push(`entering ${other}: ${s.seen.map(m => m.what)} moved`); }
    // A page's rows that look alike (12 shifts, 8 of a kind) are the same code: the first dozen buttons of History are enough.
    for (let i = 0; i < counts[where]; i++) jobs.push(async t => {
      await t.fresh(where);
      const got = await t.press('#page', i, where); if (!got) return;
      const inner = got.open.endsWith('-page') || got.open === 'confirm-sheet' ? 0 : await t.page.locator(`${SHEET} ${BUTTONS}`).count();
      if (!await t.shut(got.name) || where === 'history' && i > 10) return;
      // One level deeper: every button inside the window.
      for (let j = 0; j < Math.min(inner, 14); j++) jobs.push(async t => { await t.fresh(where); if (!await t.press('#page', i, where)) return; await t.press(SHEET, j, got.name); await t.shut(got.name + ' (inside)'); });
    });
  }
  if (PAGES.includes('new')) {
  await first.fresh('home'); await first.page.click('[data-testid=add-shift]'); await first.settle(600);
  const inEditor = await first.page.locator(`.editor ${BUTTONS}`).count();
  for (let i = 0; i < inEditor; i++) jobs.push(async t => { await t.fresh('home'); await t.page.click('[data-testid=add-shift]'); await t.settle(600); await t.press('.editor', i, 'new shift'); await t.shut('new shift'); });
  // A quick double tap on + must not save anything.
  jobs.push(async t => {
    await t.fresh('home'); const count = () => t.page.evaluate(() => Kis.store.data.entries.length), had = await count(), plus = await t.page.locator('[data-testid=add-shift]').boundingBox();
    await t.page.mouse.dblclick(plus.x + 20, plus.y + 20); await t.settle(600);
    if (await count() !== had) problems.push('a double tap on + saved a shift');
    if ((await t.state()).open !== 'add-page') problems.push('a double tap on + did not leave the new shift open');
  });
  }
  let busy = 0;
  await Promise.all(Array.from({ length: +process.env.WORKERS || 6 }, async (_, k) => {
    const t = k ? await phone() : first;
    while (jobs.length || busy) { const job = jobs.shift(); if (!job) { await new Promise(r => setTimeout(r, 100)); continue; } busy++; try { await job(t); } catch (e) { problems.push('the check itself failed: ' + e.message.split('\n')[0]); } busy--; }
  }));
  console.log(`${process.env.BROWSER || 'chromium'} ${PAGES}: ${pressed} buttons pressed, ${windows} windows opened, ${problems.length} problems`);
  [...new Set(problems)].forEach(p => console.log('  ✗ ' + p));
  await browser.close(); server.close(); process.exit(problems.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
