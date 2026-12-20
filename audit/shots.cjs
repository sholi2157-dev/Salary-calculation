// Screens for the owner's review: home and history, iPhone 15 (WebKit), light and dark. Synthetic data only.
const http = require('node:http'), fs = require('node:fs'), path = require('node:path');
const { webkit, devices } = require(process.env.PLAYWRIGHT_MODULE);
const ROOT = path.resolve('public'), OUT = path.resolve('shots'); fs.mkdirSync(OUT, { recursive: true });
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.ttf': 'font/ttf', '.png': 'image/png', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json' };
const server = http.createServer((q, r) => { let p = decodeURIComponent(new URL(q.url, 'http://x').pathname); if (p === '/') p = '/index.html';
  if (p === '/api/config') { r.writeHead(200, { 'content-type': 'application/json' }); return r.end('{}'); }
  const f = path.join(ROOT, p); if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { 'content-type': types[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r); });
const rich = JSON.parse(fs.readFileSync('web-tests/fixtures/synthetic/rich-v2.json', 'utf8'));
(async () => {
  await new Promise(r => server.listen(0, '127.0.0.1', r)); const base = 'http://127.0.0.1:' + server.address().port;
  const browser = await webkit.launch();
  for (const scheme of ['light', 'dark']) {
    const ctx = await browser.newContext({ ...devices['iPhone 15'], colorScheme: scheme, locale: 'he-IL', timezoneId: 'America/New_York', serviceWorkers: 'block' });
    await ctx.route('**/*', route => new URL(route.request().url()).hostname === '127.0.0.1' ? route.continue() : route.abort());
    await ctx.addInitScript(d => { if (sessionStorage.getItem('seeded')) return; sessionStorage.setItem('seeded', '1');
      for (const [k, v] of Object.entries(d)) localStorage.setItem(k, JSON.stringify(v));
      localStorage.setItem('kis_web_v1', JSON.stringify({ launched: 2, tourDone: true, whatsNewSeen: '2.4.3', notifyMonthly: false }));
      localStorage.setItem('kis_ai_invited_v1', '1'); localStorage.setItem('kis_signin_skip_v1', '1'); }, rich);
    const page = await ctx.newPage(); const errs = []; page.on('pageerror', e => errs.push(e.message));
    await page.goto(base); await page.waitForSelector('[data-testid=home-hero]'); await page.waitForTimeout(500);
    await page.screenshot({ path: path.join(OUT, `home-${scheme}.png`), fullPage: true, type: 'png' });
    await page.click('[data-testid=tab-history]'); await page.waitForSelector('[data-testid=history-list]'); await page.waitForTimeout(400);
    await page.screenshot({ path: path.join(OUT, `history-${scheme}.png`), fullPage: true });
    console.log(scheme, 'errors', JSON.stringify(errs));
    await ctx.close();
  }
  await browser.close(); server.close();
})().catch(e => { console.error(e); process.exit(1); });
