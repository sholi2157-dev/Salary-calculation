'use strict';
// iPhone-only native look: the class is set for iPhone alone, every rule of ios.css is scoped to it,
// and "רטט במגע" has a way to tick on iPhone, where navigator.vibrate does not exist.
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const root = path.join(__dirname, '..'), read = (p) => fs.readFileSync(path.join(root, p), 'utf8');

test('html.ios is set for iPhone only, before the stylesheets', () => {
  const html = read('index.html'), at = html.indexOf("classList.add('ios')");
  assert.ok(at > 0 && at < html.indexOf('web/kis/kis.css'));
  assert.match(html, /\/iPhone\|iPod\/\.test\(navigator\.userAgent\)/);
  assert.match(html, /<link rel="stylesheet" href="web\/kis\/ios\.css">/);
  assert.match(html, /<script type="module" src="web\/kis\/ios\.js"><\/script>/);
});

test('every rule in ios.css applies only on iPhone', () => {
  const css = read('web/kis/ios.css').replace(/\/\*[\s\S]*?\*\//g, '');
  const selectors = [...css.matchAll(/([^{}@]+)\{[^{}]*\}/g)].map(m => m[1].trim()).filter(s => !/^(from|to|\d+%)$/.test(s));
  assert.ok(selectors.length > 10);
  const top = s => { const out = ['']; let d = 0; for (const c of s) { if (c === '(') d++; if (c === ')') d--; if (c === ',' && !d) out.push(''); else out[out.length - 1] += c; } return out.map(x => x.trim()).filter(Boolean); };
  for (const s of selectors) for (const one of top(s)) assert.match(one, /^html\.ios\b/, one);
});

test('haptic falls back to the iPhone switch tick and keeps the keyboard', () => {
  const ui = read('web/kis/ui.js');
  assert.match(ui, /type="checkbox" switch/);
  assert.match(ui, /INPUT\|TEXTAREA\|SELECT/);
  assert.match(ui, /local\.haptics === false\) return/);
});
