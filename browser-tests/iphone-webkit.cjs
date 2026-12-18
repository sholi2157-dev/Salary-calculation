// iPhone checks in WebKit (Safari's engine), on every change. Synthetic data only, the built site served locally.
// Small iPhone, iPhone 15 and an iPhone turned sideways: the page never scrolls sideways and throws no errors; no
// Android download button on Home; typing a rate does not zoom the page (fields are 16px or more); the page is not
// scaled up sideways (the bottom bar covered it); an overnight shift shows its place right after the time.
const assert = require('node:assert/strict'), http = require('node:http'), fs = require('node:fs'), path = require('node:path');
const { webkit, devices } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const ROOT = path.resolve('public');
const SHOTS = process.env.SCREENSHOT_DIR || '/tmp/iphone-webkit-shots'; fs.mkdirSync(SHOTS, { recursive: true });
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.ttf': 'font/ttf', '.png': 'image/png', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json' };
const server = http.createServer((q, r) => {
  let p = decodeURIComponent(new URL(q.url, 'http://x').pathname); if (p === '/') p = '/index.html';
  if (p === '/api/config') { r.writeHead(200, { 'content-type': 'application/json' }); return r.end('{}'); }
  const f = path.join(ROOT, p); if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { 'content-type': types[path.extname(f)] || 'application/octet-stream', 'cache-control': 'no-store' }); fs.createReadStream(f).pipe(r);
});
const tid = t => `[data-testid="${t}"]`;
// The shared synthetic data set (has overnight shifts, e.g. r02 at "מסעדה").
const rich = JSON.parse(fs.readFileSync('web-tests/fixtures/synthetic/rich-v2.json', 'utf8'));
const NIGHT = 'r02', PLACE = rich.work_complete_backup.entries.find(e => e.id === NIGHT).category;
const DEV = [['se', devices['iPhone SE']], ['iphone15', devices['iPhone 15']], ['landscape', devices['iPhone 15 landscape']]];
(async () => {
  await new Promise(r => server.listen(0, '127.0.0.1', r)); const base = 'http://127.0.0.1:' + server.address().port;
  const browser = await webkit.launch(), errors = [];
  try {
    for (const [key, dev] of DEV) {
      assert.ok(dev, key + ' device profile');
      const ctx = await browser.newContext({ ...dev, locale: 'he-IL', timezoneId: 'America/New_York', serviceWorkers: 'block' });
      await ctx.route('**/*', route => new URL(route.request().url()).hostname === '127.0.0.1' ? route.continue() : route.abort());
      await ctx.addInitScript(d => { if (sessionStorage.getItem('seeded')) return; sessionStorage.setItem('seeded', '1');
        for (const [k, v] of Object.entries(d)) localStorage.setItem(k, JSON.stringify(v));
        localStorage.setItem('kis_web_v1', JSON.stringify({ launched: 2, tourDone: true, whatsNewSeen: '2.4.3', notifyMonthly: false }));
        localStorage.setItem('kis_ai_invited_v1', '1'); localStorage.setItem('kis_signin_skip_v1', '1'); }, rich);
      const page = await ctx.newPage(); page.on('pageerror', e => errors.push(key + ': ' + e.message));
      const sideways = () => page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
      await page.goto(base);
      await page.waitForSelector(tid('home-hero'), { timeout: 15000 }).catch(async e => { console.error(key, errors, (await page.textContent('body')).slice(0, 300)); throw e; });
      assert.equal(await page.locator(tid('android-download-entry')).count(), 0, key + ': no Android button on an iPhone');
      assert.equal(await page.evaluate(() => getComputedStyle(document.documentElement).zoom), '1', key + ': not scaled up');
      assert.ok(await sideways() <= 1, key + ': home scrolls sideways');
      await page.screenshot({ path: path.join(SHOTS, `${key}-home.png`) });
      await page.click(tid('add-shift')); await page.waitForSelector(tid('save-shift'));
      const small = await page.evaluate(() => [...document.querySelectorAll('.editor-in input, .editor-in textarea, .editor-in select')]
        .filter(e => e.getBoundingClientRect().width > 0 && parseFloat(getComputedStyle(e).fontSize) < 16).map(e => (e.dataset.testid || e.className) + ' ' + getComputedStyle(e).fontSize));
      assert.deepEqual(small, [], key + ': fields under 16px make iPhone zoom in');
      assert.ok(await sideways() <= 1, key + ': editor scrolls sideways');
      await page.screenshot({ path: path.join(SHOTS, `${key}-editor.png`) });
      await page.keyboard.press('Escape'); await page.waitForTimeout(200);
      if (await page.isVisible(tid('confirm-ok')).catch(() => false)) await page.click(tid('confirm-ok'));
      await page.click(tid('tab-history')); await page.waitForSelector(tid('history-list'));
      const night = await page.textContent(tid('shift-' + NIGHT));
      assert.match(night, new RegExp('\\(למחרת\\) · ' + PLACE), key + ': overnight row shows the place after the time');
      assert.ok(await sideways() <= 1, key + ': history scrolls sideways');
      await ctx.close();
    }
    assert.deepEqual(errors, []);
    console.log('iPhone WebKit checks passed:', DEV.map(d => d[0]).join(', '));
  } finally { await browser.close(); server.close(); }
})().catch(e => { console.error(e); process.exit(1); });
