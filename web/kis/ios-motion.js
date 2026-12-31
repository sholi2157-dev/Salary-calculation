/*
 * iPhone only (html.ios): whatever a press opens grows out of the pressed button, as menus do on iOS, and flows back into it.
 * It only watches: the screens open and close exactly as before, and without it they still do. browser-tests/ios-motion.cjs
 * presses every button and checks this.
 */
(function () {
  const doc = document.documentElement;
  if (!doc.classList.contains('ios')) return;
  const reduce = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  // A spring with one soft overshoot, the shape of the iPhone's own menus.
  const SPRING = 'linear(0, .009, .037, .083, .146, .224, .314, .412, .514, .616, .714, .804, .884, .951, 1.004, 1.043, 1.069, 1.082, 1.084, 1.077, 1.064, 1.047, 1.028, 1.011, .997, .987, .981, .979, .981, .985, .99, .996, 1)';
  const spring = CSS.supports('animation-timing-function', SPRING) ? SPRING : 'cubic-bezier(.3,1.3,.5,1)';

  const WINDOWS = '.scrim, .editor, .story, .signin';
  const PRESS = '.btn, .chip, .round-btn, .icon-btn, .history-tool, .nav .add, .now, .days button, .places button, .seg button, .pill';
  const buttonOf = e => e.target.closest?.('button, a, [role=button]');
  const record = el => ({ el, rect: el.getBoundingClientRect(), t: Date.now(), had: Object.keys(INLINE).filter(s => document.querySelector(s)) });

  // [tap]: the button whose click is being handled. Only what that click opens grows out of it, so something that shows up
  // later by itself (a loaded message, a page that was entered) never moves. [hold]: the row under a long press.
  let tap = null, hold = null, pressed = null, openedAt = 0, at = [0, 0];
  addEventListener('pointerdown', e => {
    const b = buttonOf(e); hold = b ? record(b) : null;
    pressed = b && b.matches(PRESS) && !b.disabled ? b : null;
    if (pressed) { const r = hold.rect; pressed.style.setProperty('--px', e.clientX - r.left + 'px'); pressed.style.setProperty('--py', e.clientY - r.top + 'px'); pressed.classList.add('ios-press'); }
  }, true);
  const release = () => { pressed?.classList.remove('ios-press'); pressed = null; };
  addEventListener('pointerup', release, true); addEventListener('pointercancel', release, true);
  addEventListener('click', e => {
    // A quick second tap must not land on whatever has just slid under the finger (the save button opens where + was).
    if (e.isTrusted && e.detail > 0 && Date.now() - openedAt < 300 && Math.hypot(e.clientX - at[0], e.clientY - at[1]) < 30) { e.preventDefault(); e.stopImmediatePropagation(); return; }
    const b = buttonOf(e), o = tap = b ? record(b) : null; at = [e.clientX, e.clientY];
    if (o) { o.live = true; setTimeout(() => { o.live = false; }); } // while the click is handled, however slow the phone is
  }, true);
  const fresh = (o = tap, ms = 300) => !!(o && (o.live || Date.now() - o.t < ms));

  // Where a window came from, as the screen is now. The page may have been redrawn, scrolled, or the row deleted.
  function home(o) {
    let el = o.el;
    if (!el.isConnected) {
      const key = ['data-testid', 'data-id', 'data-act', 'data-a'].filter(k => el.hasAttribute(k)).map(k => `[${k}="${CSS.escape(el.getAttribute(k))}"]`).join('');
      el = key ? document.querySelector(key) : null;
    }
    const r = el?.getBoundingClientRect();
    return r && r.width && r.height && r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth ? r : null;
  }
  const from = (r, el) => { const s = el.getBoundingClientRect(); return { transform: `translate(${r.left - s.left}px, ${r.top - s.top}px) scale(${r.width / s.width}, ${r.height / s.height})` }; };

  // A menu sits under its button, or above it when there is more room there. It is held at that edge, so it can grow while
  // it is open and scrolls inside before it would leave the screen.
  function place(el, r) {
    const vw = innerWidth, vh = visualViewport?.height || innerHeight, w = Math.min(330, vw - 24), roof = parseFloat(getComputedStyle(document.getElementById('page')).paddingTop) || 12;
    const left = Math.min(Math.max(12, r.left + r.width / 2 < vw / 2 ? r.left : r.right - w), vw - 12 - w);
    Object.assign(el.style, { left: left + 'px', width: w + 'px', right: 'auto', top: 'auto', bottom: 'auto', maxHeight: 'none' });
    const h = el.offsetHeight, below = vh - r.bottom - 20, above = r.top - 8 - roof;
    if (h <= below || (h > above && below >= above && below > 260)) Object.assign(el.style, { top: r.bottom + 8 + 'px', maxHeight: below + 'px' });
    else if (h <= above || above > 260) Object.assign(el.style, { bottom: innerHeight - r.top + 8 + 'px', maxHeight: above + 'px' });
    else Object.assign(el.style, { top: roof + 'px', maxHeight: vh - roof - 12 + 'px' });
  }
  // A panel (menu, sheet, card) starts as the pressed element and springs to its place.
  function grow(el, r) {
    const wide = el.matches('.sheet:not(.popover):not(.ios-alert)'); // a sheet fills the width: an overshoot would push it off the screen
    el.getAnimations().forEach(a => a.cancel()); // the site's own entrance
    if (reduce()) return;
    el.style.transformOrigin = '0 0';
    el.animate([{ ...from(r, el), borderRadius: '99px', opacity: .5 }, { opacity: 1, offset: .25 }, { transform: 'none', opacity: 1 }], { duration: wide ? 420 : 460, easing: wide ? 'cubic-bezier(.32,.72,0,1)' : spring });
    [...el.children].forEach(c => c.animate([{ opacity: 0 }, { opacity: 0, offset: .15 }, { opacity: 1 }], { duration: 300, easing: 'ease-out' }));
  }
  // A full screen (new shift, summary) moves the same way as a menu, only without the overshoot (it would show its edges).
  function unfold(el, r) {
    el.getAnimations().forEach(a => a.cancel());
    if (reduce()) return;
    el.style.transformOrigin = '0 0';
    el.animate([{ ...from(r, el), borderRadius: '99px', opacity: 0 }, { opacity: 1, offset: .3 }, { transform: 'none', borderRadius: '0px', opacity: 1 }], { duration: 420, easing: 'cubic-bezier(.32,.72,0,1)' });
  }
  // Only lists to pick from become a glass menu beside their button. The rest keep their place at the bottom.
  const MENUS = '[data-testid=notifications-sheet], [data-testid=places-sheet], [data-testid=reports-sheet], [data-testid=pay-prompt], [data-testid=recaps-sheet], [data-testid=action-sheet]';
  function open(node) {
    if (!fresh()) return;
    openedAt = Date.now(); node._from = tap;
    if (!node.classList.contains('scrim')) return unfold(node, tap.rect);
    const el = node.querySelector('.sheet');
    if (!el) return;
    if (el.matches(MENUS) && !el.matches('.popover') && !el.querySelector('input, textarea')) { node.classList.add('pop'); el.classList.add('popover'); }
    if (el.matches('.popover')) { place(el, tap.rect); el.dataset.noDrag = '1'; } // a menu is not dragged closed like a sheet
    grow(el, tap.rect);
  }

  // Closing: a copy flows back into the element it came from. Scrolling and typed text are not part of a copy, so they are kept.
  const scrolled = new WeakMap();
  addEventListener('scroll', e => { if (e.target.nodeType === 1) scrolled.set(e.target, [e.target.scrollLeft, e.target.scrollTop]); }, { capture: true, passive: true });
  function copyOf(node) {
    const ghost = node.cloneNode(true), a = [node, ...node.querySelectorAll('*')], b = [ghost, ...ghost.querySelectorAll('*')];
    ghost.dataset.iosGhost = '1'; ghost.inert = true; ghost.setAttribute('aria-hidden', 'true'); ghost.style.pointerEvents = 'none';
    for (const n of b) for (const k of ['data-testid', 'role', 'aria-modal', 'id']) n.removeAttribute(k);
    document.body.append(ghost);
    ghost.getAnimations({ subtree: true }).forEach(x => x.cancel());
    a.forEach((n, i) => { if ('value' in n && 'value' in b[i] && n.type !== 'file' && b[i].value !== n.value) b[i].value = n.value; const at = scrolled.get(n); if (at) [b[i].scrollLeft, b[i].scrollTop] = at; });
    return ghost;
  }
  function shut(node) {
    openedAt = 0; // closed: the next press is a new one
    if (!node._from || reduce()) return;
    const sheet = node.classList.contains('scrim'), was = sheet ? node.querySelector('.sheet') : node;
    if (!was || was.style.transform) return; // pulled down by a finger: it is already off the screen
    const r = home(node._from), ghost = copyOf(node), el = sheet ? ghost.querySelector('.sheet') : ghost;
    if (sheet) ghost.style.background = 'transparent';
    el.style.transformOrigin = r ? '0 0' : '50% 50%';
    const small = el.matches('.popover, .ios-alert');
    const end = r ? { ...from(r, el), borderRadius: '99px', opacity: 0 } : small ? { transform: 'scale(.9)', opacity: 0 } : { transform: 'translateY(100%)', opacity: 1 };
    const a = el.animate([{ transform: 'none', opacity: 1 }, end], { duration: sheet ? 240 : 300, easing: 'cubic-bezier(.4,0,.2,1)', fill: 'forwards' });
    a.onfinish = a.oncancel = () => ghost.remove();
    setTimeout(() => ghost.remove(), 700); // whatever happens, a copy never stays
  }
  // Things that appear inside the page itself grow only after the button that opens them.
  const INLINE = { '[data-testid=live-card]': '[data-testid=live-go], [data-testid=live-start]',
    '[data-testid=history-search-input]': '[data-testid=history-search]', '[data-testid=selection-bar]': '[data-testid^=shift-]' };
  function inline() {
    for (const [s, opener] of Object.entries(INLINE)) {
      const o = s.includes('selection-bar') ? hold : tap;
      if (!fresh(o, o === hold ? 1500 : 300) || !o.el.matches(opener) || o.had.includes(s)) continue;
      const el = document.querySelector(s); if (el) { o.had.push(s); grow(el, o.rect); }
    }
  }
  new MutationObserver(list => {
    for (const m of list) {
      m.addedNodes.forEach(n => n.matches?.(WINDOWS) && !n.dataset.iosGhost && open(n));
      m.removedNodes.forEach(n => n.matches?.(WINDOWS) && !n.dataset.iosGhost && shut(n));
    }
  }).observe(document.body, { childList: true });
  new MutationObserver(inline).observe(document.getElementById('page'), { childList: true, subtree: true });
})();
