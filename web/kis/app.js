/* The 2.0 web shell: three pages (home, history, settings) with the floating pill navigation, the editor, details and messages. */
(function (root) {
'use strict';
const U = () => root.KisUi;
// The signed-in account's own copy (web/kis/account.js); the browser's existing data for the first account.
const browserStorage = root.KisStoreFactory.withSaveErrors(localStorage, error =>
  U().toast(error.message, 'הורדת גיבוי', () => root.KisSettings.downloadBackup(store), 'error'));
const storage = root.KisAccount.storageFor(browserStorage);
const store = root.KisStoreFactory.createStore(storage);
// Failed writes have already been reported. End the current DOM action without an uncaught error; other errors retain
// their normal diagnostics. Explicit catches (editor, import, sync) still receive the same error and keep their input.
root.addEventListener?.('error', e => { if (e.error?.storageFailure) e.preventDefault(); });
root.addEventListener?.('unhandledrejection', e => { if (e.reason?.storageFailure) e.preventDefault(); });
function backgroundSave(fn) { try { return fn(); } catch (e) { if (!e.storageFailure) throw e; } }
const app = {
  store, storage, browserStorage, page: 'home', editorOpen: false, closeEditor: null,
  occurrences: () => root.KisPlans.occurrences(store),
  go(page, opts = {}) { root.KisSettings.event('page', page); if (page === 'settings') root.KisSettings.open(opts.section); this.page = page; this.pageOpts = opts; render(); window.scrollTo({ top: 0 }); },
  refresh() { render(); },
  /** Settings → תאריכים and the payment kinds in the profile, handed to date labels and shared texts (owner feedback 2.3.1). */
  applyTextChoices() { const l = store.local, mode = root.KisHebrew.MODES.includes(l.dateMode) ? l.dateMode : 'BOTH';
    root.KisHebrew.setMode(mode); root.KisShare.setTextChoices(mode, [['payZelle', 'zelle'], ['payBit', 'bit'], ['payBank', 'bank']].filter(([k]) => String(l[k] || '').trim()).map(([, v]) => v)); },
  applyTheme() { const t = store.local.theme || 'system'; if (t === 'system') delete document.documentElement.dataset.theme; else document.documentElement.dataset.theme = t;
    bar(U().isDark() ? (document.documentElement.classList.contains('ios') ? '#000000' : '#0F1216') : '#D9DCE2'); scheme(t); saveBar({ theme: t }); looked = ''; look(); },
  openNew() { if (!store.data.categories.length) return root.KisSettings.placeSheet(app, null, () => root.KisEditor.open(app)); root.KisEditor.open(app); },
  openDetail(id) { const e = store.data.entries.find(x => x.id === id); if (e) detail(e); },
  startLive, stopLive, cancelLive(id) {
    const live = store.timer();
    if (!live || live.id !== id) { app.refresh(); U().toast('המשמרת הפעילה השתנתה, לא בוטלה'); return; }
    const t = store.cancelTimer(); U().toast('המשמרת הפעילה בוטלה', 'ביטול', () => store.restoreTimer(t));
  },
  completePending() { app.go('history', { selectPending: true }); setTimeout(() => root.KisHistory.bulkRate(app, () => render()), 0); },
};
root.Kis = app;

/**
 * iPhone: the light look takes the colour of the week's main workplace (none yet: the default one; no workplaces at all: a calm blue), and a deeper one that
 * white words are readable on. The browser's own bar takes the page's colour. Kept for the next open, so it starts right.
 */
let looked = '';
function look() {
  const doc = document.documentElement; if (!doc?.classList?.contains('ios')) return;
  const now = Date.now(), hours = {};
  for (const e of store.data?.entries || []) if (e.date <= now && e.date >= root.KisHome.weekStart(now)) hours[e.category] = (hours[e.category] || 0) + (Number(e.hours) || 0);
  const name = Object.entries(hours).sort((a, b) => b[1] - a[1])[0]?.[0] || root.WorkCategories.defaultName(store.data?.categories || [], store.data?.webPreferences || {});
  const known = (store.data?.categories || []).some(c => c.name === name) || name in hours;
  const job = known ? U().placeOf(name, store).from : '#3A6EA5', key = job + U().isDark(); if (key === looked) return; looked = key;
  const colours = { '--job': job, '--job-deep': U().deeper(job) };
  for (const [k, v] of Object.entries(colours)) doc.style.setProperty(k, v);
  try { const v = JSON.stringify(colours); if (localStorage.getItem('kis_look_v1') !== v) localStorage.setItem('kis_look_v1', v); } catch { /* a full browser: only the first moment of the next open differs */ }
  // color-mix comes back as oklab(); a pixel gives the plain colour the browser's bar understands.
  try { const c = document.createElement('canvas').getContext('2d'); c.fillStyle = getComputedStyle(document.body).backgroundColor; c.fillRect(0, 0, 1, 1);
    const [r, g, b] = c.getImageData(0, 0, 1, 1).data, colour = `rgb(${r}, ${g}, ${b})`; bar(colour); if (!U().isDark()) saveBar({ light: colour }); } catch { /* keeps the plain one */ }
}
/** The strip behind the clock takes the page's colour. A fresh tag, not a changed one: the iPhone may miss a changed value (owner, Dec 31 2026). */
function bar(colour) {
  const old = document.querySelector('meta[name=theme-color]'); if (old?.getAttribute('content') === colour) return;
  const m = document.createElement('meta'); m.name = 'theme-color'; m.content = colour;
  if (old) old.replaceWith(m); else document.head.appendChild(m);
}
/** The phone's own light or dark for the clock strip follows the chosen theme, not only the phone's setting (owner, Jan 1 2027). */
function scheme(t) {
  const want = t === 'dark' || t === 'light' ? t : 'light dark', old = document.querySelector('meta[name=color-scheme]');
  if (old?.getAttribute('content') === want) return;
  const m = document.createElement('meta'); m.name = 'color-scheme'; m.content = want;
  if (old) old.replaceWith(m); else document.head.appendChild(m);
}
/** Kept outside the account's own keys, so index.html can read it before the first paint. */
function saveBar(part) { try { const v = JSON.stringify({ ...JSON.parse(localStorage.getItem('kis_bar_v1') || '{}'), ...part }); if (localStorage.getItem('kis_bar_v1') !== v) localStorage.setItem('kis_bar_v1', v); } catch { /* a full browser: the next open starts with the plain colour */ } }
function render() {
  look();
  if (app.editorOpen) return; // the editor owns the screen; the pages redraw when it closes
  const main = document.getElementById('page');
  const opts = app.pageOpts || {}; app.pageOpts = {};
  main.dataset.page = app.page;
  // The same control keeps the keyboard focus across the redraw (audit M-33); a page change starts at the page.
  const mark = main.dataset.drawn === app.page ? U().focusMark(main) : null; main.dataset.drawn = app.page;
  // Unreadable stored data: the recovery is on this screen itself, since no other page can open (audit CW-15).
  if (store.broken) { main.innerHTML = root.KisSettings.recoveryPanel(app); root.KisSettings.bindRecovery(main, app); }
  else if (app.page === 'history') root.KisHistory.render(main, app, opts);
  else if (app.page === 'settings') root.KisSettings.render(main, app);
  else {
    root.KisHome.render(main, app);
    // FB23-F11: once after a new release, the main highlights, under the greeting; closing it records that it was seen.
    if (app.whatsNew) {
      main.querySelector('.hello')?.insertAdjacentHTML('afterend', root.KisWhatsNew.cardHtml(app.whatsNew));
      main.querySelector('[data-a=whats-new-ok]')?.addEventListener('click', () => { root.KisWhatsNew.seen(store); app.whatsNew = null; render(); });
    }
  }
  // Only the open page carries aria-current (the glass navigation's drop follows it).
  document.querySelectorAll('.nav [data-page]').forEach(b => b.dataset.page === app.page ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current'));
  U().focusRestore(main, mark);
  document.querySelector('.nav-wrap').hidden = app.page === 'history' && root.KisHistory.state.selection.size > 0;
}

// ---- details of one shift: edit, share, delete, paid; group reports (owner 2026-11-24: no text copy, sharing only) ----
/** One shift's facts, laid out like the Android app's detail (owner ask, Dec 25 2026): a header in the place's colour with
 *  the amount, the facts in rows, the payment as a switch, and one row of actions. Amounts are shown exactly as saved. */
function soloDetailHtml(e, pay) {
  const { esc, moneyHtml } = U(), p = U().placeOf(e.category, store), job = e.kind === 'job';
  const row = (k, v, extra = '') => `<div class="dt-row"${extra}><span>${k}</span><b>${v}</b></div>`;
  const link = (t, a) => `<div class="dt-row"><span>${a === 'rate' && job ? 'סכום' : 'תעריף'}</span><button class="dt-link" data-a="${a}">${t}</button></div>`;
  const overnight = e.isTimeRange && e.startTime && e.endTime && e.endTime <= e.startTime;
  const breakMin = e.isTimeRange && e.startTime && e.endTime ? Math.max(0, Math.round(root.KisRules.span(e.startTime, e.endTime).minutes - e.hours * 60)) : 0;
  const due = root.KisPay.employerDue(e);
  const facts = job
    ? row('סוג', 'עבודה קבלנית') + row('מה עשית', esc(e.notes || '—')) + row('זמן', e.hours > 0 ? `${U().duration(e.hours)} שעות` : 'לא צוין') + (pay == null ? link('להשלמה ←', 'rate') : '')
    : row('שעות', esc(U().timeLabel(e)) + (overnight ? ' · למחרת' : '') + (e.isTimeRange ? ` · ${U().duration(e.hours)} ש׳` : ''), ' data-testid="detail-hours"')
      + (pay ? row('תעריף', `${esc(U().money(e.hourlyRate, e.currency))} לשעה`) : link('להשלמה ←', 'rate'))
      + (e.bonus > 0 ? row('בונוס', esc(U().money(e.bonus, e.currency))) : '') + (breakMin > 0 ? row('הפסקה', `${breakMin} דק׳`) : '')
      + (e.notes ? row('הערה', esc(e.notes)) : '');
  const pass = e.passThrough > 0 ? row('החזר הוצאות', `${esc(U().money(e.passThrough, e.currency))} · לא שלך`, ' data-testid="detail-pass-through"') + (due != null ? row('לקבל מהמעסיק', esc(U().money(due, e.currency))) : '') : '';
  return `<div class="dt-head" style="background:linear-gradient(90deg,${p.from},${p.to});color:${p.on}">
      <span class="dt-letter">${esc((e.category || '?').trim().charAt(0))}</span>
      <div class="dt-who"><b>${esc(e.category)}</b><small>${esc(U().dayLabelLong(e.date))}${e.autoConfirmed ? ' · נרשמה לבד בסוף הזמן המתוכנן' : ''}</small></div>
      ${pay != null ? `<b class="dt-amount" data-testid="detail-amount">${moneyHtml(pay, e.currency)}</b>` : `<span class="dt-missing" data-testid="detail-amount">${job ? 'סכום חסר' : 'תעריף חסר'}</span>`}</div>
    <div class="dt-facts">${facts}${pass}
      <div class="dt-row dt-pay"><span>תשלום</span><b data-f="paid-state" class="${e.isPaid ? 'paid' : ''}">${e.isPaid ? 'שולם' : 'עוד לא שולם'}</b>
        <button class="switch" role="switch" aria-checked="${e.isPaid}" aria-label="סימון תשלום" data-a="paid" data-testid="detail-paid"></button></div></div>
    <div class="detail-actions dt-actions"><button class="btn ghost small" data-a="edit" data-testid="detail-edit">${U().ICON.edit}עריכה</button><button class="btn ghost small" data-a="share">${U().ICON.share}שיתוף</button><button class="btn ghost small danger-text" data-a="del">${U().ICON.trash}מחיקה</button></div>`;
}
function detail(e) {
  const { esc, moneyHtml } = U(), pay = root.KisPay.pay(e), group = e.isGroupShift ? root.KisPay.workers(e) : [];
  U().sheet('shift-detail', (el, close) => {
    const sum = e.isGroupShift ? root.KisPay.group(e) : null;
    if (e.isGroupShift) el.innerHTML = groupDetailHtml(e, sum, group); else el.innerHTML = soloDetailHtml(e, pay) + `
      ${group.length ? `<div class="divider"></div><b class="label">${e.kind === 'job' ? 'הצוות' : 'הקבוצה'}</b>${sum ? `<div class="team-sum" data-testid="group-summary">
          <div class="row"><span class="grow">${e.kind === 'job' ? 'שלי' : 'ההכנסה שלי (כולל עמלה)'}</span><b>${moneyHtml(sum.myNet, e.currency)}</b></div>
          ${e.kind === 'job' ? `<div class="row"><span class="grow">לצוות</span><b data-testid="group-team-pay">${moneyHtml(Math.round((sum.employerTotal - sum.myNet - (e.passThrough || 0)) * 100) / 100, e.currency)}</b></div>` : ''}
          ${e.passThrough > 0 ? `<div class="row"><span class="grow">החזר הוצאות</span><b>${moneyHtml(e.passThrough, e.currency)}</b></div>` : ''}
          <div class="row strong"><span class="grow">לקבל מהמעסיק</span><b data-testid="group-employer-due">${moneyHtml(sum.employerTotal, e.currency)}</b></div></div>`
          : `<p class="caption" style="margin:0">${e.kind === 'job' ? 'הסכומים יופיעו אחרי שיושלם הסכום שלך' : 'חסר תעריף לחלק מהקבוצה'}</p>`}
        <button class="btn ghost small" data-a="employer">דוח למעסיק</button>
        ${group.map((w, i) => `<div style="display:grid;gap:6px"><div class="row" style="align-items:center"><span class="grow">${esc(w.name)}${e.kind === 'job' && w.amount != null ? '' : ' · ' + U().duration(w.hours) + ' ש׳'}${root.KisPay.workerPay(w, e) != null ? ' · ' + esc(U().money(root.KisPay.workerPay(w, e), e.currency)) : ''}</span><button class="chip" data-wp="${i}">${w.isPaid ? 'שולם ✓' : 'לא שולם'}</button></div><div class="row"><button class="btn ghost small grow" data-w="${i}">שיתוף לעובד</button></div></div>`).join('')}` : ''}`;
    const q = s => el.querySelector(s);
    q('[data-a=edit]').onclick = () => { close(); root.KisEditor.open(app, { entry: e, onSaved: id => app.openDetail(id) }); };
    const shareMine = () => U().owedShare(root.KisShare.entry(e, false, U().upcoming(e)), 'שיתוף משמרת');
    const shareEmployer = () => U().owedShare(root.KisShare.employer(e, (store.local.name || '').trim() || null, false, U().upcoming(e)), 'סיכום לקבלן');
    q('[data-a=share]')?.addEventListener('click', shareMine);
    // Group B: one "שיתוף" with every report, and one ⋯ per worker.
    // Two reports, each shared by a tap on its row (owner feedback 2.3; the copy icons were removed 2026-11-24).
    q('[data-a=reports]')?.addEventListener('click', () => U().sheet('reports-sheet', (sh, close) => {
      const rows = [['דוח למעסיק', shareEmployer, 'report-employer'], ['החלק שלי', shareMine, 'report-mine']];
      sh.innerHTML = `<h2>שיתוף</h2><div class="action-list">${rows.map(([l, , id], i) => `<button class="action-item" data-rs="${i}" data-testid="${id}"><span aria-hidden="true" style="display:inline-flex;width:20px;height:20px;vertical-align:middle;margin-inline-end:8px">${U().ICON.share}</span>${l}</button>`).join('')}</div>`;
      sh.querySelectorAll('[data-rs]').forEach(b => b.onclick = () => { close(); rows[+b.dataset.rs][1](); });
    }));
    el.querySelectorAll('[data-more]').forEach(b => b.onclick = () => { const i = +b.dataset.more, w = group[i];
      U().actionSheet(w.name, [
        { label: `שיתוף ל${w.name}`, onClick: () => U().shareOrCopy(root.KisShare.worker(e, w, false, U().upcoming(e)), 'שיתוף לעובד'), testid: 'worker-share' },
        { label: w.isPaid ? 'סימון כלא שולם' : 'סימון כשולם', onClick: () => markWorkerPaid(i), testid: 'worker-paid' }], 'worker-sheet', b); });
    q('[data-a=del]').onclick = () => { const gone = store.deleteEntries([e.id]); close(); U().toast('המשמרת נמחקה', 'ביטול', () => store.restoreEntries(gone)); };
    q('[data-a=paid]').onclick = ev => {
      const sw = ev.currentTarget, now = !e.isPaid; store.setPaid([e.id], now);
      if (sw.getAttribute('role') !== 'switch') return close();
      // Android's detail: the switch flips in place and the sheet stays (a failed save leaves it as it was).
      const f = store.data.entries.find(x => x.id === e.id); if (!f || f.isPaid !== now) return;
      e = f; sw.setAttribute('aria-checked', String(now)); U().haptic('tick');
      const st = q('[data-f=paid-state]'); st.textContent = now ? 'שולם' : 'עוד לא שולם'; st.classList.toggle('paid', now);
    };
    q('[data-a=rate]')?.addEventListener('click', () => {
      close();
      // A known zero is a real saved amount. Bulk completion deliberately skips known pay; edit this shift explicitly.
      if (pay != null) return root.KisEditor.open(app, { entry: e, onSaved: id => app.openDetail(id) });
      root.KisHistory.state.selection = new Set([e.id]); root.KisHistory.bulkRate(app, render);
    });
    q('[data-a=employer]')?.addEventListener('click', shareEmployer);
    el.querySelectorAll('[data-w]').forEach(b => b.onclick = () => U().shareOrCopy(root.KisShare.worker(e, group[+b.dataset.w], false, U().upcoming(e)), 'שיתוף לעובד'));
    function markWorkerPaid(i) { store.update(d => { const row = d.entries.find(x => x.id === e.id); if (!row) return;
        const list = JSON.parse(row.groupWorkersJson || '[]'); if (list[i]) list[i].isPaid = !list[i].isPaid; row.groupWorkersJson = JSON.stringify(list); }); close(); }
    el.querySelectorAll('[data-wp]').forEach(b => b.onclick = () => markWorkerPaid(+b.dataset.wp));
  });
}

/**
 * Group shift details, design decision B: the main amount is the user's own part, the same amount the lists and totals
 * show, labelled as such. Commission, the team's pay, money passed through and what the employer owes are one block
 * (all from KisPay, reconciled in whole agorot). Every report sits under one "שיתוף"; each worker is one row with ⋯.
 */
function groupDetailHtml(e, sum, group) {
  const { esc, moneyHtml } = U(), P = root.KisPay, pay = P.pay(e), job = e.kind === 'job', m = v => moneyHtml(v, e.currency);
  const team = job ? P.teamPay(e) : (() => { let c = 0; for (const w of group) { const p = P.workerPay(w, e); if (p == null) return null; c += Math.round(p * 100); } return c / 100; })();
  const parts = job ? 'קבלנות' : `${U().duration(e.hours)} שעות${e.payKnown ? ' · ' + esc(U().money(e.hourlyRate, e.currency)) + ' לשעה' : ''}${e.bonus > 0 ? ' · בונוס ' + esc(U().money(e.bonus, e.currency)) : ''}`;
  return `<div class="row" style="align-items:center">${U().avatar(e.category, store, U().upcoming(e))}<div class="grow"><b class="label">${esc(e.category)} · ${job ? 'צוות' : 'קבוצה'}</b><div class="caption">${esc(U().dayLabelLong(e.date))} · ${esc(U().timeLabel(e))}</div></div></div>
    <div class="gd-hero"><span class="caption">החלק שלי · ${parts}</span>${pay != null ? `<b class="gd-amount" data-testid="detail-amount">${m(pay)}</b>` : `<span class="tag warn">${job ? 'סכום חסר' : 'תעריף חסר'}</span>`}</div>
    ${e.notes ? `<p style="margin:0">${esc(e.notes)}</p>` : ''}
    ${sum ? `<div class="gd-lines" data-testid="group-summary">
      ${job ? '' : `<div class="row"><span class="grow">עמלה מהצוות</span><b data-testid="group-profit">${m(sum.profit)}</b></div>
      <div class="row"><span class="grow">ההכנסה שלי כולל עמלה</span><b data-testid="group-my-net">${m(sum.myNet)}</b></div>`}
      ${team != null ? `<div class="row"><span class="grow">לצוות (${group.length})</span><b data-testid="group-team-pay">${m(team)}</b></div>` : ''}
      ${e.passThrough > 0 ? `<div class="row"><span class="grow">החזר הוצאות · לא שלך</span><b data-testid="detail-pass-through">${m(e.passThrough)}</b></div>` : ''}
      <div class="row strong"><span class="grow">לקבל מהמעסיק</span><b data-testid="group-employer-due">${m(sum.employerTotal)}</b></div></div>`
      : `<p class="caption" style="margin:0" data-testid="group-summary-missing">${job ? 'הסכומים יופיעו אחרי שיושלם הסכום שלך' : 'חסר תעריף לחלק מהקבוצה'}</p>`}
    ${!pay && !job ? '<button class="btn ghost small" data-a="rate">השלמת תעריף</button>' : ''}
    <div class="gd-actions detail-actions"><button class="btn ghost small" data-a="edit" data-testid="detail-edit">עריכה</button><button class="btn ghost small" data-a="reports" data-testid="detail-reports" aria-haspopup="dialog">שיתוף ▾</button><button class="btn ghost small danger-text" data-a="del" data-testid="detail-delete">מחיקה</button></div>
    <button class="btn small ${e.isPaid ? 'ghost' : 'primary'}" data-a="paid" data-testid="detail-paid">${e.isPaid ? 'שולם ✓ · לחיצה לביטול' : 'סימון כשולם'}</button>
    <div class="divider"></div><b class="label">${job ? 'הצוות' : 'הקבוצה'} · ${group.length}</b>
    <div class="gd-workers">${group.map((w, i) => { const p = P.workerPay(w, e);
      return `<div class="gd-w" data-testid="worker-row-${i}"><span class="nm"><b>${esc(w.name)}</b><small>${job && w.amount != null ? 'סכום קבוע' : U().duration(w.hours) + ' שעות'}${w.bonus > 0 ? ' · בונוס ' + esc(U().money(w.bonus, e.currency)) : ''}</small></span>
        <button class="paid-chip${w.isPaid ? ' on' : ''}" data-wp="${i}" aria-pressed="${!!w.isPaid}" aria-label="${esc(w.name)}: ${w.isPaid ? 'שולם' : 'לא שולם'}"><span>${w.isPaid ? 'שולם ✓' : 'לא שולם'}</span></button>
        <span class="pay">${p != null ? m(p) : '<span class="tag warn">חסר</span>'}</span>
        <button class="more" data-more="${i}" aria-label="פעולות ל${esc(w.name)}" data-testid="worker-more-${i}">⋯</button></div>`; }).join('')}</div>`;
}

// ---- live shift ----
function startLive() {
  const cats = store.data.categories;
  if (!cats.length) return root.KisSettings.placeSheet(app, null, () => startLive());
  const def = root.WorkCategories.defaultName(cats, store.data.webPreferences);
  U().sheet('live-start-sheet', (el, close) => {
    let cat = def, currency = null;
    const draw = () => { const c = cats.find(x => x.name === cat); currency = root.WorkCategories.currency(cat, store.data.webPreferences);
      el.innerHTML = `<h2>מתחילים משמרת</h2><div class="chips">${cats.map(x => `<button class="chip" aria-pressed="${x.name === cat}" data-c="${U().esc(x.name)}">${U().esc(x.name)}</button>`).join('')}</div>
        <div class="row" style="align-items:flex-end"><label class="field grow">תעריף לשעה<input class="input" inputmode="decimal" data-f="r" value="${c ? c.defaultRate : ''}" placeholder="לא חובה"></label>
        ${U().currencySeg(currency, 'm', 'live-start-currency')}</div>
<p class="caption" data-f="err" role="alert" data-testid="live-error" style="margin:0;color:var(--danger)"></p><button class="btn primary" data-a="go" data-testid="live-go">התחלה</button>`;
      el.querySelectorAll('[data-c]').forEach(b => b.onclick = () => { cat = b.dataset.c; draw(); });
      U().bindCurrency(el, 'm', m => { currency = m; }); // this shift only; the place keeps its own
      // A decimal comma means a decimal point (40,5 = 40.5); anything else that is not a rate is said, not ignored (audit M-09).
      el.querySelector('[data-a=go]').onclick = () => { const raw = el.querySelector('[data-f=r]').value.trim(), r = root.KisRules.inputNumber(raw);
        if (raw && !(r != null && r >= 0 && r < 100000)) { el.querySelector('[data-f=err]').textContent = 'התעריף לא תקין'; U().haptic('warn'); return; }
        let started = false;
        try { started = store.startTimer(cat, r, currency); } catch (e) { el.querySelector('[data-f=err]').textContent = e.message; return; }
        close(); render();
        if (started) U().haptic('success'); else { U().haptic('warn'); U().toast('כבר רצה משמרת (אולי בחלון אחר). אפשר לסיים אותה ולהתחיל חדשה'); } };
    };
    draw();
  });
}
function stopLive() {
  const t = store.timer(); if (!t) return;
  const finish = () => {
    // Stopped in another tab meanwhile: never add a second row.
    if (store.timer()?.id !== t.id) return;
    const now = Date.now();
    let row;
    try { row = root.WorkRuntime.stopEntry(t, now); } catch (e) { U().toast(e.message); return; }
    const unknown = t.rateUnknown === true;
    // Saved exactly as the Android app saves a timer shift: its start (date), the exact hours, and the same note.
    const entry = { ...row, keepId: t.id, isTimeRange: false, startTime: null, endTime: null, notes: 'משמרת פעילה (טיימר החישוב)', kind: 'shift', payKnown: !unknown, bonus: 0,
      hourlyRate: unknown ? 0 : t.rate, totalEarnings: unknown ? 0 : root.KisPay.money(row.hours, t.rate) };
    const [id] = store.addEntries([entry]); store.cancelTimer(); U().haptic('success');
    U().toast('המשמרת נשמרה ✓', 'ביטול', () => { store.update(d => { d.entries = d.entries.filter(e => e.id !== id); }); store.restoreTimer(t); });
  };
  if (Date.now() - t.startedAt < 60000) U().confirmSheet('המשמרת נמשכה פחות מדקה', 'לשמור בכל זאת?', 'שמירה', finish, false); else finish();
}

// ---- start ----
function start() {
  document.body.insertAdjacentHTML('afterbegin', '<div class="kis-glow" aria-hidden="true"></div>');
  // Home-screen shortcuts (web/manifest.webmanifest) open "/?action=…". It is read once and removed from the address,
  // so a reload or the next plain launch never repeats it.
  const action = shortcutAction(location.search);
  if (action) history.replaceState(history.state, '', location.pathname + location.hash);
  store.load(); app.applyTheme(); app.applyTextChoices();
  // A browser that had this site before (its 2.0 launch is done) sees this release's highlights once (FB23-F11).
  app.whatsNew = store.broken ? null : backgroundSave(() => root.KisWhatsNew.pending(store, root.KisLaunch.launched(app) >= root.KisLaunch.LAUNCH_VERSION));
  matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', () => { app.applyTheme(); render(); });
  // Back from the background (the phone may have turned dark meanwhile): the strip behind the clock is set again.
  document.addEventListener('visibilitychange', () => { if (!document.hidden) app.applyTheme(); });
  document.querySelectorAll('.nav [data-page]').forEach(b => b.onclick = () => { root.KisHistory.state.selection.clear(); app.go(b.dataset.page); });
  document.querySelector('.nav [data-a=add]').onclick = () => app.openNew();
  // On a computer the navigation is a side bar with the app's name (hidden on a phone).
  document.querySelector('.nav').insertAdjacentHTML('afterbegin', `<div class="nav-brand" aria-hidden="true">${U().logo(34)}<b>שכר עבודות אישי</b></div>`);
  store.subscribe(render);
  // Another tab changed the data: read it again (never overwrite it with an older copy).
  window.addEventListener('storage', e => { const k = e.key && e.key.replace(/^acct:[^:]+:/, ''); if (!k || ['work_complete_backup', 'work_series_v1', 'kis_web_v1'].includes(k) || k.startsWith('work_active_shift_v1')) { store.load(); render(); } });
  document.addEventListener('keydown', e => { if (e.key === 'Escape') { if (!U().closeTopSheet() && app.editorOpen) app.editorBack?.(); } });
  // Ended weekly plans are recorded on open and on every return to the tab, with an undo.
  const catchUp = () => { const ids = backgroundSave(() => root.KisPlans.catchUp(store)) || [];
    if (ids.length) U().toast(ids.length === 1 ? 'משמרת קבועה הסתיימה ונרשמה' : `${ids.length} משמרות קבועות הסתיימו ונרשמו`, 'ביטול', () => {
      const rows = store.data.entries.filter(e => ids.includes(e.id) && e.autoConfirmed);
      store.update(d => { d.entries = d.entries.filter(e => !rows.some(r => r.id === e.id)); });
      store.updatePlans(p => rows.forEach(r => { const k = r.seriesKey, sid = k.slice(0, k.lastIndexOf('@')), date = k.slice(k.lastIndexOf('@') + 1);
        const x = p.exceptions.find(e => e.seriesId === sid && e.date === date); if (x) x.hold = true; else p.exceptions.push(store.exception(sid, date, { hold: true })); }));
    }); };
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') { store.load(); catchUp(); render(); } });
  setInterval(() => { if (document.visibilityState === 'visible' && !app.editorOpen && !U().anySheet() && !root.KisSettings.feedbackSending?.()) render(); }, 60000);
  render();
  catchUp();
  root.KisAccount.init(app);
  keepData();
  document.addEventListener('kis-account', () => { if (app.page === 'settings' && !app.editorOpen && !U().anySheet()) { const card = document.querySelector('[data-testid=account-card]');
    if (card) { card.innerHTML = root.KisAccount.settingsHtml(); root.KisAccount.bindSettings(card); }
    const out = document.querySelector('[data-account-out]');
    if (out) { out.innerHTML = root.KisAccount.signOutHtml(); root.KisAccount.bindSettings(out); } } });
  // Once: the 2.0 launch, the name, then the tour. Reminders and a restored draft wait for the next open.
  if (root.KisLaunch.maybeStart(app)) return;
  const notes = root.KisSettings.dueReminders(app);
  const monthly = notes.find(n => n.kind === 'monthly');
  if (monthly) U().toast(monthly.title, 'לצפייה', () => root.KisSummaryUi.story(app, monthly.scope));
  else if (notes[0]) U().toast(notes[0].title, 'להשלמה', () => app.completePending());
  // "התחלת משמרת" opens the start sheet (the default place is chosen; one tap starts). A shift already running stays on Home.
  if (action === 'start-shift' && !store.broken) { if (!store.timer()) startLive(); return; }
  // A new shift typed before a reload or an update comes back as it was.
  const draft = root.KisEditor.pendingDraft(app.storage);
  if (draft && !draft.id) { root.KisEditor.open(app, { restore: draft }); U().toast('הטיוטה שוחזרה'); }
  else if (action === 'add-shift' && !store.broken) app.openNew();
}
/**
 * Asks the browser to keep this site's data when space runs low or the site goes unvisited (Safari clears a site after
 * a week without a visit unless it is on the home screen). Safari and Chrome decide without asking; Firefox would show
 * a permission question, so it is skipped there.
 */
function keepData() {
  const s = navigator.storage;
  if (!s?.persist || /Firefox\//.test(navigator.userAgent)) return;
  Promise.resolve(s.persisted ? s.persisted() : false).then(kept => kept || s.persist()).catch(() => {});
}
const SHORTCUTS = ['start-shift', 'add-shift'];
function shortcutAction(search) { const a = new URLSearchParams(search).get('action'); return SHORTCUTS.includes(a) ? a : null; }

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})(globalThis);
