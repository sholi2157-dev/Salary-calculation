// The copy kept for offline use is the whole iPhone site (look, glass bar, motion), and it never hides an answer of the
// server that needs the browser (a sign-in or a redirect): a preview link once kept showing an old copy because of that.
const assert = require('node:assert/strict'), http = require('node:http'), fs = require('node:fs'), path = require('node:path');
const { chromium, devices } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const ROOT = path.resolve('public'); let gate = '';
const server = http.createServer((q, r) => {
  const url = new URL(q.url, 'http://x'), p = url.pathname;
  if (p === '/api/config') { r.setHeader('content-type', 'application/json'); return r.end('{}'); }
  if (p === '/' && gate === 'redirect' && !url.searchParams.has('in')) { r.writeHead(307, { location: '/welcome' }); return r.end(); }
  if (p === '/' && gate === '401') { r.writeHead(401, { 'content-type': 'text/html' }); return r.end('<p id=server>sign in</p>'); }
  if (p === '/' && gate === '503') { r.writeHead(503); return r.end('down'); }
  if (p === '/welcome') { r.setHeader('content-type', 'text/html'); return r.end('<p id=server>welcome</p>'); }
  const f = path.join(ROOT, p === '/' ? 'index.html' : p);
  if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
  r.setHeader('content-type', ({ '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css' })[path.extname(f)] || 'application/octet-stream');
  fs.createReadStream(f).pipe(r);
});
(async () => {
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${server.address().port}/`, browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined, args: ['--no-sandbox'] });
  try {
    await Promise.all(['light', 'dark'].map(async colorScheme => {
      const ctx = await browser.newContext({ ...devices['iPhone 15'], colorScheme });
      await ctx.addInitScript(() => { localStorage.kis_web_v1 ||= JSON.stringify({ launched: 2, tourDone: true }); localStorage.work_complete_backup ||= JSON.stringify({ entries: [], categories: [{ name: 'עבודה', defaultRate: 50 }], workers: [], webPreferences: {} }); localStorage.kis_signin_skip_v1 = '1'; localStorage.kis_ai_invited_v1 = '1'; });
      const page = await ctx.newPage(); page.setDefaultTimeout(10000);
      await page.goto(base); await page.evaluate(async () => { const r = await navigator.serviceWorker.ready; while (r.active?.state !== 'activated' || !navigator.serviceWorker.controller) await new Promise(f => setTimeout(f, 50)); });
      const look = () => page.evaluate(() => { const L = c => { const x = document.createElement('canvas').getContext('2d'); x.fillStyle = c; x.fillRect(0, 0, 1, 1); return [...x.getImageData(0, 0, 1, 1).data].slice(0, 3).map(v => (v /= 255) <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4).reduce((s, v, i) => s + v * [.2126, .7152, .0722][i], 0); };
        const tab = document.querySelector('.nav [aria-current=page]'), cs = getComputedStyle(tab), a = L(cs.color), b = L(cs.backgroundColor === 'rgba(0, 0, 0, 0)' ? getComputedStyle(document.documentElement).getPropertyValue('--nav-on') : cs.backgroundColor);
        return { font: getComputedStyle(document.body).fontFamily.slice(0, 13), glass: document.querySelector('.nav').dataset.glass, start: document.querySelector('[data-testid=live-start]').textContent, tab: tab.textContent, contrast: (Math.max(a, b) + .05) / (Math.min(a, b) + .05) }; });
      await page.waitForSelector('.nav[data-glass=on]'); const online = await look();
      await ctx.setOffline(true); await page.reload(); await page.waitForSelector('[data-testid=home-hero]'); await page.waitForTimeout(500);
      const offline = await look(); assert.deepEqual(offline, online, colorScheme + ': offline is the same site'); assert.ok(offline.contrast >= 4.5, colorScheme + ': the chosen tab is readable ' + offline.contrast);
      await page.click('[data-testid=add-shift]'); await page.waitForTimeout(30); assert.ok(await page.evaluate(() => document.querySelector('.editor').getAnimations().length > 0), 'the motion works offline');
      await ctx.setOffline(false);
      if (colorScheme === 'dark') return ctx.close();
      gate = '503'; await page.goto(base); await page.waitForSelector('[data-testid=home-hero]'); // a server that is down: the kept copy
      for (const [g, text] of [['redirect', 'welcome'], ['401', 'sign in']]) { gate = g; await page.goto(base); assert.equal(await page.locator('#server').textContent({ timeout: 3000 }).catch(() => 'an old copy'), text, g); }
      gate = ''; await ctx.close();
    }));
    console.log('PASS: offline is the whole site in light and dark; a sign-in or a redirect of the server is never hidden by the kept copy.');
  } finally { await browser.close(); server.close(); }
})().catch(e => { console.error(e); process.exit(1); });
