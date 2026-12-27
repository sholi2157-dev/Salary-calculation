// iPhone only (html.ios): the native touches CSS can't do. A sheet follows the finger down from its top (or from
// anywhere once its content is scrolled to the top) and closes past a third of its height or on a quick flick,
// exactly like a tap outside it. A switch ticks when a finger flips it (KisUi.haptic, "רטט במגע" respected).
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


// Swipe a shift in History, as in iOS Mail: dragging it toward the right (the row's trailing side in Hebrew) uncovers
// "paid" and "delete"; each acts at once with the usual undo message. Not for team shifts or while choosing several.
function swipeRows() {
  const W = 168; let st = null, open = null;
  const entry = id => window.Kis?.store?.data.entries.find(x => String(x.id) === id);
  const settle = (o, to) => { o.row.style.transition = 'transform .32s cubic-bezier(.32, .72, 0, 1)'; o.row.style.transform = to ? `translateX(${to}px)` : '';
    if (!to) setTimeout(() => { if (open === o) return; o.layer.remove(); Object.assign(o.row.style, { transition: '', background: '', position: '', zIndex: '' }); }, 330); };
  const close = () => { if (open) { const o = open; open = null; settle(o, 0); } };
  const layerFor = row => {
    const e = entry(row.dataset.id), card = row.parentElement, layer = document.createElement('div');
    layer.className = 'swipe-acts'; layer.style.cssText = `top:${row.offsetTop}px;height:${row.offsetHeight}px`;
    layer.innerHTML = `<button data-sw="paid" class="${e.isPaid ? 'unpaid' : ''}">${e.isPaid ? 'לא שולם' : 'שולם'}</button><button data-sw="del">מחיקה</button>`;
    card.style.position = 'relative'; card.prepend(layer); Object.assign(row.style, { position: 'relative', zIndex: '1', background: 'var(--surface)' });
    layer.addEventListener('click', ev => {
      const b = ev.target.closest('[data-sw]'), x = entry(row.dataset.id); if (!b || !x) return; ev.stopPropagation(); const store = window.Kis.store, U = window.KisUi;
      if (b.dataset.sw === 'del') { const gone = store.deleteEntries([x.id]); U.haptic('warn'); U.toast('המשמרת נמחקה', 'ביטול', () => store.restoreEntries(gone)); }
      else { const was = x.isPaid; store.setPaid([x.id], !was); U.haptic('success'); U.toast(was ? 'סומן כלא שולם' : 'סומן כשולם', 'ביטול', () => store.setPaid([x.id], was)); }
      open = null;
    });
    return layer;
  };
  document.addEventListener('touchstart', e => {
    const row = e.target.closest?.('#page .week-card > .shift[data-id]');
    if (open && row !== open.row && !e.target.closest?.('.swipe-acts')) close();
    st = null;
    if (!row || e.touches.length !== 1 || document.querySelector('[data-testid=selection-bar]')) return;
    const x = entry(row.dataset.id); if (!x || x.isGroupShift) return;
    st = { row, x0: e.touches[0].clientX, y0: e.touches[0].clientY, on: false, base: open?.row === row ? W : 0, dx: 0 };
  }, { passive: true });
  document.addEventListener('touchmove', e => {
    if (!st) return;
    const dx = e.touches[0].clientX - st.x0, dy = e.touches[0].clientY - st.y0;
    if (!st.on) { if (Math.abs(dx) < 10 && Math.abs(dy) < 10) return; if (Math.abs(dy) > Math.abs(dx)) { st = null; return; }
      st.on = true; if (!open || open.row !== st.row) { close(); open = { row: st.row, layer: layerFor(st.row) }; } st.row.style.transition = 'none'; }
    e.preventDefault();
    let x = st.base + dx; if (x < 0) x = 0; if (x > W) x = W + (x - W) * .3;
    st.dx = x; st.row.style.transform = `translateX(${x}px)`;
  }, { passive: false });
  const end = () => { if (!st?.on) { st = null; return; } const o = open, x = st.dx; st = null; if (!o) return;
    if (x > W / 2) settle(o, W); else { open = null; settle(o, 0); } };
  document.addEventListener('touchend', end); document.addEventListener('touchcancel', end);
  // The tap that ends a swipe never opens the shift; a tap on an open row only closes it.
  document.addEventListener('click', e => { const row = e.target.closest?.('#page .week-card > .shift[data-id]'); if (row && open?.row === row) { e.stopPropagation(); e.preventDefault(); close(); } }, true);
}

if (ios) {
  swipeRows();
  new MutationObserver(list => { for (const m of list) for (const n of m.addedNodes) if (n.classList?.contains('scrim')) { const s = n.querySelector(':scope > .sheet'); if (s && !s.classList.contains('popover') && !s.classList.contains('ios-alert')) dragToClose(s); } })
    .observe(document.body, { childList: true });
  document.addEventListener('click', e => { if (e.isTrusted && e.target.closest?.('.switch')) window.KisUi?.haptic?.('tick'); }, true);
  // After the keyboard or a full-screen layer (editor, sheet) goes away, iOS can leave the page's viewport short or shifted,
  // so the fixed tab bar floats in the middle of the screen (owner, Dec 27 2026, home-screen app). Once things settle, if
  // the viewport is shorter than it has been or still offset, the page is re-laid out in one frame and its scroll kept.
  let tall = innerHeight, timer = 0;
  addEventListener('resize', () => { if (!document.activeElement?.matches?.('input, textarea, select')) tall = Math.max(tall, innerHeight); });
  addEventListener('orientationchange', () => { tall = 0; setTimeout(() => { tall = innerHeight; }, 600); });
  const revive = () => { clearTimeout(timer); timer = setTimeout(() => {
    if (document.activeElement?.matches?.('input, textarea, select') || document.querySelector('.editor')) return;
    const vv = window.visualViewport, short = tall - innerHeight > 4, moved = vv && vv.scale < 1.01 && (vv.offsetTop > 1 || innerHeight - vv.height > 4);
    if (!short && !moved) return;
    const x = scrollX, y = scrollY, root = document.documentElement;
    root.style.display = 'none'; void root.offsetHeight; root.style.display = ''; void root.offsetHeight;
    scrollTo(x, y); tall = Math.max(tall, innerHeight);
  }, 160); };
  document.addEventListener('focusout', e => { if (e.target.matches?.('input, textarea, select')) revive(); });
  new MutationObserver(list => { for (const m of list) for (const n of m.removedNodes) if (n.classList?.contains('editor') || n.classList?.contains('scrim')) return revive(); })
    .observe(document.body, { childList: true });
  window.visualViewport?.addEventListener('resize', () => { if (!document.activeElement?.matches?.('input, textarea, select')) revive(); });
  // Large title: once the page's own title scrolls under the top edge, a small copy of it shows there (as in iOS).
  const bar = document.querySelector('.header-bar'), page = document.getElementById('page');
  if (bar && page) {
    bar.innerHTML = '<span class="hb-title"></span>'; const label = bar.firstChild; let frame = 0;
    const probe = document.createElement('div'); probe.style.cssText = 'position:fixed;top:0;width:0;height:env(safe-area-inset-top);visibility:hidden;pointer-events:none'; probe.inert = true; probe.setAttribute('aria-hidden', 'true'); document.body.append(probe);
    const check = () => { frame = 0; const h = page.querySelector('h1'), top = probe.offsetHeight;
      if (h) label.textContent = h.textContent.trim();
      document.documentElement.classList.toggle('ios-under', scrollY > 4);
      document.documentElement.classList.toggle('ios-scrolled', !!h && scrollY > 8 && h.getBoundingClientRect().bottom < 44 + top); };
    addEventListener('scroll', () => { if (!frame) frame = requestAnimationFrame(check); }, { passive: true });
    new MutationObserver(() => { if (!frame) frame = requestAnimationFrame(check); }).observe(page, { childList: true }); check();
  }
}
