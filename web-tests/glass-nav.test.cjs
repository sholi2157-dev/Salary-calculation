'use strict';
// Liquid glass on the phone navigation: the kit is copied in (never linked), keeps its licence,
// takes its colours from the site's own tokens, and only the open tab carries aria-current.
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const root = path.join(__dirname, '..'), read = (p) => fs.readFileSync(path.join(root, p), 'utf8');

test('glass kit files are part of the site, with the licence next to the engine', () => {
  for (const f of ['glass.css', 'glass.js', 'liquid-glass.js', 'spring.js', 'nav-glass.js', 'LICENSE']) assert.ok(fs.existsSync(path.join(root, 'web/kis/glass', f)), f);
  assert.match(read('web/kis/glass/LICENSE'), /MIT License/);
});

test('index loads the glass stylesheet before the site and the navigation script as a module', () => {
  const html = read('index.html');
  assert.ok(html.indexOf('web/kis/glass/glass.css') < html.indexOf('web/kis/kis.css'));
  assert.match(html, /<script type="module" src="web\/kis\/glass\/nav-glass\.js"><\/script>/);
  const row = html.slice(html.indexOf('<div class="lg-row">'), html.indexOf('</div>', html.indexOf('<div class="lg-row">')));
  assert.deepEqual([...row.matchAll(/data-page="(\w+)"/g)].map(m => m[1]), ['home', 'history', 'settings']);
});

test('glass colours come from the navigation tokens, so light and dark keep the site palette', () => {
  const css = read('web/kis/glass/glass.css');
  for (const t of ['--lg-lens: var(--nav-on)', '--lg-ink: var(--nav-ink)', '--lg-active: var(--nav-on-ink)', '--lg-solid: var(--surface)']) assert.ok(css.includes(t), t);
});

test('only the open page carries aria-current', () => {
  assert.doesNotMatch(read('web/kis/app.js'), /'aria-current', b\.dataset\.page === app\.page \? 'page' : 'false'/);
});
