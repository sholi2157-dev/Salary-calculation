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
  for (const [eng, launcher] of [['wk', webkit], ['cr', chromium]]) { const browser = await launcher.launch();
  for (const scheme of ['light', 'dark']) {
    const ctx = await browser.newContext({ ...devices['iPhone 15'], colorScheme: scheme, locale: 'he-IL', timezoneId: 'America/New_York', serviceWorkers: 'block' });
    await ctx.route('**/*', route => new URL(route.request().url()).hostname === '127.0.0.1' ? route.continue() : route.abort());
    await ctx.addInitScript(seed, rich);
    const page = await ctx.newPage(); const errs = []; page.on('pageerror', e => errs.push(e.message));
    await page.goto(base); await page.waitForSelector('[data-testid=home-hero]'); await page.waitForTimeout(900);
    report[`${eng}-home-${scheme}`] = await navInfo(page);
    await page.screenshot({ path: path.join(OUT, `${eng}-home-${scheme}.png`) });
    report[`${eng}-filters-${scheme}`] = await page.evaluate(() => { const n = document.querySelector('.nav'); return { row: n.querySelector('.lg-row').style.filter, skin: getComputedStyle(n.querySelector('.lg-skin')).webkitBackdropFilter || getComputedStyle(n.querySelector('.lg-skin')).backdropFilter, skinBF: n.querySelector('.lg-skin').style.backdropFilter }; });
    if (eng === 'wk' && scheme === 'light') { await page.evaluate(() => { document.querySelector('.lg-row').style.setProperty('filter', 'none', 'important'); }); await page.waitForTimeout(200); await page.screenshot({ path: path.join(OUT, 'wk-home-light-nofilter.png') }); await page.evaluate(() => document.querySelector('.lg-row').style.removeProperty('filter')); }
    await page.click('[data-testid=tab-history]'); await page.waitForSelector('[data-testid=history-list]'); await page.waitForTimeout(700);
    await page.evaluate(() => scrollTo(0, 420)); await page.waitForTimeout(500);
    report[`${eng}-history-${scheme}`] = await navInfo(page);
    await page.screenshot({ path: path.join(OUT, `${eng}-history-${scheme}.png`) });
    // Slide from History to Settings with one press, released over Settings.
    const t = report[`${eng}-history-${scheme}`].tabs, from = t.find(x => x.page === 'history').box, to = t.find(x => x.page === 'settings').box;
    await page.mouse.move(from[0] + from[2] / 2, from[1] + from[3] / 2); await page.mouse.down();
    for (let i = 1; i <= 8; i++) await page.mouse.move(from[0] + from[2] / 2 + (to[0] + to[2] / 2 - from[0] - from[2] / 2) * i / 8, from[1] + from[3] / 2);
    await page.mouse.up(); await page.waitForTimeout(700);
    report[`${eng}-slide-${scheme}`] = (await navInfo(page)).tabs.find(x => x.on)?.page;
    report[`${eng}-errors-${scheme}`] = errs;
    await ctx.close();
  }
  await browser.close(); }
  console.log('@@REPORT ' + JSON.stringify(report));
  server.close();
})().catch(e => { console.error(e); process.exit(1); });
