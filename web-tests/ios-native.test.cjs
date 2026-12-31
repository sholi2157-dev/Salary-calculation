'use strict';
// iPhone-only native look: the class is set for iPhone alone, every rule of ios.css is scoped to it,
// and nothing is offered there that an iPhone cannot do (vibration).
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const root = path.join(__dirname, '..'), read = (p) => fs.readFileSync(path.join(root, p), 'utf8');

test('html.ios is set for phones (iPhone and Android phones, owner Dec 31 2026), before the stylesheets', () => {
  const html = read('index.html'), at = html.indexOf("classList.add('ios')");
  assert.ok(at > 0 && at < html.indexOf('web/kis/kis.css'));
  assert.match(html, /\/iPhone\|iPod\|Android\.\+Mobile\/\.test\(navigator\.userAgent\)/);
  assert.match(html, /<link rel="stylesheet" href="web\/kis\/ios\.css">/);
  assert.match(html, /<script type="module" src="web\/kis\/ios\.js"><\/script>/);
});

for (const file of ['ios.css', 'ios-look.css']) test('every rule in ' + file + ' applies only on iPhone', () => {
  const css = read('web/kis/' + file).replace(/\/\*[\s\S]*?\*\//g, '');
  const selectors = [...css.matchAll(/([^{}@]+)\{[^{}]*\}/g)].map(m => m[1].trim()).filter(s => !/^(from|to|\d+%)$/.test(s));
  assert.ok(selectors.length > 10);
  const top = s => { const out = ['']; let d = 0; for (const c of s) { if (c === '(') d++; if (c === ')') d--; if (c === ',' && !d) out.push(''); else out[out.length - 1] += c; } return out.map(x => x.trim()).filter(Boolean); };
  for (const s of selectors) for (const one of top(s)) assert.match(one, /^html\.ios\b/, one);
});

test('vibration setting only where the browser can vibrate or tick (Android, iPhone with the switch checkbox)', () => {
  const ui = read('web/kis/ui.js'), settings = read('web/kis/settings.js');
  assert.doesNotMatch(ui, /\.click\(\)/, 'a script click never ticks on iOS 26.5+; the tap is borrowed instead');
  assert.match(ui, /local\.haptics === false\) return/);
  assert.match(ui, /'switch' in root\.HTMLInputElement\.prototype/);
  assert.match(settings, /root\.KisUi\?\.canVibrate\?\.\(\) \? `\$\{D\}\$\{rowHtml\('רטט במגע'/);
});

test('settings on an iPhone: inset grouped lists, backup in the account, copy/share/Excel gone (owner, Dec 26 2026)', () => {
  const settings = fs.readFileSync(path.join(__dirname, '..', 'web', 'kis', 'settings.js'), 'utf8');
  const iosCss = fs.readFileSync(path.join(__dirname, '..', 'web', 'kis', 'ios.css'), 'utf8');
  assert.doesNotMatch(settings, /data-a="(copy-backup|share-backup|csv)"/);
  assert.doesNotMatch(settings, /group\('גיבוי ונתונים'/);
  assert.match(settings, /sec\('חשבון', [^\n]*\$\{backup\}/);
  assert.match(settings, /\$\{D\}\$\{backup\}/, 'the classic layout keeps the backup in the account too');
  assert.match(iosCss, /html\.ios \.ios-group \.set-body\.card \{[^}]*border-radius: 22px/);
  assert.match(iosCss, /html\.ios \.ios-row \.chip\.ios-go::after \{ content: ''; position: absolute; inset: 0;/);
});

test('the look: nothing of the preview is left, it is cached for offline, and white is readable on every workplace colour', () => {
  assert.ok(!fs.existsSync(path.join(root, 'web/design')));
  for (const f of ['index.html', 'web/kis/ios-look.css', 'web/kis/ios-motion.js', 'web/kis/app.js']) assert.doesNotMatch(read(f), /data-skin|\bkd[-_]|\?design|demo/);
  for (const f of ['ios-look.css', 'ios-motion.js']) { assert.match(read('sw.js'), new RegExp(`/web/kis/${f.replace('.', '\\.')}'`)); assert.ok(read('index.html').includes('web/kis/' + f)); }
  globalThis.document ||= { addEventListener() {}, documentElement: { style: { setProperty() {} } } };
  require('../web/kis/ui.js'); const U = globalThis.KisUi;
  const l = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255).map(v => v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4).reduce((s, v, i) => s + v * [.2126, .7152, .0722][i], 0);
  for (const p of U.PLACES) assert.ok(1.05 / (l(U.deeper(p.from)) + .05) >= 6, p.name);
});
