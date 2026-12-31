/*
 * Add / edit, as on Android (KisEditor + EntryDraft): a calm page with the purple glow; the workplace colour marks only
 * the chosen place and the ruler span. Clock / hours / job / group; both times always shown and edited digit by digit;
 * −15/+15 per time; unknown rate is
 * never 0; bonus; break; weekly repeat with an honest preview. A new draft survives reloads; an edit is a framed pop-up.
 */
(function (root) {
'use strict';
const U = () => root.KisUi, R = () => root.KisRules;
const DRAFT = 'kis_web_draft_v1';
/** The tabs. A group shift is not a tab: the "קבוצה" button at the top gives the same tabs with people. */
const MODES = [['CLOCK', 'שעון'], ['HOURS', 'ידני'], ['JOB', 'קבלנות']];
const num = s => R().inputNumber(s);
const clean = v => v == null ? '' : String(Math.round(v * 100) / 100);
// KisEditor.setNumber(BREAK): integer minutes, constrained to 0–600; empty/unparseable means no break.
const breakInput = s => Math.min(600, Math.max(0, R().toIntOrNull(String(s)) ?? 0));
// New UI typing uses H:MM; existing decimal drafts and persisted hours keep their meaning.
const durationEdit = s => String(s).replace(/[.,]/g, ':');
function durationHours(s) {
  const t = String(s ?? '').trim();
  if (!t.includes(':')) return num(t);
  if (!/^\d{1,2}:\d{2}$/.test(t)) return null;
  const [h, m] = t.split(':').map(Number);
  return m < 60 ? (h * 60 + m) / 60 : null;
}
function durationDisplay(s) {
  if (!String(s ?? '').trim() || String(s).includes(':')) return s ?? '';
  const h = durationHours(s); if (h == null) return s;
  const m = Math.round(h * 60); return `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`;
}
const nowMin = () => { const d = new Date(); return d.getHours() * 60 + d.getMinutes(); };

function suggestStart(category, day, history) {
  const wd = ms => new Date(ms).getDay();
  const ranked = list => Object.entries(list.filter(e => e.isTimeRange && e.startTime).reduce((m, e) => (m[e.startTime] = (m[e.startTime] || 0) + 1, m), {})).sort((a, b) => b[1] - a[1]);
  const same = ranked(history.filter(e => e.category === category && wd(e.date) === wd(day)));
  let chips = ranked(history.filter(e => e.category === category)).slice(0, 3).map(x => x[0]);
  if (!chips.length) chips = ranked(history).slice(0, 3).map(x => x[0]);
  return { start: same[0] && same[0][1] >= 3 ? same[0][0] : null, chips };
}
/** A new shift's length until the user moves it: both times are always shown, never an empty start (Android: EntryDraft.DEFAULT_MINUTES). */
const DEFAULT_MINUTES = 240;
const defaultStart = end => R().fromMinutes(R().toMinutes(end) - DEFAULT_MINUTES);

// ---- typing a time digit by digit (Android: typeTime / parseTime / timeDigits) ----
/** What the hidden typing field holds, so a delete always has something to remove. */
const SINK = '        ';
const REPEAT = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M17 2l3 3-3 3"/><path d="M4 11V9a4 4 0 0 1 4-4h12"/><path d="M7 22l-3-3 3-3"/><path d="M20 13v2a4 4 0 0 1-4 4H4"/></svg>';
/** The rate field is as wide as its amount, so a long rate is never cut. */
const rateWidth = v => `${Math.max(2, String(v || '').length) + 0.8}ch`;
const CAL = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><rect x="3.5" y="5" width="17" height="15" rx="3"/><path d="M3.5 10h17M8 3v4M16 3v4"/></svg>';
/** "17:30" → "1730"; no time yet → "····". */
const timeDigits = t => R().isTime(t) ? R().fromMinutes(R().toMinutes(t)).replace(':', '') : '····';
/** Four digits (unset ones count as 0) → "HH:MM", or null when it is not a time of day. */
function parseTime(digits) {
  const s = String(digits).replace(/·/g, '0');
  if (!/^\d{4}$/.test(s)) return null;
  const h = +s.slice(0, 2), m = +s.slice(2);
  return h > 23 || m > 59 ? null : R().fromMinutes(h * 60 + m);
}
/**
 * One key on a time edited in place: the digit at [cursor] (0–1 hours, 2–3 minutes) is replaced and the cursor moves on;
 * 4 means complete. So 05:30 → 05:35 is "tap the last digit, type 5". A first digit that can only start a one-digit hour
 * (3–9) becomes 0X and jumps to the minutes; likewise 6–9 for the minutes. Once all four are typed, another digit
 * replaces the last one (it never starts over or spills into the other time). Android: typeTime / typeTimeOrNull.
 */
function typeTimeOrNull(digits, cursor, key, maxHour = 23) {
  const b = (String(digits) + '····').slice(0, 4).split('');
  let at = cursor >= 0 && cursor <= 4 ? cursor : 0;
  if (key === 'del') { if (at > 0) { at--; b[at] = '·'; } return [b.join(''), at]; }
  for (const k of String(key)) {
    if (!/\d/.test(k)) continue;
    if (at >= 4) at = 3;
    if (at === 0) { if (+k > Math.floor(maxHour / 10)) { b[0] = '0'; b[1] = k; at = 2; } else { b[0] = k; if (/\d/.test(b[1]) && +k * 10 + +b[1] > maxHour) b[1] = '0'; at = 1; } }
    // An hour that cannot be (2 then 5) is refused: nothing changes.
    else if (at === 1) { if ((/\d/.test(b[0]) ? +b[0] : 0) * 10 + +k > maxHour) return null; b[1] = k; at = 2; }
    else if (at === 2) { if (k > '5') { b[2] = '0'; b[3] = k; at = 4; } else { b[2] = k; at = 3; } }
    else { b[3] = k; at = 4; }
  }
  return [b.join(''), at];
}
function typeTime(digits, cursor, key, maxHour = 23) {
  return typeTimeOrNull(digits, cursor, key, maxHour) || [(String(digits) + '····').slice(0, 4), Math.min(4, Math.max(0, cursor))];
}

const durationDigits = value => /^\d{1,2}:\d{2}$/.test(durationDisplay(value)) ? durationDisplay(value).replace(':', '').padStart(4, '0') : '····';
function parseDuration(digits) {
  const s = String(digits).replace(/·/g, '0');
  if (!/^\d{4}$/.test(s)) return null;
  const h = +s.slice(0, 2), m = +s.slice(2);
  return m < 60 && h * 60 + m <= 1440 ? h + ':' + String(m).padStart(2, '0') : null;
}
function newDraft(store) {
  const cats = store.data.categories, prefs = store.data.webPreferences;
  const name = root.WorkCategories.defaultName(cats, prefs), cat = cats.find(c => c.name === name);
  const day = U().startOfDay(Date.now()), end = R().roundedEnd(nowMin());
  return { id: null, mode: 'CLOCK', category: cat ? name : '', day, start: defaultStart(end), end, breakMin: 0,
    hours: '', rate: cat ? clean(cat.defaultRate) : '', rateUnknown: false, currency: root.WorkCategories.currency(name, prefs), bonus: '', bonusTarget: 'ME',
    amount: '', amountUnknown: false, notes: '', workers: [], separateRates: false, employerRate: '', workerRate: '', isPaid: false, repeat: false, repeatDays: null, repeatUntil: null,
    passThrough: '', teamSameRate: true, team: false };
}
function breakOf(e) { if (!e.isTimeRange || !R().isTime(e.startTime) || !R().isTime(e.endTime)) return 0; return Math.max(0, Math.round(R().span(e.startTime, e.endTime).minutes - e.hours * 60)); }
function fromEntry(e) {
  const job = e.kind === 'job', clock = e.isTimeRange && R().isTime(e.startTime) && R().isTime(e.endTime);
  const saved = root.KisPay.workers(e);
  // A job worker always opens with a fixed amount; one saved as hours × rate (before 2.2) opens with that pay.
  const workers = saved.map(w => ({ name: w.name, hours: job && w.hours === 0 && w.amount != null ? '' : clean(w.hours), isPaid: w.isPaid, bonus: w.bonus > 0 ? clean(w.bonus) : '', source: w.source || {},
    ...(job ? { amount: clean(w.amount ?? root.KisPay.workerPay(w, e)) } : {}) }));
  // A job (with or without a team) stores the user's own pay, which is what the form shows.
  const price = job && e.payKnown ? e.totalEarnings : null;
  return { id: e.id, mode: job ? 'JOB' : e.isGroupShift ? 'GROUP' : clock ? 'CLOCK' : 'HOURS', category: e.category, day: U().startOfDay(e.date),
    start: clock ? e.startTime : null, end: clock ? e.endTime : R().roundedEnd(nowMin()), breakMin: breakOf(e), hours: clean(e.hours),
    rate: !job && e.payKnown ? clean(e.hourlyRate) : '', rateUnknown: !job && !e.payKnown, currency: e.currency, bonus: e.bonus > 0 ? clean(e.bonus) : '', bonusTarget: 'ME',
    amount: price != null ? clean(price) : '', amountUnknown: job && !e.payKnown, notes: e.notes || '', workers,
    separateRates: e.employerRate != null || e.workerRate != null, employerRate: clean(e.employerRate), workerRate: clean(e.workerRate), isPaid: e.isPaid, repeat: false,
    passThrough: e.passThrough > 0 ? clean(e.passThrough) : '',
    teamSameRate: !job || !saved.length || (e.payKnown && saved.every(w => w.amount != null && !w.bonus && w.amount === e.totalEarnings)),
    team: !!e.isGroupShift || saved.length > 0 };
}
/** A job with people on it. The amount is the user's own pay; each worker gets a fixed sum on top of it, owed by the employer too. */
const teamJob = d => d.mode === 'JOB' && d.workers.length > 0;
/** Everyone gets the user's amount; only while that amount is known (otherwise each worker has their own). */
const sameRate = d => d.teamSameRate !== false && !d.amountUnknown;
function jobWorkerPay(w, d) { const a = num(sameRate(d) ? d.amount : w.amount || ''); return a != null && a >= 0 ? a : null; }
function teamPayOf(d) {
  if (!teamJob(d)) return 0;
  let sum = 0; for (const w of d.workers) { const p = jobWorkerPay(w, d); if (p == null) return null; sum += p; }
  return Math.round(sum * 100) / 100;
}
const passThroughOf = d => { const v = num(d.passThrough); return v != null && v > 0 ? v : 0; };
/** Everything the employer owes: the user's pay, the team's and the money passed through; null while any part is unknown. */
const employerDue = (own, team, d) => own == null || team == null ? null : Math.round((own + team + passThroughOf(d)) * 100) / 100;
/** A new job worker: with "I get more" their amount starts as the first worker's, and stays editable. */
const withJobWorker = (d, name) => ({ ...d, workers: [...d.workers, { name, hours: '', isPaid: false, bonus: '', source: {}, amount: sameRate(d) ? '' : d.workers[0]?.amount || '' }] });
/** The first worker's amount carries to every later worker who still had the old one (or none); others keep theirs. */
function withJobWorkerAmount(d, i, v) {
  const old = d.workers[i]?.amount ?? '';
  return { ...d, workers: d.workers.map((w, j) => j === i ? { ...w, amount: v } : i === 0 && (!w.amount || w.amount === old) ? { ...w, amount: v } : w) };
}
/** The tab shown: a group shift by the clock or by hours shows as שעון or ידני, like a shift of the user's own. */
const tabOf = d => d.mode !== 'GROUP' ? d.mode : d.start == null ? 'HOURS' : 'CLOCK';
/** A tab picked; in a group the clock and hours tabs are a group shift kept by the clock or by hours. */
function withTab(d, t) {
  const own = changeMode(d.mode === 'GROUP' ? { ...d, mode: tabOf(d) } : d, t);
  return d.team && t !== 'JOB' ? { ...own, mode: 'GROUP', start: t === 'HOURS' ? null : own.start } : own;
}
/** The "קבוצה" button: a group shift keeps the tab; back to the user's own shift drops the people. */
function withTeam(d, on) {
  if (!!d.team === on) return d;
  if (on) return withTab({ ...d, team: true }, tabOf(d));
  return { ...d, mode: tabOf(d), team: false, workers: [], separateRates: false, employerRate: '', workerRate: '', bonusTarget: 'ME', teamSameRate: true };
}
function evaluate(d) {
  const clockish = d.mode === 'CLOCK' || (d.mode === 'GROUP' && d.start != null);
  const ev = R().evaluate({ mode: d.mode === 'GROUP' && !clockish ? 'HOURS' : d.mode, start: clockish ? d.start : null, end: clockish ? d.end : null, breakMinutes: clockish ? d.breakMin : 0,
    hours: durationHours(d.hours) ?? 'invalid', rate: num(d.rate), rateUnknown: d.rateUnknown, bonus: d.mode === 'GROUP' && !clockish && d.bonusTarget === 'OTHERS' ? 0 : num(d.bonus) || 0, bonusTarget: d.bonusTarget, amount: d.amount, amountUnknown: d.amountUnknown, organizerOnly: teamJob(d) && !sameRate(d) });
  const errors = [...ev.errors];
  if (!d.category) errors.unshift('בוחרים מקום עבודה');
  if (d.mode === 'GROUP' && d.workers.some(w => !w.name.trim())) errors.push('לכל עובד צריך שם');
  if (d.mode === 'GROUP' && d.workers.some(w => w.hours.trim() && (durationHours(w.hours) == null || durationHours(w.hours) < 0 || durationHours(w.hours) > 24))) errors.push('שעות העובד לא תקינות');
  if (d.mode === 'GROUP' && d.workers.some(w => String(w.bonus ?? '').trim() && (num(w.bonus) == null || num(w.bonus) < 0))) errors.push('בונוס העובד לא תקין');
  if (d.mode === 'GROUP' && d.separateRates && [d.employerRate, d.workerRate].some(v => v.trim() && num(v) == null)) errors.push('תעריף לא תקין');
  if (d.mode === 'JOB' && d.hours.trim() && (durationHours(d.hours) == null || durationHours(d.hours) < 0 || durationHours(d.hours) > 24)) errors.push('משך לא תקין');
  if (d.team && !d.workers.length) errors.push('מוסיפים לפחות אדם אחד לקבוצה');
  if (teamJob(d)) {
    if (d.workers.some(w => !w.name.trim())) errors.push('לכל עובד צריך שם');
    if (d.workers.some(w => jobWorkerPay(w, d) == null)) errors.push('חסר כמה מקבל כל עובד');
  }
  if (String(d.passThrough ?? '').trim() && (num(d.passThrough) == null || num(d.passThrough) < 0)) errors.push('סכום ההחזר לא תקין');
  // Numbers are checked where they are typed, never turned into 0 or a default without a word (audit CW-03/CW-04/CW-14).
  if (String(d.rate ?? '').trim() && !d.rateUnknown && d.mode !== 'JOB' && num(d.rate) == null) errors.push('התעריף לא תקין');
  if (num(d.rate) != null && num(d.rate) < 0 && !d.rateUnknown && d.mode !== 'JOB') errors.push('תעריף לא יכול להיות שלילי');
  if (String(d.bonus ?? '').trim() && (num(d.bonus) == null || num(d.bonus) < 0)) errors.push('הבונוס לא תקין');
  if (d.mode === 'GROUP' && d.separateRates && [d.employerRate, d.workerRate].some(v => v.trim() && num(v) != null && num(v) < 0)) errors.push('תעריף לא יכול להיות שלילי');
  if (d.mode === 'JOB' && !d.amountUnknown && String(d.amount ?? '').trim() && !(num(d.amount) > 0 || (teamJob(d) && !sameRate(d) && num(d.amount) === 0))) errors.push('הסכום לא תקין');
  // A job shows the user's own amount, which is what is stored and counted (a team is paid on top of it).
  const raw = ev.total == null || d.mode === 'JOB' || clockish ? ev.total : root.KisPay.money(durationHours(d.hours) || 0, num(d.rate) || 0, ev.bonus);
  // No total is shown for values that cannot be saved (a negative rate showed "₪-200").
  const total = errors.length ? null : raw;
  return { ...ev, total, errors, canSave: errors.length === 0, clock: clockish };
}
/**
 * Who the group bonus is for, exactly as Android (EntryDraft.withBonusTarget, audit CW-01/M-07): for the team or for
 * everyone, each worker without a bonus of their own gets it; back to "שלי" clears the workers' bonuses. Only on an
 * explicit choice, so opening an older group shift never changes its workers' bonuses.
 */
function withBonusTarget(d, t) {
  return { ...d, bonusTarget: t, workers: d.workers.map(w => t === 'ME' ? { ...w, bonus: '' } : { ...w, bonus: String(w.bonus ?? '').trim() ? w.bonus : d.bonus }) };
}
/** The stored shift, exactly as Android builds it (EntryDraft.toEntry), keeping untouched stored values. */
function toEntry(d, base) {
  const was = base ? fromEntry(base) : null, c = evaluate(d), job = d.mode === 'JOB', clock = c.clock;
  const same = was && was.mode === d.mode && was.start === d.start && (d.start == null || was.end === d.end) && was.breakMin === d.breakMin && was.hours === d.hours;
  const hours = same ? base.hours : (job || !clock) ? (durationHours(d.hours) || 0) : (c.minutes || 0) / 60;
  const rate = was && !was.rateUnknown && was.rate === d.rate ? base.hourlyRate : (num(d.rate) || 0);
  const bonusN = was && was.bonus === d.bonus ? base.bonus : (num(d.bonus) || 0);
  const myBonus = job || (d.mode === 'GROUP' && d.bonusTarget === 'OTHERS') ? 0 : bonusN;
  const payKnown = job ? !d.amountUnknown : !d.rateUnknown;
  let date;
  if (base && U().startOfDay(base.date) === d.day) date = base.date;
  else if (clock) { const t = new Date(d.day), m = R().toMinutes(d.start); t.setHours(Math.floor(m / 60), m % 60, 0, 0); date = t.getTime(); }
  else date = d.day + 12 * 3600000;
  const team = teamJob(d);
  const amountN = was && was.amount === d.amount && !was.amountUnknown ? base.totalEarnings : (num(d.amount) || 0);
  // An untouched team keeps its stored JSON exactly; with one amount for all, a new amount is a new team pay too.
  const sameTeam = was && was.mode === d.mode && JSON.stringify(was.workers) === JSON.stringify(d.workers)
    && (d.mode !== 'JOB' || sameRate(was) === sameRate(d) && (!sameRate(d) || was.amount === d.amount));
  // A job worker's pay is exactly what the form shows, with no separate bonus.
  const groupJson = team ? root.KisPay.encodeWorkers(d.workers.map(w => ({ name: w.name.trim(), hours: durationHours(w.hours || '') || 0, isPaid: !!w.isPaid, bonus: 0,
    workerRate: null, amount: jobWorkerPay(w, d), source: w.source || {} })), true) : d.mode === 'GROUP' ? JSON.stringify(d.workers.map(w => { const o = { ...(w.source || {}), name: w.name.trim(), hours: Number.isFinite(w.source?.hours) && clean(w.source.hours) === w.hours ? w.source.hours : durationHours(w.hours) || 0, isPaid: !!w.isPaid }; const b = num(String(w.bonus ?? '').trim() || d.bonusTarget === 'ME' ? w.bonus : d.bonus); if (b > 0) o.bonus = b; else delete o.bonus; return o; })) : '';
  const total = !payKnown ? 0 : job ? amountN
    : base && base.payKnown && base.kind !== 'job' && hours === base.hours && rate === base.hourlyRate && myBonus === (base.bonus || 0) ? base.totalEarnings
    : root.KisPay.money(hours, rate, myBonus);
  const proto = base || { createdAt: Date.now(), isPaid: false, seriesKey: null, autoConfirmed: false };
  return { ...proto, category: d.category, date, isTimeRange: clock, startTime: clock ? d.start : null, endTime: clock ? d.end : null, hours,
    hourlyRate: job || !payKnown ? 0 : rate, totalEarnings: total, notes: d.notes.trim(), currency: d.currency, kind: job ? 'job' : 'shift', payKnown, bonus: myBonus,
    // Written only when used (or already there), so an entry without it is stored exactly as before.
    ...((pass => pass > 0 || base && 'passThrough' in base ? { passThrough: pass } : {}))(was && was.passThrough === (d.passThrough ?? '') ? base.passThrough || 0 : passThroughOf(d)),
    isGroupShift: d.mode === 'GROUP' || team,
    groupWorkersJson: (d.mode === 'GROUP' || team) && sameTeam ? base.groupWorkersJson : groupJson,
    // Untouched group rates keep their stored value exactly (an imported 33.3333 is not rounded by an unrelated edit).
    employerRate: d.mode === 'GROUP' && d.separateRates ? (was && was.employerRate === d.employerRate ? base.employerRate : num(d.employerRate)) : null,
    workerRate: d.mode === 'GROUP' && d.separateRates ? (was && was.workerRate === d.workerRate ? base.workerRate : num(d.workerRate)) : null,
    isPaid: d.isPaid, autoConfirmed: base ? false : proto.autoConfirmed };
}

function changeMode(d, mode) {
  const clock = d.mode === 'CLOCK' || d.mode === 'GROUP' && d.start != null;
  if (mode === 'HOURS' && clock) return { ...d, mode, hours: durationDisplay(String((evaluate(d).minutes || 0) / 60)) };
  if (mode === 'GROUP' && d.mode === 'HOURS') return { ...d, mode, start: null };
  if (mode === 'CLOCK' && (d.mode === 'HOURS' || d.mode === 'GROUP' && d.start == null)) {
    const minutes = Math.round((durationHours(d.hours) || 0) * 60);
    return { ...d, mode, start: minutes > 0 && minutes <= 1440 ? R().fromMinutes(R().toMinutes(d.end) - minutes) : d.start || defaultStart(d.end), breakMin: 0 };
  }
  return { ...d, mode };
}

function open(app, { entry = null, restore = null, onSaved = null } = {}) {
  const { store } = app, base = entry;
  let d = restore || (base ? fromEntry(base) : newDraft(store));
  // A draft kept before 2.2 has no "team": it was a group when it had people (or was a group shift).
  if (d.team === undefined) d = { ...d, team: d.mode === 'GROUP' || d.workers.length > 0 };
  // A restored draft is the user's typing: leaving it asks first, like any other unsaved work.
  const original = restore ? '' : JSON.stringify(d);
  // Times are edited digit by digit: [buf] holds the four digits ("·" = not set) and [cursor] the one the next key writes.
  // [fresh]: the time was opened as a whole (not on one digit), so the first key starts it over.
  // [pad]: a time is typed with the device's own keyboard, through the hidden [sink] field.
  let target = 'START', pad = false, fresh = false, dirtyDigits = false, buf = '', cursor = 0, passOpen = false;
  // Extras (owner feedback 2.3): rate, "+" (bonus / expenses / break), note and date. A field shows only once chosen or filled.
  let repeatOpen = false, daysOpen = false, daysMonth = null, daysPrev = null, daysNext = null, plusOpen = false, showNote = !!String(d.notes || '').trim(), showBreak = d.breakMin > 0, showBonus = !!String(d.bonus || '').trim();
  const host = document.createElement('div');
  host.className = 'editor' + (base ? ' framed' : '');
  host.setAttribute('data-testid', base ? 'edit-page' : 'add-page');
  host.setAttribute('role', 'dialog'); host.setAttribute('aria-modal', 'true'); host.setAttribute('aria-label', base ? 'עריכת משמרת' : 'משמרת חדשה');
  const opener = document.activeElement, behind = [document.getElementById('page'), document.querySelector('.nav-wrap')];
  host.innerHTML = '<div class="editor-in"><div class="kis-glow" style="position:absolute"></div><div data-top class="editor-top"></div><div data-body class="editor-body"></div><div data-bottom></div></div>'
    + `<input class="key-sink" data-testid="key-sink" inputmode="numeric" autocomplete="off" aria-label="הקלדת שעה" value="${SINK}">`;
  document.body.append(host);
  // The device's keyboard without a visible field: the page keeps the time, each key arrives here as a digit or a delete.
  const sink = host.querySelector('[data-testid=key-sink]');
  const resetSink = () => { sink.value = SINK; try { sink.setSelectionRange(SINK.length, SINK.length); } catch {} };
  sink.addEventListener('input', () => {
    const v = sink.value, removed = SINK.length - (v.match(/ /g) || []).length;
    resetSink();
    if (!pad) return;
    for (let i = 0; i < removed; i++) key('del');
    for (const ch of v) if (/\d/.test(ch)) key(ch);
  });
  sink.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); if (target === 'START' && hasEnd()) openPad('END'); else done(); } });
  // Focus leaving the hidden field (a tap on a day, a place, the rate) ends the typing and keeps the time. The page is
  // redrawn after that tap's own click (redrawing between its press and release would swallow the tap).
  sink.addEventListener('blur', () => {
    if (!pad || !commitBuf()) return;
    pad = false; fresh = false;
    let drawn = false; const later = () => { if (!drawn && !pad) { drawn = true; draw(); } };
    document.addEventListener('click', later, { once: true }); setTimeout(later, 800);
  });
  // A tap on a digit or the bar keeps the keyboard open (the focus stays in the hidden field).
  host.addEventListener('mousedown', e => { if (pad && e.target.closest?.('[data-t], [data-a=next], [data-a=done], [data-q]')) e.preventDefault(); });
  behind.forEach(b => b && (b.inert = true));
  const onKey = e => {
    if (!pad || e.target.closest?.('input, textarea')) return;
    if (/^[0-9]$/.test(e.key)) { e.preventDefault(); key(e.key); }
    else if (e.key === 'Backspace') { e.preventDefault(); key('del'); }
    else if (e.key === 'Enter') { e.preventDefault(); done(); }
  };
  document.addEventListener('keydown', onKey);
  app.editorOpen = true;
  // The draft lives in the signed-in account's own storage, like its data, so it never reaches another account (audit CW-13).
  const persist = () => { if (!base) try { app.storage.setItem(DRAFT, JSON.stringify(d)); } catch {} };
  const changed = () => JSON.stringify(d) !== original;
  function close(force = false) {
    if (!force && changed()) return U().confirmSheet(base ? 'לצאת בלי לשמור את השינויים?' : 'לצאת בלי לשמור את המשמרת?', 'מה שהוקלד לא יישמר.', 'לצאת', () => close(true));
    host.remove(); document.removeEventListener('keydown', onKey); behind.forEach(b => b && (b.inert = false));
    if (opener?.isConnected) opener.focus({ preventScroll: true });
    app.editorOpen = false; if (!base) try { app.storage.removeItem(DRAFT); } catch {} app.refresh();
  }
  app.closeEditor = () => close();
  // Back / Escape: typing a time ends first, then the editor (asking when something was typed).
  app.editorBack = () => { if (pad) done(); else close(); };
  const set = patch => { d = { ...d, ...patch }; persist(); draw(); };
  const timeOf = t => t === 'HOURS' ? durationDisplay(d.hours) : t === 'START' ? d.start : d.end;
  const fieldDigits = t => t === 'HOURS' ? durationDigits(d.hours) : timeDigits(timeOf(t));
  const parseDigits = b => target === 'HOURS' ? parseDuration(b) : parseTime(b);
  const writeDigits = v => { d = target === 'HOURS' ? { ...d, hours: v } : target === 'START' ? { ...d, start: v } : { ...d, end: v }; persist(); };
  const shown = t => pad && t === target && buf ? buf.slice(0, 2) + ':' + buf.slice(2) : timeOf(t) || '';
  function commitBuf() {
    if (!buf) return true;
    if (/[0-9]/.test(buf) && (target !== 'HOURS' || dirtyDigits)) {
      const v = parseDigits(buf);
      if (!v) { U().toast(target === 'HOURS' ? 'משך לא תקין' : 'שעה לא תקינה'); buf = fieldDigits(target); fresh = true; return false; }
      writeDigits(v);
    }
    buf = ''; dirtyDigits = false; return true;
  }
  const hasEnd = () => d.mode === 'CLOCK' || d.mode === 'GROUP' && d.start != null;
  /**
   * Starts typing [t] with the device's keyboard. [at] is the digit (0–1 hours, 2–3 minutes) the next key replaces;
   * null selects the whole time, so typing starts it over (an empty time always starts over).
   */
  function openPad(t, at = null) {
    if (!commitBuf()) return;
    target = t; pad = true; dirtyDigits = false; buf = fieldDigits(t);
    fresh = at == null || !/[0-9]/.test(buf); cursor = fresh ? 0 : at;
    sink.setAttribute('enterkeyhint', t === 'START' && hasEnd() ? 'next' : 'done');
    sink.setAttribute('aria-label', t === 'HOURS' ? 'שעות ודקות' : t === 'START' ? 'שעת התחלה' : 'שעת סיום');
    draw();
    resetSink(); sink.focus({ preventScroll: true });
  }
  /** Ends typing: keeps the time and closes the keyboard. */
  function done() { if (!commitBuf()) return; pad = false; fresh = false; sink.blur(); draw(); }
  function key(k) {
    if (buf.length !== 4) buf = fieldDigits(target);
    // The whole time was selected: a digit starts it over, a delete takes back its last digit.
    if (fresh) { fresh = false; if (k === 'del') cursor = 4; else { buf = '····'; cursor = 0; } }
    const next = typeTimeOrNull(buf, cursor, k, target === 'HOURS' ? 24 : 23);
    // A refused digit is said, not silently dropped (audit U-07/M-06): 25:00 does not quietly become 20:00.
    if (!next) { U().haptic?.('warn'); U().toast(target === 'HOURS' ? 'אפשר עד 24 שעות' : 'אין שעה כזאת. אפשר עד 23:59'); return draw(); }
    dirtyDigits = true; [buf, cursor] = next;
    // A complete, valid value shows at once (total). A full time stays on its last digit: more keys change only that digit.
    const v = !buf.includes('·') && parseDigits(buf);
    if (v) { writeDigits(v); }
    draw();
  }
  /** Four tappable digits: a tap on one selects it (the next key replaces only it); the marked part is what the next key changes. */
  function digitsHtml(t, value, label, id) {
    const { esc } = U(), editing = pad && target === t, at = Math.min(cursor, 3);
    const v = /^\d{1,2}:\d{2}$/.test(value) ? value.padStart(5, '0') : value && value.length === 5 ? value : '--:--';
    return `<b dir="ltr" data-t="${t}" data-testid="${id}" class="digits-row${editing && fresh ? ' all' : ''}${value ? '' : ' blank'}">${[0, 1, 2, 3].map(i =>
      `${i === 2 ? '<i>:</i>' : ''}<button data-t="${t}" data-at="${i}" aria-pressed="${editing && !fresh && at === i}" aria-label="${label} · ספרה ${i + 1}" data-testid="${id}-d${i}">${esc(v[i < 2 ? i : i + 1])}</button>`).join('')}</b>`;
  }

  let lastRepeatBlocked = false, lastRepeatOn = false;
  // Owner 2026-11-27: one new shift can be saved on several days picked in a month calendar (same hours and details).
  const extraDays = () => (d.moreDays || []).filter(x => x !== d.day);
  const dayCount = () => 1 + extraDays().length;
  const saveLabel = () => lastRepeatOn ? 'יצירת הסדרה' : dayCount() > 1 ? `שמירת ${dayCount()} משמרות` : base ? (changed() ? 'שמירת שינויים' : 'אין שינויים') : 'שמירה';
  function metaHtml(c) {
    const { moneyHtml } = U();
    const total = base && c.canSave ? root.KisPay.pay(toEntry(d, base)) : c.total;
    // An end before the start is a shift that ends the next day: say so, and mark an unusually long one.
    const sp = c.clock && R().isTime(d.start) && R().isTime(d.end) ? R().span(d.start, d.end, d.breakMin) : null;
    const note = sp && !sp.invalid ? (sp.overnight ? ' · הסיום למחרת' : '') + (sp.long ? ' · ארוכה מ־16 שעות' : '') : '';
    return `<span class="grow">${c.minutes > 0 && d.mode !== 'JOB' && !c.errors.some(e => e.startsWith('שעת') || e.startsWith('ההפסקה')) ? U().hm(c.minutes) + ' שעות' + note : ''}</span>
      ${total != null ? `<b class="amount" data-testid="editor-total">${moneyHtml(total, d.currency)}</b>` : d.rateUnknown && d.mode !== 'JOB' ? '<b class="label">תעריף חסר</b>' : d.amountUnknown && d.mode === 'JOB' ? '<b class="label">סכום חסר</b>' : ''}`;
  }
  function durationControl(optional = false) {
    return `<div class="field"><span>שעות ודקות${optional ? ' (לא חובה)' : ''}</span><div class="time-box${pad && target === 'HOURS' ? ' on' : ''}" data-t="HOURS">${digitsHtml('HOURS', shown('HOURS') || '00:00', 'משך', 'hours-input')}</div></div>`;
  }
  function bottomHtml(c) {
    const { esc } = U();
    // While a time is typed nothing sits above the keyboard (owner, Dec 31 2026): the keyboard's own ✓ or Enter, or a tap
    // anywhere else, ends the typing and keeps the time. Enter on the start moves on to the end.
    return pad ? ''
      : `<div class="save-bar">${c.canSave ? '' : `<p data-testid="save-hint">${esc(c.errors[0])}</p>`}<button class="btn primary" data-a="save" data-testid="save-shift" ${c.canSave && (!base || changed()) && !lastRepeatBlocked ? '' : 'disabled'}>${saveLabel()}</button></div>`;
  }
  function monthCard(chosen) {
    // Owner 2026-11-27: the calendar follows the date choice in Settings. Hebrew only = Hebrew months (א׳ to the month's
    // end); both = civil month with the Hebrew day under each number; civil only = civil numbers. Same as Android.
    const H = root.KisHebrew, mode = H.getMode(), heb = mode === 'HEB', both = mode === 'BOTH';
    const addDays = (ms, n) => { const t = new Date(ms); t.setHours(12, 0, 0, 0); t.setDate(t.getDate() + n); return U().startOfDay(t.getTime()); };
    const hebDay = ms => H.fromMillis(ms)[2];
    const monthStart = ms => heb ? addDays(ms, 1 - hebDay(ms)) : (t => { t.setDate(1); return U().startOfDay(t.getTime()); })(new Date(ms));
    const start = monthStart(daysMonth ?? d.day);
    const len = heb ? (hebDay(addDays(start, 29)) === 30 ? 30 : 29) : new Date(new Date(start).getFullYear(), new Date(start).getMonth() + 1, 0).getDate();
    daysPrev = monthStart(addDays(start, -1)); daysNext = addDays(start, len);
    const today = U().startOfDay(Date.now());
    const [hy, hm] = H.fromMillis(start), [zy, zm] = H.fromMillis(addDays(start, len - 1));
    const title = heb ? `${H.monthName(hy, hm)} ${H.gematria(hy)}` : `${U().MONTHS[new Date(start).getMonth()]} ${new Date(start).getFullYear()}`;
    const sub = both ? (hm === zm ? H.monthName(hy, hm) : `${H.monthName(hy, hm)} – ${H.monthName(zy, zm)}`) + ' ' + H.gematria(zy) : '';
    const cells = Array.from({ length: new Date(start).getDay() }, () => '<span></span>').concat(Array.from({ length: len }, (_, i) => {
      const ms = addDays(start, i), n = heb ? hebDay(ms) : new Date(ms).getDate();
      return `<button aria-pressed="${chosen.has(ms)}" data-mday="${ms}" data-testid="month-day-${n}" aria-label="${U().esc(U().dayLabelLong(ms))}"${ms === today ? ' class="today"' : ''}>${heb ? H.gematria(n) : n}${both ? `<small>${H.gematria(hebDay(ms))}</small>` : ''}</button>`; })).join('');
    return `<div class="card days-card" data-testid="days-sheet"><b class="label">באילו ימים?</b>
      ${base ? '<p class="caption" data-testid="days-explain" style="margin:0">כל יום נוסף יהיה משמרת חדשה</p>' : ''}
      <div class="month-head"><button class="chip" data-mstep="-1" data-testid="month-prev" aria-label="החודש הקודם">›</button>
        <div class="grow"><b class="label" data-testid="month-title">${title}</b>${sub ? `<small data-testid="month-title-heb">${sub}</small>` : ''}</div>
        <button class="chip" data-mstep="1" data-testid="month-next" aria-label="החודש הבא">‹</button></div>
      <div class="month-grid${both ? ' both' : ''}">${U().DAY_SHORT.map(n => `<small>${n}</small>`).join('')}${cells}</div>
      <button class="btn primary" data-a="days-done" data-testid="days-done">סיום · ${chosen.size === 1 ? 'יום אחד' : chosen.size + ' ימים'}</button></div>`;
  }
  function draw() {
    const active = document.activeElement, focusKey = active && host.contains(active)
      ? ['data-f', 'data-testid', 'data-t', 'data-h', 'data-mode', 'data-cat'].map(a => active.getAttribute(a) != null ? `[${a}="${CSS.escape(active.getAttribute(a))}"]` : null).find(Boolean) : null;
    const caret = active && 'selectionStart' in active ? (() => { try { return active.selectionStart; } catch { return null; } })() : null;
    const c = evaluate(d), place = d.category ? U().placeOf(d.category, store) : U().PLACES[0];
    host.style.setProperty('--acc', U().accent(place)); host.style.setProperty('--acc-ink', U().accentInk(place));
    const { esc, moneyHtml } = U(), cats = U().orderedPlaces(store);
    host.classList.toggle('team', !!d.team);
    const clockMode = d.mode === 'CLOCK' || (d.mode === 'GROUP' && d.start != null);
    const top = host.querySelector('[data-top]');
    top.innerHTML = `
      <div class="top-row"><button class="pill" data-a="close" data-testid="editor-close">${base ? 'סגירה' : 'ביטול'}</button><h1>${base ? (d.team ? 'עריכת משמרת קבוצתית' : 'עריכת משמרת') : d.team ? 'משמרת קבוצתית' : 'משמרת חדשה'}</h1>
        ${base ? '<button class="pill" data-a="delete" data-testid="editor-delete">מחיקה</button>' : `<button class="pill team-pill" data-a="team" aria-pressed="${!!d.team}" data-testid="editor-team">${U().ICON.people || ''}קבוצה</button>`}</div>
      ${base ? `<div class="caption" data-testid="was-banner" style="background:color-mix(in srgb,var(--ink) 8%,transparent);border-radius:10px;padding:6px 10px">${changed() ? '<span class="tag warn">שונה</span> ' : ''}לפני: ${esc(U().dayLabel(base.date))} · ${esc(U().timeLabel(base))} · ${root.KisPay.pay(base) != null ? esc(U().money(base.totalEarnings, base.currency)) : base.kind === 'job' ? 'סכום חסר' : 'תעריף חסר'}</div>` : ''}
      <div class="modes" role="tablist" aria-label="סוג הרישום">${MODES.map(([m, l]) => `<button role="tab" aria-selected="${tabOf(d) === m}" aria-pressed="${tabOf(d) === m}" data-mode="${m}" data-testid="mode-${m.toLowerCase()}">${l}</button>`).join('')}</div>
      <div class="places"><button data-a="add-place" data-testid="add-place">+ מקום</button>${cats.map(x => `<button aria-pressed="${x.name === d.category}" data-cat="${esc(x.name)}" data-testid="place-${esc(x.name)}">${esc(x.name)}</button>`).join('')}</div>
      ${d.mode === 'JOB' ? `<div class="row"><label class="field grow">${teamJob(d) ? 'הסכום שלך בלבד' : 'הסכום שהתקבל'} (${esc(d.currency)})<input class="input" inputmode="decimal" data-f="amount" value="${esc(d.amount)}" ${d.amountUnknown ? 'disabled' : ''} data-testid="job-amount" ${teamJob(d) && !sameRate(d) ? 'placeholder="רק ארגנתי את הצוות? אפשר 0"' : ''}></label>
          <div>${durationControl(true)}</div></div>
          <button class="chip${d.amountUnknown ? ' on' : ''}" data-a="amount-unknown">${d.amountUnknown ? 'סכום חסר · לחיצה להזנה' : 'לא יודע עדיין'}</button>`
        // Design option 1 (owner 2026-11-26): start and end side by side, one split −15|+15 under each time, then the ruler.
        // No frame or lighter panel around them (owner, same day): one background for the whole page.
        : clockMode ? `<div class="clock-card" data-testid="clock-card"><div class="clock-row">${[['START', 'התחלה'], ['END', 'סיום']].map(([t, label]) => { const v = shown(t) || '--:--', id = t === 'START' ? 'clock-start' : 'clock-end';
            // A tap on the time selects all of it (typing starts it over); a tap on one digit changes only it. Each time has its own −15/+15.
            return `<div class="time-box${target === t && pad ? ' on' : ''}" data-t="${t}"><span class="caption">${label}</span>
              ${digitsHtml(t, shown(t), label, id)}
              ${pad || !timeOf(t) ? '' : `<div class="nudges">${[-15, 15].map(n => `<button data-nt="${t}" data-n="${n}" aria-label="${label} ${n > 0 ? n + ' דקות קדימה' : -n + ' דקות אחורה'}" data-testid="nudge-${t.toLowerCase()}-${n}">${n > 0 ? '+' + n : '−' + -n}</button>`).join('')}</div>`}</div>`; }).join('<div class="clock-mid"><i>←</i></div>')}</div>
          ${pad ? '' : ruler(d, target)}</div>
`
        : durationControl()}
      <div class="meta-line" data-testid="editor-meta">${metaHtml(c)}</div>`;

    const body = host.querySelector('[data-body]');
    const days = Array.from({ length: 6 }, (_, i) => (() => { const day = new Date(U().startOfDay(Date.now())); day.setDate(day.getDate() + i - 3); return day.getTime(); })());
    const extra = extraDays(), chosen = new Set([d.day, ...extra]);
    const canRepeat = !base && d.mode === 'CLOCK' && d.start != null && !extra.length;
    const repeatOn = d.repeat && canRepeat;
    const repeatDays = new Set(d.repeatDays ?? [new Date(d.day).getDay()]);
    const fromIso = root.KisPlan.dateOf(d.day), until = d.repeatUntil || root.KisRules.civilFromDays(root.KisRules.daysFromCivil(fromIso) + 56);
    // An end date before the start is said where it is chosen, never moved quietly (preview and save use the same rule, CW-10).
    const untilBad = repeatOn && until < fromIso;
    const preview = repeatOn && !untilBad ? root.KisPlans.previewFor(store, repeatDays, fromIso, until, d.start, d.end) : null;
    const created = preview ? preview.dates.length - preview.clashes.length : 0;
    body.innerHTML = `
      <div class="days">${days.map(ms => `<button aria-pressed="${chosen.has(ms)}" data-day="${ms}"><small>${ms === days[3] ? 'היום' : U().DAY_SHORT[new Date(ms).getDay()]}</small>${root.KisHebrew.getMode() === 'HEB' ? root.KisHebrew.gematria(root.KisHebrew.fromMillis(ms)[2]) : new Date(ms).getDate()}</button>`).join('')}</div>
      <div class="extras-row" data-testid="editor-extras-row">
        <button class="chip cal-chip" data-a="days-open" data-testid="editor-other-date" aria-pressed="${extra.length > 0 || !days.includes(d.day)}" aria-expanded="${daysOpen}" aria-label="${extra.length ? 'נבחרו ' + chosen.size + ' ימים' : 'בחירת ימים בלוח'}">${CAL}${extra.length ? `<span>${chosen.size} ימים</span>` : days.includes(d.day) ? '' : `<span>${root.KisHebrew.getMode() === 'HEB' ? root.KisHebrew.day(d.day) : new Date(d.day).getDate() + '.' + (new Date(d.day).getMonth() + 1)}</span>`}</button>
        ${d.mode === 'JOB' ? '' : d.rateUnknown ? '<button class="chip warn" data-a="rate-unknown" data-testid="rate-unknown" aria-pressed="true">תעריף חסר</button>'
          : `<label class="chip rate-chip" data-testid="rate-field">${esc(d.currency)}<input inputmode="decimal" data-f="rate" value="${esc(d.rate)}" placeholder="?" aria-label="תעריף לשעה" data-testid="rate-input" style="width:${rateWidth(d.rate)}">לשעה</label>`}
        ${plusButton(d, clockMode)}
        ${canRepeat ? `<button class="chip icon-chip" data-a="repeat-open" data-testid="editor-repeat" aria-pressed="${!!d.repeat}" aria-expanded="${repeatOpen}" aria-label="${d.repeat ? 'חוזרת כל שבוע: פועל' : 'חוזרת כל שבוע'}">${REPEAT}</button>` : ''}
        <button class="chip cur-chip" data-cur="${d.currency === '₪' ? '$' : '₪'}" data-currency="${d.currency}" data-testid="editor-currency" aria-label="מטבע: ${d.currency === '₪' ? 'שקל' : 'דולר'}. לחיצה מחליפה ל${d.currency === '₪' ? 'דולר' : 'שקל'}">${d.currency}</button></div>
      ${extrasRow(d, clockMode)}
      ${d.mode === 'GROUP' ? groupBlock(d) : ''}
      ${d.mode === 'JOB' && d.team ? jobTeamBlock(d) : ''}
      ${daysOpen ? monthCard(chosen) : ''}
      ${canRepeat && repeatOpen ? `<div class="card repeat-card" style="display:grid;gap:10px" data-testid="repeat-sheet"><div class="row" style="align-items:center"><span class="repeat-ico">${REPEAT}</span><b class="label grow">חוזרת כל שבוע</b>
          <button class="switch" role="switch" aria-checked="${d.repeat}" aria-label="חוזרת כל שבוע" data-a="repeat" data-testid="repeat-switch"></button></div>
          ${d.repeat ? `<b class="label">בימים</b><div class="weekdays">${U().DAY_SHORT.map((n, i) => `<button aria-pressed="${repeatDays.has(i)}" data-wd="${i}" data-testid="repeat-day-${i}">${n}</button>`).join('')}</div>
            <label class="chip" style="position:relative;justify-self:start">עד ${U().shortDate(root.KisPlan.startMillis(until, '12:00'))}<input type="date" data-f="until" value="${until}" aria-label="עד תאריך" style="position:absolute;inset:0;opacity:0"></label>${untilBad ? '<p class="caption" role="alert" data-testid="repeat-until-error" style="margin:0;color:var(--danger)">תאריך הסיום לפני תאריך ההתחלה</p>' : ''}
            <p class="caption" data-testid="repeat-preview">${!preview ? '' : !preview.dates.length ? 'אין ימים בטווח שנבחר' : (created === 1 ? 'משמרת אחת תיכנס ללוח' : created + ' משמרות ייכנסו ללוח') + (preview.clashes.length ? ` · ${preview.clashes.length} חופפות למשמרת קיימת ולא ייווצרו` : '')}</p>
            ${(left => left.length ? `<p class="caption" data-testid="repeat-not-kept">${left.length > 1 ? left.slice(0, -1).join(', ') + ' ו' + left[left.length - 1] : left[0]} לא נשמרים במשמרת קבועה</p>` : '')([d.breakMin > 0 ? 'הפסקה' : '', num(d.bonus) > 0 ? 'בונוס' : '', d.notes.trim() ? 'הערה' : '', passThroughOf(d) > 0 ? 'החזר הוצאות' : ''].filter(Boolean))}` : ''}
          <button class="btn primary" data-a="repeat-done" data-testid="repeat-done">סיום</button></div>` : ''}
      ${showBreak && clockMode ? `<div class="card" style="display:grid;gap:10px" data-testid="break-block"><b class="label">הפסקה</b><div class="chips wrap">${[0, 15, 30, 45, 60].map(m => `<button class="chip" aria-pressed="${d.breakMin === m}" data-b="${m}" data-testid="break-${m}">${m ? m + ' דק׳' : 'ללא'}</button>`).join('')}
            <input class="input" style="width:90px;min-height:44px" inputmode="numeric" data-f="break" value="${[0, 15, 30, 45, 60].includes(d.breakMin) ? '' : d.breakMin}" placeholder="אחר" aria-label="הפסקה בדקות"></div></div>` : ''}
      ${showBonus && d.mode !== 'JOB' ? `<label class="field" data-testid="bonus-block">בונוס (${esc(d.currency)})<input class="input" inputmode="decimal" data-f="bonus" value="${esc(d.bonus)}" placeholder="לא חובה" data-testid="bonus-input"></label>` : ''}
      ${showNote && d.mode !== 'JOB' ? `<label class="field">הערה<textarea data-f="notes" placeholder="לא חובה" data-testid="notes-input">${esc(d.notes)}</textarea></label>` : ''}
      ${passBlock(d)}
      <div data-breakdown>${breakdown(d, c)}</div>
      ${d.mode === 'JOB' ? `<label class="field">מה עשית<textarea data-f="notes" placeholder="לא חובה" data-testid="notes-input">${esc(d.notes)}</textarea></label>` : ''}`;

    const bottom = host.querySelector('[data-bottom]');
    lastRepeatBlocked = repeatOn && !(preview && created > 0); lastRepeatOn = repeatOn;
    bottom.innerHTML = bottomHtml(c);
    host.classList.toggle('typing', pad); // the page behind never shows around the keyboard
    // Keep the keyboard where it was: the same control is focused again after a redraw.
    if (focusKey) { const el = host.querySelector(focusKey); if (el) { el.focus({ preventScroll: true }); if (caret != null && el.setSelectionRange) try { el.setSelectionRange(caret, caret); } catch {} } }
    host.querySelector('.days [aria-pressed=true]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    bind();
  }

  function bind() {
    const q = s => host.querySelector(s), all = s => host.querySelectorAll(s);
    q('[data-a=close]').onclick = () => close();
    q('[data-a=delete]')?.addEventListener('click', () => U().confirmSheet('למחוק את המשמרת?', 'אפשר לבטל מיד אחרי המחיקה.', 'מחיקה', () => {
      const gone = store.deleteEntries([base.id]); close(true); U().toast('המשמרת נמחקה', 'ביטול', () => store.restoreEntries(gone)); }));
    all('[data-mode]').forEach(b => b.onclick = () => { if (pad) done(); if (pad) return; const mode = b.dataset.mode;
      target = mode === 'CLOCK' || mode === 'GROUP' ? 'START' : target;
      d = withTab(d, mode); persist(); draw(); });
    q('[data-a=team]')?.addEventListener('click', () => { commitBuf(); pad = false; d = withTeam(d, !d.team); target = tabOf(d) === 'HOURS' ? 'HOURS' : 'START'; persist(); draw(); });
    all('[data-cat]').forEach(b => b.onclick = () => { commitBuf(); const cat = store.data.categories.find(x => x.name === b.dataset.cat);
      set({ category: cat.name, rate: d.rateUnknown ? d.rate : clean(cat.defaultRate), currency: root.WorkCategories.currency(cat.name, store.data.webPreferences) }); });
    q('[data-a=add-place]').onclick = () => root.KisSettings.placeSheet(app, null, name => { const cat = store.data.categories.find(x => x.name === name); set({ category: name, rate: clean(cat?.defaultRate), currency: root.WorkCategories.currency(name, store.data.webPreferences) }); });
    all('[data-t]').forEach(b => b.onclick = e => { e.stopPropagation(); openPad(b.dataset.t, b.dataset.at != null ? +b.dataset.at : null); });
    q('[data-a=next]')?.addEventListener('click', () => openPad('END'));
    q('[data-a=done]')?.addEventListener('click', () => done());
    all('[data-nt]').forEach(b => b.onclick = e => { e.stopPropagation(); const t = b.dataset.nt, v = timeOf(t), n = +b.dataset.n; if (!v) return;
      set(t === 'START' ? { start: R().fromMinutes(R().toMinutes(v) + n) } : { end: R().fromMinutes(R().toMinutes(v) + n) }); U().haptic('tick'); });
    all('[data-day]').forEach(b => b.onclick = () => set({ day: +b.dataset.day, moreDays: [], repeatDays: d.repeatDays ? [...new Set([...d.repeatDays, new Date(+b.dataset.day).getDay()])] : null }));
    all('[data-cur]').forEach(b => b.onclick = () => set({ currency: b.dataset.cur }));
    all('[data-b]').forEach(b => b.onclick = () => set({ breakMin: +b.dataset.b }));
    all('[data-wd]').forEach(b => b.onclick = () => { const s = new Set(d.repeatDays ?? [new Date(d.day).getDay()]); const i = +b.dataset.wd; s.has(i) ? s.delete(i) : s.add(i); set({ repeatDays: [...s].sort() }); });
    q('[data-a=rate-unknown]')?.addEventListener('click', () => { const known = d.rateUnknown; plusOpen = false; set({ rateUnknown: !d.rateUnknown });
      if (known) host.querySelector('[data-testid=rate-input]')?.focus(); });
    q('[data-a=amount-unknown]')?.addEventListener('click', () => set({ amountUnknown: !d.amountUnknown }));
    q('[data-a=plus]')?.addEventListener('click', () => { plusOpen = !plusOpen; draw(); });
    all('[data-plus]').forEach(b => b.onclick = () => { const k = b.dataset.plus; plusOpen = false;
      if (k === 'bonus') showBonus = true; else if (k === 'pass') passOpen = true; else if (k === 'note') showNote = true; else showBreak = true;
      draw(); host.querySelector(k === 'bonus' ? '[data-f=bonus]' : k === 'pass' ? '[data-f=passThrough]' : k === 'note' ? '[data-testid=notes-input]' : '[data-testid=break-block] button')?.focus(); });
    q('[data-a=days-open]')?.addEventListener('click', () => { daysOpen = !daysOpen; plusOpen = false; repeatOpen = false; daysMonth = null; draw(); if (daysOpen) host.querySelector('[data-testid=days-sheet]')?.scrollIntoView({ block: 'nearest' }); });
    all('[data-mstep]').forEach(b => b.onclick = () => { daysMonth = +b.dataset.mstep < 0 ? daysPrev : daysNext; draw(); });
    all('[data-mday]').forEach(b => b.onclick = () => { const ms = +b.dataset.mday, s = new Set([d.day, ...extraDays()]);
      if (s.has(ms)) { if (s.size > 1) s.delete(ms); } else s.add(ms);
      // The shift keeps its own day while that day stays chosen (an edit is not moved); otherwise the earliest day.
      const list = [...s].sort((a, b) => a - b), day = s.has(d.day) ? d.day : list[0]; U().haptic('tick');
      set({ day, moreDays: list.filter(x => x !== day), repeat: list.length > 1 ? false : d.repeat }); });
    q('[data-a=days-done]')?.addEventListener('click', () => { daysOpen = false; draw(); host.querySelector('[data-testid=editor-other-date]')?.focus({ preventScroll: true }); });
    q('[data-a=repeat]')?.addEventListener('click', () => set({ repeat: !d.repeat }));
    q('[data-a=repeat-open]')?.addEventListener('click', () => { repeatOpen = !repeatOpen; plusOpen = false; draw(); if (repeatOpen) host.querySelector('[data-testid=repeat-sheet]')?.scrollIntoView({ block: 'nearest' }); });
    q('[data-a=repeat-done]')?.addEventListener('click', () => { repeatOpen = false; draw(); host.querySelector('[data-testid=editor-repeat]')?.focus({ preventScroll: true }); });
    q('[data-a=save]')?.addEventListener('click', save);
    // Text fields update the draft without redrawing (no lost caret); numbers redraw the totals on change.
    all('[data-f]').forEach(i => {
      const f = i.dataset.f;
      const apply = () => {
        if (f === 'date' || f === 'until') { if (!i.value) return; if (f === 'until') return set({ repeatUntil: i.value });
          const [y, m, dd] = i.value.split('-').map(Number); const day = new Date(y, m - 1, dd).getTime(); return set({ day, repeatDays: d.repeatDays ? [...new Set([...d.repeatDays, new Date(day).getDay()])] : null }); }
        if (f === 'break') return set({ breakMin: breakInput(i.value) });
        d = { ...d, [f]: f === 'hours' ? durationEdit(i.value) : i.value }; persist();
      };
      if (f === 'notes') i.oninput = () => { apply(); refreshMeta(); };
      else if (f === 'date' || f === 'until') i.onchange = apply;
      // Numbers update the totals and the save bar in place: a tap on "שמירה" right after typing is never lost.
      else { i.oninput = () => { d = { ...d, [f === 'break' ? 'breakMin' : f]: f === 'break' ? breakInput(i.value) : f === 'hours' ? durationEdit(i.value) : i.value }; persist(); refreshMeta(); if (f === 'rate') i.style.width = rateWidth(i.value); }; i.onchange = () => { apply(); refreshMeta(); }; }
    });
    all('[data-w]').forEach(i => { const [idx, f] = i.dataset.w.split(':'); const ev = f === 'isPaid' ? 'change' : 'input';
      i.addEventListener(ev, () => { const ws = d.workers.map((w, k) => k === +idx ? { ...w, [f]: f === 'isPaid' ? i.checked : f === 'hours' ? durationEdit(i.value) : i.value } : w); d = { ...d, workers: ws }; persist();
        // The save state follows every field, the name too (audit CW-12); refreshMeta updates in place, so focus stays.
        refreshMeta(); }); });
    all('[data-wdel]').forEach(b => b.onclick = () => set({ workers: d.workers.filter((_, k) => k !== +b.dataset.wdel) }));
    q('[data-a=add-worker]')?.addEventListener('click', () => set({ workers: [...d.workers, { name: '', hours: d.start ? String((evaluate(d).minutes || 0) / 60) : d.hours, isPaid: false, bonus: '', source: {} }] }));
    all('[data-wname]').forEach(b => b.onclick = () => set({ workers: [...d.workers, { name: b.dataset.wname, hours: d.start ? String((evaluate(d).minutes || 0) / 60) : d.hours, isPaid: false, bonus: '', source: {} }] }));
    q('[data-a=sep]')?.addEventListener('click', () => set({ separateRates: !d.separateRates }));
    // Job team (קבלנות): each person gets a fixed sum or hours × their own rate.
    // The first worker's amount carries to the later ones; the others' fields are refreshed in place (no lost caret).
    all('[data-jw]').forEach(i => { const idx = +i.dataset.jw;
      i.addEventListener('input', () => { d = withJobWorkerAmount(d, idx, i.value); persist();
        if (idx === 0) all('[data-jw]').forEach(o => { if (o !== i) o.value = d.workers[+o.dataset.jw].amount; });
        refreshMeta(); });
      // A filled-in amount is selected as a whole, so typing replaces it instead of joining the digits.
      i.addEventListener('focus', () => { try { i.select(); } catch {} });
      // Enter / "הבא" on an amount goes back to a new name.
      i.addEventListener('keydown', ev => { if (ev.key === 'Enter') { ev.preventDefault(); q('[data-testid=job-worker-name]')?.focus(); } }); });
    all('[data-jwdel]').forEach(b => b.onclick = () => set({ workers: d.workers.filter((_, k) => k !== +b.dataset.jwdel) }));
    all('[data-jrate]').forEach(b => b.onclick = () => { const same = b.dataset.jrate === 'same'; set({ teamSameRate: same });
      if (!same && d.workers.length && !d.workers[0].amount) host.querySelector('[data-jw="0"]')?.focus(); });
    // A name and Enter / "הבא": the person joins and (when each has their own amount) the cursor goes straight to their amount.
    const addJob = (name, focusName) => { const n = String(name || '').trim(); if (!n) return false; d = withJobWorker(d, n); persist(); draw();
      const next = !sameRate(d) && host.querySelector(`[data-jw="${d.workers.length - 1}"]`);
      (next || (focusName ? host.querySelector('[data-testid=job-worker-name]') : null))?.focus(); return true; };
    all('[data-jwname]').forEach(b => b.onclick = () => addJob(b.dataset.jwname, false));
    q('[data-a=job-add-worker]')?.addEventListener('click', () => addJob(q('[data-testid=job-worker-name]')?.value, true));
    q('[data-testid=job-worker-name]')?.addEventListener('keydown', ev => { if (ev.key === 'Enter') { ev.preventDefault(); if (!addJob(ev.target.value, true)) ev.target.blur(); } });
    all('[data-bt]').forEach(b => b.onclick = () => set(withBonusTarget(d, b.dataset.bt)));
    rulerBind(host, d, t => { target = t; }, (h, v) => { d = h === 'START' ? { ...d, start: v } : { ...d, end: v }; persist(); draw(); },
      // While a handle is dragged, its time and the total follow it; the page is drawn once, when the finger lifts.
      (h, v) => { d = h === 'START' ? { ...d, start: v } : { ...d, end: v };
        host.querySelectorAll(`.time-box[data-t="${h}"] .digits-row button[data-at]`).forEach(b => { b.textContent = v.padStart(5, '0')[+b.dataset.at < 2 ? +b.dataset.at : +b.dataset.at + 1]; });
        refreshMeta(); });
  }
  function refreshMeta() {
    const c = evaluate(d);
    host.querySelector('[data-testid=editor-meta]').innerHTML = metaHtml(c);
    const totals = host.querySelector('[data-testid=job-team-totals]');
    if (totals) totals.outerHTML = jobTeamTotals(d);
    // With one amount for all, each person's line follows the user's amount as it is typed.
    host.querySelectorAll('[data-testid^=job-worker-same-]').forEach(el => { const p = jobWorkerPay({}, d); el.innerHTML = p != null ? U().moneyHtml(p, d.currency) : 'כמו שלך'; });
    const note = host.querySelector('[data-testid=pass-through-note]');
    if (note) note.outerHTML = passNote(d, c);
    const bd = host.querySelector('[data-breakdown]');
    if (bd) bd.innerHTML = breakdown(d, c);
    if (pad) return;
    // The same save button is updated in place, so a tap that lands while a field commits still saves.
    const btn = host.querySelector('[data-a=save]'), hint = host.querySelector('[data-testid=save-hint]');
    if (btn) {
      btn.disabled = !(c.canSave && (!base || changed()) && !lastRepeatBlocked);
      btn.textContent = saveLabel();
      if (c.canSave) hint?.remove();
      else if (hint) hint.textContent = c.errors[0];
      else btn.insertAdjacentHTML('beforebegin', `<p data-testid="save-hint">${U().esc(c.errors[0])}</p>`);
    }
  }

  let confirmedUnusual = false;
  function save() {
    // A name typed in "עובד חדש" but not added yet joins the team instead of being lost.
    const pending = host.querySelector('[data-testid=job-worker-name]')?.value.trim();
    if (pending && d.mode === 'JOB') { d = withJobWorker(d, pending); persist(); draw(); if (!evaluate(d).canSave) { U().toast('כמה ' + pending + ' מקבל?'); return; } }
    const c = evaluate(d); if (!c.canSave) { U().haptic('warn'); return; }
    if (d.repeat && !base && d.mode === 'CLOCK' && d.start != null) {
      const from = root.KisPlan.dateOf(d.day), until = d.repeatUntil || root.KisRules.civilFromDays(root.KisRules.daysFromCivil(from) + 56);
      if (until < from) { U().haptic('warn'); U().toast('תאריך הסיום לפני תאריך ההתחלה'); return; }
      const res = root.KisPlans.createSeries(store, { category: d.category, days: new Set(d.repeatDays ?? [new Date(d.day).getDay()]), from, until, start: d.start, end: d.end,
        rate: d.rateUnknown ? null : num(d.rate), currency: d.currency });
      close(true); U().haptic('success');
      U().toast((res.created === 1 ? 'נוצרה משמרת קבועה אחת' : `נוצרו ${res.created} משמרות קבועות`) + (res.recorded.length ? ` · ${res.recorded.length} שכבר עברו נרשמו` : ''));
      return;
    }
    // Unusual values are saved only after a clear question (audit M-06): a shift over 16 hours or a very large amount.
    const unusual = c.minutes > R().LONG_SHIFT_MINUTES ? `משמרת של ${U().hm(c.minutes)} שעות` : c.total != null && c.total >= 10000 ? `משמרת של ${U().money(c.total, d.currency)}` : null;
    if (unusual && !confirmedUnusual) { U().confirmSheet(`לשמור ${unusual}?`, 'זה יותר מהרגיל, אז כדאי לבדוק את השעות והתעריף.', 'שמירה', () => { confirmedUnusual = true; save(); }, false); return; }
    const row = toEntry(d, base);
    try {
      if (base) {
        // Owner 2026-11-29: an edit can also pick more days; this shift keeps its edit and a copy is added on each extra day.
        const extra = extraDays();
        store.replaceEntry(base.id, row, base);
        const ids = extra.length ? store.addEntries(extra.sort((a, b) => a - b).map(day => toEntry({ ...d, day }, null))) : [];
        close(true); U().haptic('success');
        U().toast(ids.length ? (ids.length === 1 ? 'נשמר, ונוספה עוד משמרת אחת ✓' : `נשמר, ונוספו עוד ${ids.length} משמרות ✓`) : 'השינויים נשמרו ✓', 'ביטול', () => {
          store.replaceEntry(base.id, base);
          if (!ids.length) return;
          const gone = store.data.entries.filter(e => ids.includes(e.id)); store.update(x => { x.entries = x.entries.filter(e => !ids.includes(e.id)); }); return gone; });
        onSaved?.(base.id); }
      else {
        const extra = extraDays();
        if (extra.length) {
          const rows = [d.day, ...extra].sort((a, b) => a - b).map(day => toEntry({ ...d, day }, null));
          const ids = store.addEntries(rows); remember(d); close(true); U().haptic('success');
          U().toast(`נשמרו ${rows.length} משמרות ✓`, 'ביטול', () => { const gone = store.data.entries.filter(e => ids.includes(e.id)); store.update(x => { x.entries = x.entries.filter(e => !ids.includes(e.id)); }); return gone; });
          return;
        }
        const [id] = store.addEntries([row]); remember(d); close(true); U().haptic('success');
        U().toast(row.payKnown ? 'המשמרת נשמרה ✓' : 'נשמרה · התעריף יחכה להשלמה', 'ביטול', () => { const gone = store.data.entries.filter(e => e.id === id); store.update(x => { x.entries = x.entries.filter(e => e.id !== id); }); return gone; });
      }
    } catch (e) { U().toast(e.message); }
  }
  function remember(dr) { // new worker names join the directory for next time (Android: workersDirectory)
    if (dr.mode !== 'GROUP' && dr.mode !== 'JOB') return;
    const names = dr.workers.map(w => w.name.trim()).filter(Boolean).filter(n => !store.data.workers.some(w => w.name === n));
    if (names.length) store.update(x => { x.workers.push(...names.map(name => ({ name }))); });
  }
  /** What "+" can add that is not shown yet: bonus (not in a job), expenses, a break (clock times), a note, or "the rate is not known". */
  function plusOptions(dr, clockMode) {
    return [dr.mode !== 'JOB' && !showBonus ? ['bonus', 'בונוס'] : null, !passOpen && !String(dr.passThrough || '').trim() ? ['pass', 'החזר הוצאות'] : null,
      clockMode && !showBreak ? ['break', 'הפסקה'] : null, dr.mode !== 'JOB' && !showNote ? ['note', 'הערה'] : null].filter(Boolean);
  }
  function plusButton(dr, clockMode) {
    const opts = plusOptions(dr, clockMode);
    return opts.length || (dr.mode !== 'JOB' && !dr.rateUnknown) ? `<button class="chip plus-chip" aria-expanded="${plusOpen}" aria-label="הוספה: ${opts.map(o => o[1]).join(', ')}" data-a="plus" data-testid="editor-plus">+</button>` : '';
  }
  /** Owner 2026-11-26: date, rate and "+" share one row; "+" opens bonus, expenses, a break and the note. */
  function extrasRow(dr, clockMode) {
    if (!plusOpen) return '';
    const opts = plusOptions(dr, clockMode);
    return `<div class="plus-menu" data-testid="plus-block"><span class="caption">מה להוסיף?</span><div class="chips wrap">
      ${opts.map(([k, l]) => `<button class="chip dashed" data-plus="${k}" data-testid="plus-${k}">${l}</button>`).join('')}
      ${dr.mode !== 'JOB' && !dr.rateUnknown ? '<button class="chip dashed" data-a="rate-unknown" data-testid="rate-unknown" aria-pressed="false">לא יודע את התעריף</button>' : ''}</div></div>`;
  }
  /**
   * How the amount is made up once a bonus or expenses are added (owner 2026-11-26, same as Android): hours × rate,
   * + bonus = your income; expenses are not income but the employer owes them too. A group or team job shows the employer's side in its own block.
   */
  function breakdown(dr, c) {
    const { esc } = U(), cur = dr.currency, money = v => esc(U().money(v, cur));
    const bonus = dr.mode === 'JOB' ? 0 : (num(dr.bonus) > 0 ? num(dr.bonus) : 0), pass = passThroughOf(dr), solo = dr.mode !== 'GROUP' && !teamJob(dr);
    if (!(bonus > 0 && dr.mode !== 'GROUP') && !(pass > 0)) return '';
    const total = c.total, line = (label, value, strong, id) => `<div class="bd-line${strong ? ' strong' : ''}"${id ? ` data-testid="${id}"` : ''}><span>${label}</span><b dir="ltr">${value}</b></div>`;
    let h = '';
    if (solo && total != null) {
      const rate = num(dr.rate), mins = c.minutes;
      h += line(dr.mode === 'JOB' ? 'סכום העבודה' : mins > 0 && rate != null ? `${U().hm(mins)} שעות × ${money(rate)}` : 'שכר השעות', money(Math.round((total - bonus) * 100) / 100));
      if (bonus > 0) h += line('בונוס', money(bonus), false, 'breakdown-bonus');
      h += line('ההכנסה שלך', money(total), true, 'breakdown-income');
    } else if (bonus > 0) h += line('בונוס (נספר בהכנסה)', money(bonus), false, 'breakdown-bonus');
    if (pass > 0) {
      h += line('החזר הוצאות (לא הכנסה)', money(pass), false, 'breakdown-pass');
      const due = solo ? employerDue(total, 0, dr) : null;
      if (due != null) h += line('לקבל מהמעסיק', money(due), true, 'breakdown-due');
    }
    return `<div class="pay-breakdown" data-testid="pay-breakdown">${h}</div>`;
  }
  /** Money passed through (car, materials): owed by the employer, never income. A chip until used, in every kind of entry. */
  function passBlock(dr) {
    const { esc } = U();
    if (!passOpen && !String(dr.passThrough || '').trim()) return '';
    return `<div class="card" style="display:grid;gap:6px" data-testid="pass-block"><label class="field">החזר הוצאות (${esc(dr.currency)})<input class="input" inputmode="decimal" data-f="passThrough" value="${esc(dr.passThrough || '')}" placeholder="למשל כסף על הרכב" data-testid="pass-through-input"></label>
      ${passNote(dr, evaluate(dr))}</div>`;
  }
  function passNote(dr, c) {
    return '';
  }
  function jobTeamBlock(dr) {
    const { esc, moneyHtml } = U();
    const known = store.data.workers.map(w => w.name).filter(n => !dr.workers.some(w => w.name === n)), same = sameRate(dr);
    return `<div class="card" style="display:grid;gap:10px" data-testid="job-team-block"><div class="title-row"><b class="label grow">מי עבד איתך</b>${U().infoDot('עבודה עם צוות', 'הסכום למעלה הוא רק שלך. כל אחד מהצוות מקבל סכום משלו, והמעסיק משלם את כולם. בסיכומים נספר רק הסכום שלך.')}</div>
      ${dr.amountUnknown ? '' : `<div class="seg" style="display:grid;grid-template-columns:1fr 1fr"><button aria-pressed="${dr.teamSameRate !== false}" data-jrate="same" data-testid="job-rate-same">אותו סכום לכולם</button><button aria-pressed="${dr.teamSameRate === false}" data-jrate="more" data-testid="job-rate-mine-more">אני מקבל יותר</button></div>`}
      ${dr.workers.map((w, i) => `<div class="row" style="align-items:center;padding:4px 4px 4px 12px;border-radius:12px;background:var(--bg)" data-testid="job-worker-${i}"><b class="label grow">${esc(w.name)}</b>
        ${same ? `<span class="caption" data-testid="job-worker-same-${i}">${jobWorkerPay(w, dr) != null ? moneyHtml(jobWorkerPay(w, dr), dr.currency) : 'כמו שלך'}</span>`
          : `<input class="input" style="width:120px" inputmode="decimal" enterkeyhint="next" placeholder="מקבל (${esc(dr.currency)})" aria-label="כמה ${esc(w.name)} מקבל" value="${esc(w.amount || '')}" data-jw="${i}" data-testid="job-worker-amount-${i}">`}
        <button class="icon-btn" aria-label="הסרת ${esc(w.name)}" data-jwdel="${i}">${U().ICON.close}</button></div>`).join('')}
      ${known.length ? `<div class="chips">${known.map(n => `<button class="chip dashed" data-jwname="${esc(n)}">+ ${esc(n)}</button>`).join('')}</div>` : ''}
      <div class="row" style="align-items:flex-end"><label class="field grow">עובד חדש<input class="input" data-testid="job-worker-name" enterkeyhint="next"></label>
        <button class="chip" style="min-height:52px" data-a="job-add-worker" data-testid="job-worker-add">+ הוספה</button></div>
      ${dr.workers.length ? jobTeamTotals(dr) : ''}</div>`;
  }
  function jobTeamTotals(dr) {
    const { moneyHtml, esc } = U(), team = teamPayOf(dr), mine = dr.amountUnknown ? null : num(dr.amount);
    const line = (k, v, id, strong) => `<div class="row"${strong ? ' style="font-weight:700"' : ''}><span class="${strong ? 'label' : 'caption'} grow">${k}</span><b class="label" data-testid="${id}">${v == null ? '—' : moneyHtml(v, dr.currency)}</b></div>`;
    const err = evaluate(dr).errors.find(e => e === 'חסר כמה מקבל כל עובד');
    return `<div style="display:grid;gap:4px" data-testid="job-team-totals">${line('שלך', mine, 'job-mine')}${line(`לצוות (${dr.workers.length})`, team, 'job-team-pay')}
      ${passThroughOf(dr) > 0 ? line('החזר הוצאות', passThroughOf(dr), 'job-pass-through') : ''}${line('לקבל מהמעסיק', employerDue(mine, team, dr), 'job-employer-due', true)}
      ${err ? `<span class="caption" style="color:var(--pending)" data-testid="job-team-error">${esc(err)}</span>` : ''}</div>`;
  }
  function groupBlock(dr) {
    const { esc } = U(), known = store.data.workers.map(w => w.name).filter(n => !dr.workers.some(w => w.name === n));
    return `<div class="card" style="display:grid;gap:10px" data-testid="group-block"><b class="label">עובדים איתי</b>
      ${dr.workers.map((w, i) => `<div class="row" style="align-items:center"><input class="input grow" placeholder="שם" value="${esc(w.name)}" data-w="${i}:name" aria-label="שם עובד">
        <input class="input" style="width:84px" inputmode="decimal" placeholder="1:40" dir="ltr" value="${esc(durationDisplay(w.hours))}" data-w="${i}:hours" aria-label="שעות ודקות">
        ${num(w.bonus) > 0 || (dr.bonusTarget !== 'ME' && num(dr.bonus) > 0) ? `<span class="caption" data-testid="worker-bonus-${i}">+${esc(U().money(num(w.bonus) > 0 ? num(w.bonus) : num(dr.bonus), dr.currency))}</span>` : ''}
        <label class="caption" style="display:flex;align-items:center;gap:4px"><input type="checkbox" ${w.isPaid ? 'checked' : ''} data-w="${i}:isPaid">שולם</label>
        <button class="icon-btn" aria-label="הסרה" data-wdel="${i}">${U().ICON.close}</button></div>`).join('')}
      <div class="chips"><button class="chip" data-a="add-worker" data-testid="add-worker">+ עובד</button>${known.map(n => `<button class="chip dashed" data-wname="${esc(n)}">${esc(n)}</button>`).join('')}</div>
      <button class="chip" aria-pressed="${dr.separateRates}" data-a="sep" style="justify-self:start">תעריפים נפרדים למעסיק ולעובדים</button>
      ${dr.separateRates ? `<div class="row"><label class="field grow">המעסיק משלם לשעת עובד<input class="input" inputmode="decimal" data-f="employerRate" value="${esc(dr.employerRate)}"></label>
        <label class="field grow">אני משלם לעובד לשעה<input class="input" inputmode="decimal" data-f="workerRate" value="${esc(dr.workerRate)}"></label></div>` : ''}
      ${num(dr.bonus) > 0 ? `<span class="caption">הבונוס של</span><div class="seg">${[['ME', 'שלי'], ['OTHERS', 'העובדים'], ['ALL', 'כולם']].map(([v, l]) => `<button aria-pressed="${dr.bonusTarget === v}" data-bt="${v}">${l}</button>`).join('')}</div>` : ''}</div>`;
  }
  draw();
  host.querySelector('[data-testid=editor-close]')?.focus({ preventScroll: true });
  return { close };
}

/**
 * R-33: the ruler is a 24-hour window, right to left. A night shift that crosses midnight inside noon→noon (20:30–00:30,
 * 22:00–06:00) is drawn on a noon-to-noon window, so it is one span with 00 in the middle, not two pieces at the edges.
 * Every other shift keeps the 00→24 window. Only the drawing changes: times, hours and money are the same.
 */
function rulerLayout(start, end) {
  const a = start == null ? null : R().toMinutes(start), b = R().toMinutes(end);
  const origin = a != null && a >= 720 && b < 720 ? 720 : 0, at = m => ((m - origin) % 1440 + 1440) % 1440;
  const spans = a == null ? [] : at(b) > at(a) ? [[at(a), at(b)]] : [[at(a), 1440], [0, at(b)]].filter(([x, y]) => y > x);
  const ticks = [0, 6, 12, 18, 24].map(h => ({ at: h * 60, label: String(h === 24 ? (origin ? 12 : 24) : (h + origin / 60) % 24).padStart(2, '0') }));
  return { origin, at, spans, ticks, fromWindow: m => (m + origin) % 1440 };
}
function ruler(d, target) {
  const L = rulerLayout(d.start || null, d.end), x = m => (1 - m / 1440) * 100;
  return `<div class="ruler" data-ruler data-origin="${L.origin}" data-testid="ruler"><div class="track"></div>${L.spans.map(([a, b]) => `<div class="span" style="left:${x(b)}%;width:${(b - a) / 1440 * 100}%"></div>`).join('')}
    ${d.start ? handle('START', d.start, 0, 'התחלה', target, L) : ''}${handle('END', d.end, 46, 'סיום', target, L)}<div class="ticks">${L.ticks.map(t => `<span style="left:${x(t.at)}%">${t.label}</span>`).join('')}</div></div>`;
}
const handle = (h, v, top, label, target, L) => `<div class="handle${target === h ? ' on' : ''}" data-h="${h}" data-testid="ruler-${h.toLowerCase()}" role="slider" aria-label="${label}" aria-valuemin="0" aria-valuemax="1439" aria-valuenow="${R().toMinutes(v)}" aria-valuetext="${v}" tabindex="0" style="top:${top}px;left:${(1 - L.at(R().toMinutes(v)) / 1440) * 100}%">${label}</div>`;
/**
 * Dragging a time on the ruler (owner, Dec 31 2026: "it does not drag well"). The handle stays under the finger and the span,
 * the time and the total follow it live, in 15-minute steps (00 on the right, as in RTL). A press on the track takes the
 * nearer handle. Lifting the finger, or the browser taking the touch away, keeps where it was. Arrow keys move by 15.
 */
function rulerBind(host, d, select, change, preview = () => {}) {
  const box = host.querySelector('[data-ruler]'); if (!box) return;
  const L = rulerLayout(d.start || null, d.end), now = { START: d.start, END: d.end };
  const spans = () => {
    box.querySelectorAll('.span').forEach(s => s.remove());
    if (!now.START || !now.END) return;
    const a = L.at(R().toMinutes(now.START)), b = L.at(R().toMinutes(now.END)), x = m => (1 - m / 1440) * 100;
    const parts = b > a ? [[a, b]] : [[a, 1440], [0, b]].filter(([p, q]) => q > p);
    box.querySelector('.track').insertAdjacentHTML('afterend', parts.map(([p, q]) => `<div class="span" style="left:${x(q)}%;width:${(q - p) / 1440 * 100}%"></div>`).join(''));
  };
  box.querySelectorAll('[data-h]').forEach(h => h.addEventListener('keydown', e => {
    const step = e.key === 'ArrowLeft' ? 15 : e.key === 'ArrowRight' ? -15 : 0; if (!step) return; e.preventDefault();
    select(h.dataset.h); change(h.dataset.h, R().fromMinutes(R().toMinutes(now[h.dataset.h]) + step)); }));
  box.addEventListener('pointerdown', e => {
    if (e.button > 0) return;
    const handles = [...box.querySelectorAll('[data-h]')]; if (!handles.length) return;
    const centre = el => { const r = el.getBoundingClientRect(); return r.left + r.width / 2; };
    const h = e.target.closest?.('[data-h]') || handles.reduce((a, b) => Math.abs(centre(b) - e.clientX) < Math.abs(centre(a) - e.clientX) ? b : a);
    const which = h.dataset.h, rect = box.getBoundingClientRect(), x0 = e.clientX;
    // Grabbed on the handle: it keeps its place under the finger. Pressed on the track: it comes to the finger.
    const offset = e.target.closest?.('[data-h]') ? centre(h) - e.clientX : 0;
    let live = !!offset || !e.target.closest?.('[data-h]'), last = null, ended = false;
    e.preventDefault(); try { box.setPointerCapture(e.pointerId); } catch {}
    h.classList.add('on', 'dragging'); select(which);
    const to = clientX => {
      const w = Math.min(1425, Math.max(0, Math.round((1 - (clientX + offset - rect.left) / rect.width) * 96) * 15)), m = L.fromWindow(w);
      if (m === last) return; last = m; now[which] = R().fromMinutes(m);
      h.style.left = (1 - w / 1440) * 100 + '%'; h.setAttribute('aria-valuenow', m); h.setAttribute('aria-valuetext', now[which]);
      spans(); preview(which, now[which]); U().haptic('tick');
    };
    const move = ev => { if (ev.pointerId !== e.pointerId) return; if (!live && Math.abs(ev.clientX - x0) < 3) return; live = true; to(ev.clientX); };
    const up = ev => {
      if (ended || (ev.pointerId != null && ev.pointerId !== e.pointerId)) return; ended = true;
      box.removeEventListener('pointermove', move); ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(t => box.removeEventListener(t, up));
      h.classList.remove('dragging');
      if (!live && !offset && e.target.closest?.('[data-h]')) return change(which, now[which]); // a tap on a handle only selects it
      if (last == null && ev.type === 'pointerup') to(ev.clientX);
      change(which, now[which]);
    };
    if (live) to(e.clientX);
    box.addEventListener('pointermove', move); ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(t => box.addEventListener(t, up));
  });
}
function pendingDraft(storage) { try { const d = JSON.parse(storage.getItem(DRAFT) || 'null'); return d && typeof d === 'object' && d.mode ? d : null; } catch { return null; } }

root.KisEditor = { open, rulerLayout, toEntry, withBonusTarget, fromEntry, evaluate, newDraft, withTab, withTeam, tabOf, suggestStart, pendingDraft, DRAFT, typeTime, typeTimeOrNull, parseTime, timeDigits, defaultStart, DEFAULT_MINUTES, breakInput, durationHours, durationEdit, durationDisplay, durationDigits, parseDuration, changeMode };
})(globalThis);
