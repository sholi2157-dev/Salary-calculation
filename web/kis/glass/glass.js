// Liquid glass for floating controls, and a bottom bar with a drop that follows the finger.
// The optics are the ones that were chosen on a real iPhone. The engine itself is liquid-glass.js, used as it is.
import { createGlass } from './liquid-glass.js';
import { spring, clamp } from './spring.js';

const span = (cls) => { const s = document.createElement('span'); s.className = cls; s.setAttribute('aria-hidden', 'true'); return s; };

/** Picture under the glass, known in advance: { stage: the fixed element that shows it, image: its address, size: 'stretch' | 'cover' }. */
function copyBackdrop(host, skin, { stage, image, size = 'cover' }) {
  let natural = null;
  const place = () => {
    const r = host.getBoundingClientRect(), s = stage.getBoundingClientRect(); let w = s.width, h = s.height, x = s.left, y = s.top;
    if (size === 'cover' && natural) { const k = Math.max(s.width / natural.w, s.height / natural.h); w = natural.w * k; h = natural.h * k; x += (s.width - w) / 2; y += (s.height - h) / 2; }
    Object.assign(skin.style, { backgroundImage: `url("${image}")`, backgroundRepeat: 'no-repeat', backgroundSize: `${w}px ${h}px`, backgroundPosition: `${x - r.left}px ${y - r.top}px` });
  };
  if (size === 'cover') { const i = new Image(); i.onload = () => { natural = { w: i.naturalWidth, h: i.naturalHeight }; place(); }; i.src = image; }
  place(); return place;
}

/**
 * Glass on one floating element. Without backdrop: on an iPhone this is frosted glass with a lit edge, in Chrome it also bends.
 * With backdrop: the light really bends everywhere, because the glass holds its own copy of the picture.
 */
export function glass(host, { backdrop, optics = {} } = {}) {
  const skin = span('lg-skin'), tint = span('lg-tint'); host.prepend(skin, tint); host.dataset.glass = 'on';
  const radius = () => Math.min(parseFloat(getComputedStyle(host).borderTopLeftRadius) || 0, host.offsetHeight / 2);
  const place = backdrop && copyBackdrop(host, skin, backdrop);
  const g = createGlass(skin, backdrop
    ? { fit: true, radius: radius(), refraction: 26, bezel: .5, curvature: 4, chroma: .12, blur: 1.5, specular: .55, ...optics }
    : { mode: 'backdrop', fit: true, radius: radius(), refraction: 20, bezel: .4, chroma: 0, specular: .5, fallback: 'blur(16px) saturate(1.8)', ...optics });
  const again = () => { place?.(); g.update({ radius: radius() }); };
  const ro = new ResizeObserver(again); ro.observe(host); addEventListener('resize', again);
  return { refresh: again, destroy() { ro.disconnect(); removeEventListener('resize', again); g.destroy(); skin.remove(); tint.remove(); host.dataset.glass = ''; } };
}

/**
 * <nav class="lg-bar" data-glass aria-label="…"><div class="lg-row"><a href="…" aria-current="page">…</a>…</div></nav>
 * Links or buttons. Tap works as usual; sliding a finger along the bar chooses the one it is lifted on.
 * The chosen one is the item with aria-current, so a router only has to keep that attribute right.
 */
export function glassBar(nav, { backdrop, onSelect } = {}) {
  const row = nav.querySelector('.lg-row'), lens = span('lg-lens'), base = glass(nav, { backdrop }), gone = new AbortController(), on = { signal: gone.signal };
  row.before(lens); row.classList.add('lg-live');
  const items = () => [...row.children], current = () => row.querySelector('[aria-current]') ?? row.children[0];
  const bend = createGlass(row, { hidden: true, refraction: 0, bezel: .8, curvature: 3, chroma: 0, specular: 0 });
  const at = { x: 0, w: 0, p: 0, v: 0 }; let slide = null, slid = -1e9; // no slide yet: a tap in the first moments after load is still a tap
  function draw() { // the drop bends the button's own words while it moves or is pressed
    const pull = Math.min(16, Math.abs(at.v) * .014), W = row.offsetWidth, H = row.offsetHeight; if (!W) return;
    const w = Math.round((at.w + 10 * at.p + pull) / 4) * 4, x = clamp(at.x + at.w / 2 - w / 2, 0, Math.max(0, W - w));
    Object.assign(lens.style, { width: `${w}px`, height: `${H}px`, transform: `translate(${x + row.offsetLeft}px, ${row.offsetTop}px)` });
    bend.update({ hidden: false, x, y: 0, width: w, height: H, radius: H / 2, refraction: 8 * clamp(at.p + Math.abs(at.v) / 700, 0, 1) });
  }
  const xs = spring(0, (x, v) => { at.x = x; at.v = v; draw(); }, { response: .36, ratio: .78 });
  const ps = spring(0, (p) => { at.p = p; draw(); }, { response: .24, ratio: .8, rest: .01 });
  const paint = (b) => { for (const x of items()) x.classList.toggle('lg-on', x === b); };
  function settle(b = current(), jump = false) { if (!b) return; paint(b); at.w = b.offsetWidth; jump ? xs.set(b.offsetLeft) : xs.to(b.offsetLeft); }
  const under = (x) => { const far = (n) => { const r = n.getBoundingClientRect(); return Math.abs(r.left + r.width / 2 - x); }; return items().reduce((a, b) => far(b) < far(a) ? b : a); };

  row.addEventListener('click', (e) => { // the browser's own click at the end of a slide is not a tap
    if (e.isTrusted && performance.now() - slid < 350) { e.preventDefault(); e.stopPropagation(); }
  }, { capture: true, ...on });
  row.addEventListener('click', (e) => {
    const b = items().find((x) => x.contains(e.target)); if (!b || e.metaKey || e.ctrlKey || e.shiftKey) return;
    if (b.tagName === 'BUTTON') { for (const x of items()) x.toggleAttribute('aria-current', false); b.setAttribute('aria-current', 'page'); }
    settle(b); onSelect?.(b);
  }, on);
  row.addEventListener('dragstart', (e) => e.preventDefault(), on);
  row.addEventListener('pointerdown', (e) => { if (slide || e.button) return; ps.to(1); slide = { id: e.pointerId, x0: e.clientX, on: false, over: null }; }, on);
  row.addEventListener('pointermove', (e) => {
    if (e.pointerId !== slide?.id) return;
    if (!slide.on) { if (Math.abs(e.clientX - slide.x0) < 6) return; slide.on = true; row.setPointerCapture(e.pointerId); }
    slide.over = under(e.clientX); paint(slide.over); xs.to(clamp(e.clientX - row.getBoundingClientRect().left - at.w / 2, 0, row.offsetWidth - at.w));
  }, on);
  for (const type of ['pointerup', 'pointercancel']) addEventListener(type, (e) => {
    if (e.pointerId !== slide?.id) return;
    const d = slide; slide = null; ps.to(0); if (!d.on) return; slid = performance.now();
    type === 'pointerup' && d.over !== current() ? d.over.click() : settle();
  }, on);
  const mo = new MutationObserver(() => { if (!slide) settle(); }); mo.observe(row, { attributes: true, attributeFilter: ['aria-current'], subtree: true, childList: true });
  const ro = new ResizeObserver(() => settle(undefined, true)); ro.observe(row);
  addEventListener('pageshow', (e) => { if (e.persisted) settle(undefined, true); }, on); // came back from the page the link opened
  settle(undefined, true);
  return { refresh() { base.refresh(); settle(undefined, true); }, destroy() { gone.abort(); mo.disconnect(); ro.disconnect(); xs.stop(); ps.stop(); bend.destroy(); lens.remove(); row.classList.remove('lg-live'); base.destroy(); } };
}
