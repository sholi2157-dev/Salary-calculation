/* Design directions preview. Does nothing on the live site, and nothing until opened once with ?design. */
(function () {
  if (location.hostname === 'salary-calculation-eta.vercel.app') return;
  const q = new URLSearchParams(location.search), doc = document.documentElement;
  if (q.has('design')) localStorage.setItem('kd_on', '1');
  if (!localStorage.getItem('kd_on')) return;
  doc.classList.add('ios'); // the iPhone behaviour, also when looked at from another phone

  // Made-up shifts, only into an empty browser.
  if (!localStorage.getItem('work_complete_backup')) {
    const day = 864e5, noon = new Date(); noon.setHours(12, 0, 0, 0);
    const jobs = [['מסעדה', 50, '17:00', '23:00', 6], ['אירועים', 70, '18:00', '23:30', 5.5], ['שיעורים פרטיים', 90, '16:00', '18:00', 2], ['מסעדה', 50, '10:00', '15:00', 5]];
    const entries = [0, 1, 2, 3, 5, 7, 8, 10, 12, 15, 17, 20].map((ago, i) => {
      const [category, hourlyRate, startTime, endTime, hours] = jobs[i % jobs.length], date = noon.getTime() - ago * day;
      return { id: 'demo' + i, category, date, createdAt: date, isTimeRange: true, startTime, endTime, hours, hourlyRate, totalEarnings: hours * hourlyRate, isPaid: i > 5, notes: '', currency: '₪', isGroupShift: false, employerRate: null, workerRate: null, groupWorkersJson: '' };
    });
    localStorage.setItem('work_complete_backup', JSON.stringify({ entries, categories: jobs.slice(0, 3).map(([name, defaultRate]) => ({ name, defaultRate })), workers: [], webPreferences: {} }));
    localStorage.setItem('kis_web_v1', JSON.stringify({ launched: 2, tourDone: true }));
    localStorage.setItem('kis_ai_invited_v1', '1'); localStorage.setItem('kis_signin_skip_v1', '1');
  }

  const names = { a: 'העיצוב החדש', now: 'העיצוב של היום' };
  let skin = (q.get('skin') || localStorage.getItem('kd_skin')) === 'now' ? 'now' : 'a', mode = q.get('mode') || localStorage.getItem('kd_mode') || 'auto';
  const dark = matchMedia('(prefers-color-scheme: dark)');
  const link = document.createElement('link'); link.rel = 'stylesheet'; link.href = 'web/design/skin.css';
  document.addEventListener('DOMContentLoaded', () => document.head.append(link)); // after the site's own styles

  function apply() {
    localStorage.setItem('kd_skin', skin); localStorage.setItem('kd_mode', mode);
    if (skin === 'now') { delete doc.dataset.skin; }
    else {
      doc.dataset.skin = skin;
      let site; try { site = JSON.parse(localStorage.getItem('kis_web_v1')).theme; } catch {}
      const want = mode !== 'auto' ? mode : site === 'dark' || site === 'light' ? site : dark.matches ? 'dark' : 'light';
      if (doc.dataset.theme !== want) doc.dataset.theme = want;
    }
    const meta = document.querySelector('meta[name=theme-color]');
    if (meta && skin !== 'now') requestAnimationFrame(() => { meta.content = getComputedStyle(document.body).backgroundColor; });
  }
  apply(); dark.addEventListener('change', apply);
  // The app writes data-theme itself on every redraw; put ours back.
  new MutationObserver(() => apply()).observe(doc, { attributes: true, attributeFilter: ['data-theme'] });
  doc.style.setProperty('--job', localStorage.getItem('kd_job') || '#3A6EA5'); // kept, so every page has it from the start

  const reduce = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  // A spring with one soft overshoot, the shape of the iPhone's own menus.
  const SPRING = 'linear(0, .009, .037, .083, .146, .224, .314, .412, .514, .616, .714, .804, .884, .951, 1.004, 1.043, 1.069, 1.082, 1.084, 1.077, 1.064, 1.047, 1.028, 1.011, .997, .987, .981, .979, .981, .985, .99, .996, 1)';
  const spring = CSS.supports('animation-timing-function', SPRING) ? SPRING : 'cubic-bezier(.3,1.3,.5,1)';

  let tap = null; // what was pressed last, so whatever opens can grow out of it
  const WINDOWS = '.scrim, .editor, .story, .signin';
  const PRESS = '.btn, .chip, .round-btn, .icon-btn, .history-tool, .nav .add, .now, .days button, .places button, .seg button, .pill';
  let pressed = null;
  addEventListener('pointerdown', e => {
    const b = e.target.closest?.('button, a, [role=button]');
    if (!b) return;
    tap = { el: b, rect: b.getBoundingClientRect(), t: Date.now(), colour: colourOf(b), had: INLINE.filter(s => document.querySelector(s)) };
    pressed = b.matches(PRESS) && !b.disabled && doc.dataset.skin ? b : null;
    if (pressed) { const r = tap.rect; pressed.style.setProperty('--px', e.clientX - r.left + 'px'); pressed.style.setProperty('--py', e.clientY - r.top + 'px'); pressed.classList.add('kd-press'); }
  }, true);
  const release = () => { pressed?.classList.remove('kd-press'); pressed = null; };
  addEventListener('pointerup', release, true); addEventListener('pointercancel', release, true);

  const from = (r, el) => { const s = el.getBoundingClientRect(); return { transform: `translate(${r.left - s.left}px, ${r.top - s.top}px) scale(${r.width / s.width}, ${r.height / s.height})` }; };
  function place(el, r) {
    const vw = innerWidth, vh = visualViewport?.height || innerHeight, w = Math.min(330, vw - 24);
    const left = Math.min(Math.max(12, r.left + r.width / 2 < vw / 2 ? r.left : r.right - w), vw - 12 - w);
    Object.assign(el.style, { left: left + 'px', width: w + 'px', top: 'auto', bottom: 'auto', maxHeight: vh - 24 + 'px' });
    const h = el.offsetHeight, top = r.bottom + 8 + h < vh - 12 ? r.bottom + 8 : Math.max(12, r.top - 8 - h);
    el.style.top = top + 'px';
  }
  const fresh = () => !!(doc.dataset.skin && tap && Date.now() - tap.t < 1500);
  const contents = (el, delay) => [...el.children].forEach(c => c.animate([{ opacity: 0, filter: 'blur(8px)' }, { opacity: 0, filter: 'blur(8px)', offset: delay }, { opacity: 1, filter: 'blur(0)' }], { duration: 340, easing: 'ease-out' }));
  const colourOf = el => { const c = getComputedStyle(el).backgroundColor; return c === 'rgba(0, 0, 0, 0)' ? 'var(--surface)' : c; };
  // A panel (menu, sheet, card) starts as the pressed element and springs to its place.
  function grow(el, r) {
    el.getAnimations().forEach(a => a.cancel()); // the site's own entrance
    el.style.transformOrigin = '0 0';
    if (reduce()) return;
    el.animate([{ ...from(r, el), borderRadius: '99px', opacity: .5 }, { opacity: 1, offset: .25 }, { transform: 'none', opacity: 1 }], { duration: 460, easing: spring });
    contents(el, .15);
  }
  // A full screen (new shift, summary) opens out of the element like a window, so its content is never squashed.
  function hole(r, el) { const s = el.getBoundingClientRect(); return `inset(${r.top - s.top}px ${s.right - r.right}px ${s.bottom - r.bottom}px ${r.left - s.left}px round ${Math.min(r.height / 2, 30)}px)`; }
  function unfold(el) {
    const r = tap.rect; el._kd = r; el._kdColour = tap.colour;
    el.getAnimations().forEach(a => a.cancel());
    if (reduce()) return;
    el.animate([{ clipPath: hole(r, el) }, { clipPath: 'inset(0px 0px 0px 0px round 0px)' }], { duration: 440, easing: 'cubic-bezier(.32,.72,0,1)' });
    contents(el, .2);
    const veil = document.createElement('div');
    veil.style.cssText = `position:fixed;inset:0;z-index:99;pointer-events:none;background:${tap.colour}`;
    el.append(veil);
    veil.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 260, easing: 'ease-out', fill: 'forwards' }).onfinish = () => veil.remove();
  }
  function open(node) {
    if (!fresh()) return;
    if (!node.classList.contains('scrim')) return unfold(node);
    const el = node.querySelector('.sheet');
    if (!el) return;
    // Small choice sheets become glass menus beside their button; anything with typing stays a sheet.
    if (!el.matches('.popover, .ios-alert') && !el.querySelector('input, textarea') && el.offsetHeight < innerHeight * .62) {
      node.classList.add('pop'); el.classList.add('popover'); place(el, tap.rect);
    }
    node._kd = tap.rect;
    grow(el, tap.rect);
  }
  // Closing: a copy flows back into the element it came from.
  function shut(node) {
    const r = node._kd;
    if (!r || reduce()) return;
    const ghost = node.cloneNode(true);
    ghost.dataset.kdGhost = '1'; ghost.inert = true; ghost.setAttribute('aria-hidden', 'true'); ghost.style.pointerEvents = 'none';
    for (const n of [ghost, ...ghost.querySelectorAll('[data-testid], [role], [aria-modal], [id]')]) for (const a of ['data-testid', 'role', 'aria-modal', 'id']) n.removeAttribute(a);
    document.body.append(ghost);
    ghost.getAnimations({ subtree: true }).forEach(a => a.cancel());
    const sheet = ghost.classList.contains('scrim');
    if (sheet) ghost.style.background = 'transparent';
    const el = sheet ? ghost.querySelector('.sheet') : ghost;
    const end = sheet ? [{ transform: 'none', opacity: 1 }, { ...from(r, el), borderRadius: '99px', opacity: 0 }]
      : [{ clipPath: 'inset(0px 0px 0px 0px round 0px)', opacity: 1 }, { opacity: 1, offset: .7 }, { clipPath: hole(r, el), opacity: 0 }];
    if (sheet) el.style.transformOrigin = '0 0';
    const a = el.animate(end, { duration: sheet ? 240 : 320, easing: 'cubic-bezier(.4,0,.2,1)', fill: 'forwards' });
    a.onfinish = a.oncancel = () => ghost.remove();
  }
  // Things that appear inside the page itself grow from what was pressed, too.
  const INLINE = ['[data-testid=live-card]', '[data-testid=live-start]', '[data-testid=history-search-input]', '[data-testid=selection-bar]'];
  function inline() {
    for (const s of INLINE) {
      const el = document.querySelector(s);
      if (el && fresh() && !tap.had.includes(s)) { tap.had.push(s); grow(el, tap.rect); }
    }
  }
  function tint() {
    const bar = [...document.querySelectorAll('[data-testid=home-hero] .progress span')].sort((a, b) => b.offsetWidth - a.offsetWidth)[0];
    if (!bar) return;
    const job = getComputedStyle(bar).backgroundColor; localStorage.setItem('kd_job', job); doc.style.setProperty('--job', job);
  }

  document.addEventListener('DOMContentLoaded', () => {
    apply();
    new MutationObserver(list => {
      for (const m of list) {
        m.addedNodes.forEach(n => n.matches?.(WINDOWS) && !n.dataset.kdGhost && open(n));
        m.removedNodes.forEach(n => n.matches?.(WINDOWS) && !n.dataset.kdGhost && shut(n));
      }
    }).observe(document.body, { childList: true });
    new MutationObserver(() => { tint(); inline(); }).observe(document.getElementById('page'), { childList: true, subtree: true });
    tint();

    const b = document.createElement('button'); b.className = 'kd-tab'; b.textContent = 'עיצוב'; document.body.append(b);
    b.onclick = () => window.KisUi.actionSheet('איזה עיצוב?', [
      ...Object.entries(names).map(([k, label]) => ({ label: (k === skin ? '✓ ' : '') + label, testid: 'kd-' + k, onClick: () => { skin = k; apply(); window.Kis.go('home'); } })),
      ...[['auto', 'בהיר/כהה לפי הטלפון'], ['light', 'בהיר'], ['dark', 'כהה']].map(([k, label]) => ({ label: (k === mode ? '✓ ' : '') + label, testid: 'kd-mode-' + k, onClick: () => { mode = k; apply(); } })),
    ], 'kd-menu', b);
  });
})();
