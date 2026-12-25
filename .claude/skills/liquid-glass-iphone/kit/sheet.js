// A sheet from the bottom that follows the finger, can be caught in mid-air and thrown closed. Solid, not glass.
import { spring, speedometer, coast, rubber, clamp } from './spring.js';

/**
 * <section class="lg-sheet" hidden aria-label="…"><div class="lg-grab"></div>…</section>, a direct child of <body>.
 * Put long content in an element with data-scroll: there the finger scrolls, and the rest of the sheet is dragged.
 */
export function bottomSheet(sheet, { onClose } = {}) {
  const root = document.documentElement, vv = window.visualViewport, scrim = document.createElement('div'), probe = document.createElement('div');
  scrim.className = 'lg-scrim'; scrim.hidden = true; probe.style.cssText = 'position:fixed;bottom:0;width:0;height:0'; sheet.before(scrim, probe);
  sheet.setAttribute('role', 'dialog'); sheet.setAttribute('aria-modal', 'true'); sheet.tabIndex = -1;
  let h = 1, kb = 0, drag = null, back = null, made = [], ready = false; // ready: placed below the screen, so resting there means closed
  const hide = () => { ready = false; sheet.hidden = scrim.hidden = true; root.classList.remove('lg-locked'); for (const n of made) n.inert = false; made = []; back?.focus?.({ preventScroll: true }); back = null; onClose?.(); };
  const s = spring(0, (y) => {
    sheet.style.transform = `translate3d(0, ${y - kb}px, 0)`; scrim.style.opacity = clamp(1 - y / h, 0, 1) * .4;
    if (y >= h && s.target >= h && !drag && !s.moving && ready) hide();
  }, { response: .3, ratio: 1 });
  function open() {
    if (sheet.hidden) {
      back = document.activeElement; sheet.hidden = scrim.hidden = false; root.classList.add('lg-locked');
      made = [...document.body.children].filter((n) => n !== sheet && n !== scrim && !n.inert && !/^(SCRIPT|STYLE)$/.test(n.tagName)); for (const n of made) n.inert = true;
      h = sheet.offsetHeight; s.set(h); ready = true; sheet.focus({ preventScroll: true });
    }
    s.to(0);
  }
  function close(speed, damping) { if (sheet.hidden) return; if (sheet.contains(document.activeElement)) document.activeElement.blur(); s.to(h, speed, damping); }
  scrim.addEventListener('click', () => close());
  sheet.addEventListener('click', (e) => { if (e.target.closest('[data-close]')) close(); });
  sheet.addEventListener('keydown', (e) => { if (e.key === 'Escape') close(); });
  sheet.addEventListener('pointerdown', (e) => {
    if (drag || e.button || e.target.closest('[data-scroll]')) return;
    const caught = s.moving && s.value > 8 && s.value < h - 8; if (s.moving) s.stop();
    drag = { id: e.pointerId, y0: e.clientY, from: s.value, on: caught, speed: speedometer() }; if (caught) sheet.setPointerCapture(e.pointerId);
  });
  sheet.addEventListener('pointermove', (e) => {
    if (e.pointerId !== drag?.id) return;
    if (!drag.on) { if (Math.abs(e.clientY - drag.y0) < 6) return; drag.on = true; drag.y0 += 6 * Math.sign(e.clientY - drag.y0); sheet.setPointerCapture(e.pointerId); }
    const y = drag.from + e.clientY - drag.y0; drag.speed.add(e.clientY); s.set(y < 0 ? -rubber(-y, h) : Math.min(y, h));
  });
  const up = (e) => {
    if (e.pointerId !== drag?.id) return;
    const d = drag, v = d.on ? d.speed.read() : 0; drag = null;
    if (!d.on) { if (s.value > 0) s.to(s.value > h / 2 ? h : 0); return; }
    // a quick flick closes from anywhere; otherwise it goes where the movement was heading
    e.type === 'pointerup' && (v > 500 || (v > -200 && coast(s.value, v) > h / 2)) ? close(v, 1) : s.to(0, v, .82);
  };
  sheet.addEventListener('pointerup', up); sheet.addEventListener('pointercancel', up);
  const fit = () => { // the keyboard: lift by what it really hides, never by a guessed height
    kb = vv ? Math.max(0, probe.getBoundingClientRect().bottom - (vv.offsetTop + vv.height)) : 0;
    if (!sheet.hidden && !drag) sheet.style.transform = `translate3d(0, ${s.value - kb}px, 0)`;
  };
  vv?.addEventListener('resize', fit); vv?.addEventListener('scroll', fit);
  return { open, close: () => close(), get isOpen() { return !sheet.hidden; } };
}
