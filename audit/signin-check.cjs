// Live check, no sign-in completed and no data written: Google sign-in starts on the site's own address
// (/__/auth/handler on salary-calculation-eta.vercel.app) and Google accepts it (no redirect_uri_mismatch).
const pw = require(process.env.PLAYWRIGHT_MODULE);
const SITE = 'https://salary-calculation-eta.vercel.app';
(async () => {
  let bad = 0;
  for (const [name, type, dev] of [['chromium-popup', 'chromium', null], ['webkit-iphone-redirect', 'webkit', pw.devices['iPhone 15']]]) {
    const browser = await pw[type].launch();
    const ctx = await browser.newContext(dev || {});
    const page = await ctx.newPage();
    await page.goto(SITE + '/build-info.json');
    const seen = [];
    ctx.on('request', r => { const u = r.url(); if (/__\/auth\/handler|accounts\.google\.com/.test(u)) seen.push(u.replace(/(client_id|state|apiKey|nonce|continue|dsh|opparams|eventId|v|ibi|apn|sessionId|redirectUrl|context|scopes|customParameters|providerId|authType|appName|tid|fw)=[^&]*/g, '$1=…').slice(0, 200)); });
    const mode = type === 'chromium' ? 'popup' : 'redirect';
    let popup = null; if (mode === 'popup') ctx.on('page', p => { popup = p; });
    await page.evaluate(async ({ mode }) => {
      const load = s => new Promise((ok, no) => { const e = document.createElement('script'); e.src = 'https://www.gstatic.com/firebasejs/10.8.0/firebase-' + s + '-compat.js'; e.onload = ok; e.onerror = no; document.head.append(e); });
      await load('app'); await load('auth');
      const cfg = (await (await fetch('/api/config', { cache: 'no-store' })).json()).firebase;
      window.__cfg = cfg; firebase.initializeApp(cfg);
      const p = new firebase.auth.GoogleAuthProvider();
      if (mode === 'popup') firebase.auth().signInWithPopup(p).catch(e => { window.__err = e.code; }); else firebase.auth().signInWithRedirect(p).catch(e => { window.__err = e.code; });
    }, { mode }).catch(e => console.log(name, 'evaluate', e.message.slice(0, 120)));
    await new Promise(r => setTimeout(r, 12000));
    const target = popup || page;
    let url = ''; let body = '';
    try { url = target.url(); body = (await target.content()).slice(0, 400000); } catch (e) { url = 'closed: ' + e.message.slice(0, 80); }
    const mismatch = /redirect_uri_mismatch|authError=/.test(url + body);
    const handlerOwn = seen.some(u => u.startsWith(SITE + '/__/auth/handler'));
    const google = seen.some(u => u.includes('accounts.google.com')) || url.includes('accounts.google.com');
    console.log(`${name}: own-handler=${handlerOwn} reached-google=${google} mismatch=${mismatch} final=${url.replace(/\?.*/, '?…')}`);
    seen.slice(0, 6).forEach(u => console.log('   ', u));
    if (!handlerOwn || !google || mismatch) bad++;
    await browser.close();
  }
  console.log(bad ? 'SIGNIN CHECK FAILED' : 'SIGNIN CHECK OK');
  process.exit(bad ? 1 : 0);
})();
