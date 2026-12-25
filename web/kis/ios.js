// iPhone only (html.ios): the native touches CSS can't do. A sheet follows the finger down from its top (or from
// anywhere once its content is scrolled to the top) and closes past a third of its height or on a quick flick,
// exactly like a tap outside it. A switch gives the system tick when it flips (KisUi.haptic, "רטט במגע" respected).
const ios = document.documentElement.classList.contains('ios');

function dragToClose(sheet) {
  let y0 = 0, t0 = 0, dy = 0, on = false, last = [0, 0];
  sheet.addEventListener('touchstart', e => {
    if (e.touches.length !== 1 || e.target.closest('input, textarea, select, [data-no-drag]')) return;
    const top = e.touches[0].clientY - sheet.getBoundingClientRect().top < 56;
    if (!top && sheet.scrollTop > 0) return;
    y0 = e.touches[0].clientY; t0 = performance.now(); dy = 0; on = 'maybe'; last = [y0, t0];
  }, { passive: true });
  sheet.addEventListener('touchmove', e => {
    if (!on) return;
    const y = e.touches[0].clientY; dy = y - y0;
    if (on === 'maybe') { if (Math.abs(dy) < 8) return; if (dy < 0 || sheet.scrollTop > 0) { on = false; return; } on = true; sheet.classList.add('ios-drag'); }
    e.preventDefault(); last = [y, performance.now()];
    sheet.style.transform = `translateY(${Math.max(0, dy)}px)`;
  }, { passive: false });
  const end = () => {
    if (on !== true) { on = false; return; }
    on = false; sheet.classList.remove('ios-drag');
    const speed = (last[0] - y0) / Math.max(16, last[1] - t0) * 1000; // px per second over the whole drag
    if (dy > sheet.offsetHeight / 3 || (dy > 40 && speed > 700)) {
      sheet.classList.add('ios-back'); sheet.style.transform = 'translateY(100%)';
      const scrim = sheet.parentElement; setTimeout(() => scrim?.isConnected && scrim.dispatchEvent(new MouseEvent('click', { bubbles: true })), 260);
    } else { sheet.classList.add('ios-back'); sheet.style.transform = ''; setTimeout(() => sheet.classList.remove('ios-back'), 460); }
  };
  sheet.addEventListener('touchend', end); sheet.addEventListener('touchcancel', end);
}

if (ios) {
  new MutationObserver(list => { for (const m of list) for (const n of m.addedNodes) if (n.classList?.contains('scrim')) { const s = n.querySelector(':scope > .sheet'); if (s && !s.classList.contains('popover') && !s.classList.contains('ios-alert')) dragToClose(s); } })
    .observe(document.body, { childList: true });
  document.addEventListener('click', e => { if (e.isTrusted && e.target.closest?.('.switch')) window.KisUi?.haptic?.('tick'); }, true);
  // Large title: once the page's own title scrolls under the top edge, a small copy of it shows there (as in iOS).
  const bar = document.querySelector('.header-bar'), page = document.getElementById('page');
  if (bar && page && 'IntersectionObserver' in window) {
    bar.innerHTML = '<span class="hb-title"></span>'; const label = bar.firstChild; let io = null, seen = null;
    const watch = () => {
      const h = page.querySelector('h1'); if (h === seen) return; seen = h; io?.disconnect();
      label.textContent = h?.textContent.trim() || ''; if (!h) { document.documentElement.classList.remove('ios-scrolled'); return; }
      io = new IntersectionObserver(([en]) => document.documentElement.classList.toggle('ios-scrolled', !en.isIntersecting && en.boundingClientRect.top < 60), { rootMargin: '-56px 0px 0px 0px' });
      io.observe(h);
    };
    new MutationObserver(watch).observe(page, { childList: true, subtree: true }); watch();
  }
}
