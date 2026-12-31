// iPhone Settings: every row, button, switch and field does its job; the account shows once; no vibration setting
// (Safari has no vibration); one line for first and last name; the account's rows line up with every other list.
// The sign-in state is synthetic (no network, no Firebase). BROWSER=chromium runs it with an iPhone profile in Chromium.
const assert = require('node:assert/strict'), http = require('node:http'), fs = require('node:fs'), path = require('node:path');
const pw = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const ROOT = path.resolve('public'), SHOTS = process.env.SCREENSHOT_DIR || '/tmp/iphone-settings-shots'; fs.mkdirSync(SHOTS, { recursive: true });
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.ttf': 'font/ttf', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
const server = http.createServer((q, r) => {
  let p = decodeURIComponent(new URL(q.url, 'http://x').pathname); if (p === '/') p = '/index.html';
  if (p === '/api/config') { r.writeHead(200, { 'content-type': 'application/json' }); return r.end('{}'); }
  const f = path.join(ROOT, p); if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { 'content-type': types[path.extname(f)] || 'application/octet-stream', 'cache-control': 'no-store' }); fs.createReadStream(f).pipe(r);
});
const tid = t => `[data-testid="${t}"]`, rich = JSON.parse(fs.readFileSync('web-tests/fixtures/synthetic/rich-v2.json', 'utf8'));
(async () => {
  await new Promise(r => server.listen(0, '127.0.0.1', r)); const base = 'http://127.0.0.1:' + server.address().port;
  const kind = process.env.BROWSER || 'webkit', errors = [];
  const browser = await pw[kind].launch(process.env.CHROMIUM_PATH && kind === 'chromium' ? { executablePath: process.env.CHROMIUM_PATH } : {});
  try {
    // The three phones run side by side, each in its own context.
    await Promise.all([['iPhone SE', 'light'], ['iPhone 15', 'dark'], ['iPhone 15', 'light']].map(async ([name, scheme]) => {
      const at = `${name} ${scheme}`, { defaultBrowserType, ...dev } = pw.devices[name];
      const ctx = await browser.newContext({ ...dev, colorScheme: scheme, locale: 'he-IL', timezoneId: 'America/New_York', serviceWorkers: 'block', acceptDownloads: true });
      await ctx.route('**/*', route => new URL(route.request().url()).hostname === '127.0.0.1' ? route.continue() : route.abort());
      // One phone pretends to have Safari's switch checkbox (Chromium has none), so the borrowed-tap tick is exercised here too.
      if (name === 'iPhone 15' && scheme === 'light') await ctx.addInitScript(() => { if (!('switch' in HTMLInputElement.prototype)) Object.defineProperty(HTMLInputElement.prototype, 'switch', { configurable: true, get() { return this.hasAttribute('switch'); } }); });
      await ctx.addInitScript(d => { delete Navigator.prototype.vibrate; if (sessionStorage.getItem('seeded')) return; sessionStorage.setItem('seeded', '1');
        for (const [k, v] of Object.entries(d)) localStorage.setItem(k, JSON.stringify(v));
        localStorage.setItem('kis_web_v1', JSON.stringify({ launched: 2, tourDone: true, whatsNewSeen: '2.5.0', notifyMonthly: false, name: 'ישראל', lastName: 'ישראלי' }));
        localStorage.setItem('kis_ai_invited_v1', '1'); localStorage.setItem('kis_signin_skip_v1', '1'); }, rich);
      const page = await ctx.newPage(); page.setDefaultTimeout(10000); page.on('pageerror', e => errors.push(at + ': ' + e.message));
      const local = k => page.evaluate(k => window.Kis.store.local[k], k);
      const before = async () => page.evaluate(() => JSON.stringify(window.Kis.store.data.entries));
      const shut = async sheet => { await page.waitForSelector(tid(sheet)); await page.waitForTimeout(550); await page.keyboard.press('Escape'); await page.waitForSelector(tid(sheet), { state: 'detached' }); };
      await page.goto(base); await page.waitForSelector(tid('home-hero')); const data = await before();
      await page.click(tid('tab-settings')); await page.waitForSelector(tid('profile-name'));
      assert.match(await page.textContent(tid('account-card')), /לא מחובר[\s\S]*התחברות/, at);
      assert.equal(await page.locator(tid('account-signout')).count(), 0, at + ': nothing to sign out of');
      // Signed in (synthetic): the account's own event redraws its rows in place.
      const syncs = () => page.evaluate(() => window.__syncs || 0);
      await page.evaluate(() => { const a = window.KisAccount.state; a.user = { uid: 'u', email: 'a.very.long.synthetic.address@example.invalid' }; a.status = 'ok'; window.__conflicts = 0;
        a.sync = { status: () => ({ lastSync: Date.now(), conflicts: window.__conflicts }), conflicts: () => [], sync: async () => { window.__syncs = (window.__syncs || 0) + 1; return 0; } };
        document.dispatchEvent(new CustomEvent('kis-account')); });
      await page.waitForSelector(tid('account-signout'));
      await page.evaluate(() => window.Kis.refresh()); await page.waitForSelector(tid('account-erase-all'));

      // Nothing twice, nothing that cannot work, nothing sideways.
      const text = await page.innerText('#page');
      assert.equal(text.split('@example.invalid').length - 1, 1, at + ': the address shows once');
      const ticks = await page.evaluate(() => 'switch' in HTMLInputElement.prototype);
      assert.equal(/רטט במגע/.test(text), ticks, at + ': "רטט במגע" only where a switch can tick');
      assert.doesNotMatch(text, /לא חובה|נבחר לבד|כולן יחד|חיבור והרשאות|קובץ אחד עם/, at + ': no explanations under the rows'); assert.equal(await page.locator('.ios-profile').count(), 0);
      const titles = (await page.locator('#page .ios-title').allInnerTexts()).map(s => s.trim());
      assert.equal(new Set(titles).size, titles.length, at + ': a row appears twice: ' + titles);
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth) <= 1, at + ': scrolls sideways');
      const [a, b] = [await page.locator(tid('profile-name')).boundingBox(), await page.locator(tid('profile-last-name')).boundingBox()];
      assert.ok(Math.abs(a.y - b.y) < 2 && a.x > b.x && b.width > 80, at + ': first and last name on one row, first on the right');
      const edges = await page.$$eval('[data-group="חשבון"] .ios-row', rows => rows.map(r => ({ w: r.offsetWidth, ico: Math.round(r.querySelector('.ios-ico').getBoundingClientRect().right), t: Math.round(r.querySelector('.ios-title').getBoundingClientRect().right), h: r.offsetHeight })));
      assert.equal(edges.length, 6, at); assert.ok(edges[0].w <= dev.viewport.width - 24, at + ': rows stay inside the list'); for (const e of edges) { assert.deepEqual([e.w, e.ico, e.t], [edges[0].w, edges[0].ico, edges[0].t], at + ': account rows line up'); assert.ok(e.h >= 44 && e.h < 80, at + ': row height ' + e.h); }
      await page.evaluate(() => document.querySelector('[data-group="הפרטים שלי"]').scrollIntoView({ block: 'start' })); await page.waitForTimeout(150);
      await page.screenshot({ path: path.join(SHOTS, `${name.replace(' ', '')}-${scheme}-middle.png`) });
      await page.evaluate(() => document.querySelector('[data-group="חשבון"]').scrollIntoView({ block: 'start' })); await page.waitForTimeout(150);
      await page.screenshot({ path: path.join(SHOTS, `${name.replace(' ', '')}-${scheme}-account.png`) });
      await page.evaluate(() => scrollTo(0, 0)); await page.waitForTimeout(150);
      await page.screenshot({ path: path.join(SHOTS, `${name.replace(' ', '')}-${scheme}-top.png`) });

      // Account: a tap anywhere on the row works, not only on its word.
      const rowTap = async t => { const row = page.locator('.ios-row', { has: page.locator(tid(t)) }).last(); await row.scrollIntoViewIfNeeded(); await page.evaluate(() => scrollBy(0, 90)); await page.waitForTimeout(80); const r = await row.boundingBox(); await page.touchscreen.tap(r.x + r.width - 90, r.y + r.height / 2); };
      const n = await syncs(); await rowTap('account-sync'); await page.waitForFunction(n => (window.__syncs || 0) > n, n);
      await rowTap('account-signout'); await page.waitForSelector(tid('confirm-ok')); await page.waitForTimeout(550);
      assert.match(await page.innerText('.scrim'), /יציאה מהחשבון/); await page.keyboard.press('Escape'); await page.waitForSelector('.scrim', { state: 'detached' });
      await rowTap('recaps-button'); await page.waitForSelector('.scrim'); await page.waitForTimeout(550); await page.keyboard.press('Escape'); await page.waitForSelector('.scrim', { state: 'detached' });
      const file = page.waitForEvent('download'); await rowTap('backup-download'); assert.equal((await file).suggestedFilename(), 'salary-backup.json');
      await rowTap('import-button'); await shut('import-sheet');
      await page.evaluate(() => { window.__conflicts = 2; document.dispatchEvent(new CustomEvent('kis-account')); });
      assert.match(await page.textContent(tid('account-card')), /2 שינויים ממתינים/);
      await page.evaluate(() => { window.__conflicts = 0; document.dispatchEvent(new CustomEvent('kis-account')); });

      // Fields save as typed and keep the focus.
      for (const [t, k, v] of [['profile-name', 'name', 'דנה'], ['profile-last-name', 'lastName', 'לוי'], ['profile-pay-zelle', 'payZelle', 'a@example.invalid'], ['profile-pay-bit', 'payBit', '0500000000'], ['profile-pay-bank', 'payBank', '12-345']]) {
        await page.fill(tid(t), v); assert.equal(await local(k), v, at + ': ' + t); assert.equal(await page.evaluate(() => document.activeElement.dataset.testid), t); }

      // Work, look, notifications.
      await rowTap('places-button'); await shut('places-sheet').catch(async () => { throw Error(at + ': places sheet: ' + await page.evaluate(() => document.querySelector('.sheet')?.dataset.testid)); });
      await rowTap('series-button'); await page.waitForSelector('.scrim'); await page.waitForTimeout(550); await page.keyboard.press('Escape'); await page.waitForSelector('.scrim', { state: 'detached' });
      for (const c of ['$', '₪']) { await page.click(`[data-cur="${c}"]`); if (await page.locator(tid('currency-all')).count()) { await page.waitForTimeout(550); await page.click(tid('currency-all')); await page.waitForSelector(tid('main-currency-sheet'), { state: 'detached' }); } assert.equal(await page.getAttribute(`[data-cur="${c}"]`, 'aria-pressed'), 'true'); }
      if (ticks) {
        // A finger on a switch: it flips once (not twice), and the tap carries one hidden switch flip for the tick.
        const sw = page.locator(tid('auto-confirm')); await sw.evaluate(e => e.scrollIntoView({ block: 'center' })); await page.waitForTimeout(150); const r = await sw.boundingBox(); const was = await local('autoConfirm') !== false;
        await page.evaluate(() => { window.__flips = 0; document.addEventListener('change', e => { if (e.target.matches('.ios-tap input[switch]')) window.__flips++; }, true); });
        await page.touchscreen.tap(r.x + r.width / 2, r.y + r.height / 2); await page.waitForTimeout(100);
        assert.equal(await local('autoConfirm') !== false, !was, at + ': the switch flipped once'); assert.equal(await page.evaluate(() => window.__flips), 1, at + ': one tick');
        await page.waitForTimeout(500); assert.equal(await page.locator('.ios-tap').count(), 0, at + ': the borrowed label is gone');
        await page.touchscreen.tap(r.x + r.width / 2, r.y + r.height / 2); await page.waitForTimeout(550);
        assert.equal(await local('autoConfirm') !== false, was, at + ': and back');
        // Turned off: no label, no tick.
        await page.evaluate(() => window.Kis.store.setLocal('haptics', false)); await page.touchscreen.tap(r.x + r.width / 2, r.y + r.height / 2);
        assert.equal(await page.locator('.ios-tap').count(), 0, at + ': nothing borrowed when vibration is off'); await page.waitForTimeout(100);
        await page.touchscreen.tap(r.x + r.width / 2, r.y + r.height / 2); await page.evaluate(() => window.Kis.store.setLocal('haptics', true)); await page.waitForTimeout(500);
      }
      const auto = await local('autoConfirm'); await page.click(tid('auto-confirm')); assert.notEqual(await local('autoConfirm') !== false, auto !== false); await page.click(tid('auto-confirm'));
      for (const t of ['light', 'dark', 'system']) { await page.click(tid('theme-' + t)); assert.equal(await local('theme'), t); assert.equal(await page.getAttribute(tid('theme-' + t), 'aria-pressed'), 'true'); }
      for (const m of ['greg', 'heb', 'both']) { await page.click(tid('date-mode-' + m)); assert.equal(await local('dateMode'), m.toUpperCase()); }
      await page.click(tid('notify-monthly')); await page.click(tid('notify-rate')); assert.equal(await page.getAttribute(tid('notify-all'), 'aria-checked'), 'true');
      await page.click(tid('notify-all')); assert.equal(await local('notifyRate'), false); assert.equal(await local('notifyMonthly'), false);

      // Help, delete (opened only) and dragging a sheet down.
      await rowTap('feedback-open'); await shut('feedback-sheet');
      await page.click('[data-a=android-download]'); await page.waitForSelector('.scrim'); await page.waitForTimeout(550); await page.keyboard.press('Escape'); await page.waitForSelector('.scrim', { state: 'detached' });
      for (const t of ['account-erase', 'account-erase-all']) { await page.click(tid(t)); await page.waitForSelector(tid('erase-word')); await page.waitForTimeout(550); await page.keyboard.press('Escape'); await page.waitForSelector('.scrim', { state: 'detached' }); }
      await page.click(tid('import-button')); await page.waitForSelector(tid('import-sheet')); await page.waitForTimeout(600);
      await page.evaluate(() => { const s = document.querySelector('[data-testid=import-sheet]'), r = s.getBoundingClientRect(), x = r.left + r.width / 2, fire = (type, y) => { const e = new Event(type, { bubbles: true, cancelable: true }); e.touches = type === 'touchend' ? [] : [{ clientX: x, clientY: y }]; s.dispatchEvent(e); };
        fire('touchstart', r.top + 10); fire('touchmove', r.top + 40); fire('touchmove', r.top + 10 + r.height * .6); fire('touchend'); });
      await page.waitForSelector(tid('import-sheet'), { state: 'detached' });
      // The bell's settings button lands on the notifications list.
      await page.click(tid('tab-home')); await page.click(tid('home-bell')); await page.waitForTimeout(550); await page.click('.sheet [data-a=settings]'); await page.waitForTimeout(700);
      const top = await page.evaluate(() => document.querySelector('[data-group="התראות"]').getBoundingClientRect().top); assert.ok(top > 0 && top < 260, at + ': the bell opens the notifications list, top ' + top);
      await page.click('[data-a=tour]'); await page.waitForTimeout(500); assert.ok(await page.evaluate(() => !!document.querySelector('.launch, .tour, .scrim, [role=dialog]')), at + ': the tour opens');
      assert.equal(await before(), data, at + ': no shift changed');
      await ctx.close();
    }));
    assert.deepEqual(errors, []); console.log('iPhone settings checks passed in', kind);
  } finally { await browser.close(); server.close(); }
})().catch(e => { console.error(e); process.exit(1); });
