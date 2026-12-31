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

  let tap = null; // what was pressed last, so a menu can grow out of it
  const PRESS = '.btn, .chip, .round-btn, .icon-btn, .history-tool, .nav .add, .now, .days button, .places button, .seg button, .pill';
  let pressed = null;
  addEventListener('pointerdown', e => {
    const b = e.target.closest?.('button, a, [role=button]');
    if (!b) return;
    tap = { el: b, rect: b.getBoundingClientRect(), t: Date.now() };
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
  function open(scrim) {
    const el = scrim.querySelector('.sheet');
    if (!el || !doc.dataset.skin || !tap || Date.now() - tap.t > 700) return;
    const r = tap.rect;
    // Small choice sheets become glass menus beside their button; anything with typing stays a sheet.
    if (!el.matches('.popover, .ios-alert') && !el.querySelector('input, textarea') && el.offsetHeight < innerHeight * .62) {
      scrim.classList.add('pop'); el.classList.add('popover'); place(el, r);
    }
    if (!el.classList.contains('popover')) return;
    scrim._kd = r;
    el.getAnimations().forEach(a => a.cancel());
    el.style.transformOrigin = '0 0';
    if (reduce()) return;
    el.animate([{ ...from(r, el), borderRadius: '99px', opacity: .5 }, { opacity: 1, offset: .25 }, { transform: 'none', opacity: 1 }], { duration: 460, easing: spring });
    [...el.children].forEach(c => c.animate([{ opacity: 0, filter: 'blur(8px)' }, { opacity: 0, filter: 'blur(8px)', offset: .15 }, { opacity: 1, filter: 'blur(0)' }], { duration: 300, easing: 'ease-out' }));
  }
  // Closing: a copy of the menu flows back into its button.
  function shut(scrim) {
    const r = scrim._kd;
    if (!r || reduce() || scrim.dataset.kdGhost) return;
    scrim.dataset.kdGhost = '1'; scrim.inert = true; scrim.style.pointerEvents = 'none'; scrim.style.background = 'transparent';
    document.body.append(scrim);
    const el = scrim.querySelector('.sheet'); el.removeAttribute('data-testid');
    const a = el.animate([{ transform: 'none', opacity: 1 }, { ...from(r, el), borderRadius: '99px', opacity: 0 }], { duration: 240, easing: 'cubic-bezier(.4,0,.2,1)', fill: 'forwards' });
    a.onfinish = a.oncancel = () => scrim.remove();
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
        m.addedNodes.forEach(n => n.classList?.contains('scrim') && !n.dataset.kdGhost && open(n));
        m.removedNodes.forEach(n => n.classList?.contains('scrim') && shut(n));
      }
    }).observe(document.body, { childList: true });
    new MutationObserver(tint).observe(document.getElementById('page'), { childList: true, subtree: true });
    tint();

    const b = document.createElement('button'); b.className = 'kd-tab'; b.textContent = 'עיצוב'; document.body.append(b);
    b.onclick = () => window.KisUi.actionSheet('איזה עיצוב?', [
      ...Object.entries(names).map(([k, label]) => ({ label: (k === skin ? '✓ ' : '') + label, testid: 'kd-' + k, onClick: () => { skin = k; apply(); window.Kis.go('home'); } })),
      ...[['auto', 'בהיר/כהה לפי הטלפון'], ['light', 'בהיר'], ['dark', 'כהה']].map(([k, label]) => ({ label: (k === mode ? '✓ ' : '') + label, testid: 'kd-mode-' + k, onClick: () => { mode = k; apply(); } })),
    ], 'kd-menu', b);
  });
})();
