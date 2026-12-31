/*
 * FB23-F11: after the site has moved to a new release, one calm card on Home with the main things the user can now do
 * ("מה חדש"). Highlights only: no bug fixes, internal changes or a full changelog. The content is versioned with the
 * release: one short list per version; a version with no entry shows nothing. Keep the same wording as the Android app's
 * list (app/src/main/java/com/example/ui/kis/KisWhatsNew.kt) for the same version.
 */
(function (root) {
'use strict';
/** This site's release (bump at publish, with the Android versionName). */
const VERSION = '2.5.1';
// 2.3.0: placeholder draft; the final wording may be replaced at publish time. 3–5 short lines, features only.
const NOTES = {
  '2.3.0': [
    'מהיום מקבלים את הכסף - מהר יותר: Zelle, ביט או חשבון בנק שמורים בפרופיל, ומצטרפים לכל דוח בלחיצה.',
    'כל משמרת עם תאריך עברי ולועזי.',
    'הגדרות האבטחה והפרטיות השתפרו, וכל הסיכומים שלך מחכים בפרופיל האישי.',
  ],
  // 2.3.1: the owner's wording (2026-11-09): the 2.3.0 lines and one more.
  '2.3.1': [
    'מהיום מקבלים את הכסף - מהר יותר: Zelle, ביט או חשבון בנק שמורים בפרופיל, ומצטרפים לכל דוח בלחיצה.',
    'כל משמרת עם תאריך עברי ולועזי.',
    'הגדרות האבטחה והפרטיות השתפרו, וכל הסיכומים שלך מחכים בפרופיל האישי.',
    'מצב בהיר חדש וברור יותר.',
  ],
  // 2.4.0: three user-facing highlights (identical on Android, KisWhatsNew.kt).
  '2.4.0': [
    'משמרות שלא שולמו יותר מ-30 יום מופיעות עכשיו במסך הבית, לכל מקום עבודה, ובלחיצה רואים בדיוק אילו.',
    'לחיצה ארוכה על האייקון במסך הבית פותחת ישר את "הוספת משמרת".',
    'בהגדרות, כרטיס ההתראות מראה בדיוק מה פועל: הכול, חלק או כלום.',
  ],
  // 2.4.1: draft highlights, the owner approves the wording at publish (identical on Android, KisWhatsNew.kt).
  '2.4.1': [
    'בטלפון מתקפל, כשפותחים אותו, הכול נראה כמו בטלפון רגיל, רק גדול ונוח יותר.',
    'בהיסטוריה יש כפתור שיתוף ששולח בדיוק את המשמרות שמוצגות לפי הסינון או החיפוש.',
    'דוחות לשיתוף קצרים וברורים יותר: מה שמשותף לכל המשמרות כתוב פעם אחת למעלה.',
    'העתקה של משמרות נעשית עכשיו כטבלה מוכנה להדבקה ב-Excel.',
  ],
  // 2.4.2: draft line, the owner approves the wording at publish (identical on Android, KisWhatsNew.kt).
  '2.4.2': [
    'מסך הוספת משמרת נקי וקצר יותר: השעות בלי מסגרת, ובלי הצעות מוכנות שלא ביקשת.',
    'תאריך, תעריף, +, משמרת חוזרת ומטבע בשורה אחת. בונוס, החזר הוצאות, הפסקה והערה מוסיפים מה-+.',
    'כשיש בונוס או החזר הוצאות, רואים בדיוק מה ההכנסה שלך ומה לקבל מהמעסיק.',
    'כל המסך נגלל יחד, גם כשהמקלדת פתוחה.',
  ],
  // 2.4.3: draft lines, the owner approves the wording at publish (identical on Android, KisWhatsNew.kt).
  '2.4.3': [
    'אפשר לשמור משמרת אחת בכמה ימים: בוחרים ימים בלוח, והיא נשמרת באותן שעות ובאותם פרטים בכל אחד מהם.',
    'הלוח מראה תאריך עברי, לועזי או את שניהם, לפי מה שבחרת בהגדרות.',
  ],
  // 2.4.4: website only (Dec 27 2026; the Android app stays 2.4.3). Draft lines; the owner may change the wording.
  '2.4.4': [
    'גם בעריכת משמרת אפשר לבחור עוד ימים בלוח, וכל יום נוסף נשמר כמשמרת חדשה.',
    'מסך ההגדרות באייפון נקי ומסודר יותר: החשבון במקום אחד, והשם הפרטי ושם המשפחה בשורה אחת.',
  ],
  // 2.5.0: website only (Dec 31 2026). Draft lines; the owner approves the wording at publish.
  '2.5.0': [
    'עיצוב חדש באייפון: במצב בהיר הצבע מתחלף לפי מקום העבודה שלך השבוע, וכל חלון נפתח מתוך הכפתור שלחצת עליו.',
    'בוחרים ₪ או $ גם כשמתחילים משמרת, גם באמצע משמרת פעילה וגם במשמרות קבועות.',
    'החלפת מטבע ברירת המחדל יכולה להעביר בבת אחת את כל מקומות העבודה.',
  ],
  // 2.5.1: website and the Android app together (Dec 31 2026). Draft lines; the owner approves the wording at publish.
  '2.5.1': [
    'עיצוב חדש בטלפון: במצב בהיר הצבע מתחלף לפי מקום העבודה שלך השבוע, ובמצב כהה הכול שחור.',
    'גוררים את שעת ההתחלה או הסיום בסרגל, והשעה והסכום זזים יחד עם האצבע.',
    'בלי פס מיותר מעל המקלדת כשמקלידים שעה או סכום.',
  ],
};
const KEY = 'whatsNewSeen';

/**
 * What to show, or null. [seen] is the version this browser last recorded (null before this existed); [returning] says
 * the browser was used before this release (the 2.0 launch is behind it), so a first visit never shows anything.
 */
function decide(seen, version, returning, notes = NOTES) {
  if (seen === version || (seen == null && !returning)) return null;
  const list = notes[version];
  return list && list.length ? list : null;
}
/** Read once on open. Nothing to show is recorded at once, so it never shows later. */
function pending(store, returning) {
  const list = decide(store.local[KEY] ?? null, VERSION, returning);
  if (!list) store.setLocal(KEY, VERSION, true);
  return list;
}
function seen(store) { store.setLocal(KEY, VERSION, true); }
function cardHtml(list) {
  const esc = root.KisUi.esc;
  return `<section class="card whats-new" data-testid="whats-new" aria-labelledby="whats-new-title">
    <h2 id="whats-new-title" style="margin:0;font:1.25rem/1.6rem var(--display)">מה חדש</h2>
    <p class="caption" style="margin:2px 0 8px">עודכן לגרסה ${esc(VERSION)}. הנתונים שלך נשארו כמו שהם.</p>
    <ul>${list.map(x => `<li>${esc(x)}</li>`).join('')}</ul>
    <button class="btn primary" style="width:100%;margin-top:8px" data-a="whats-new-ok" data-testid="whats-new-ok">קדימה!</button></section>`;
}
const api = { VERSION, NOTES, KEY, decide, pending, seen, cardHtml };
root.KisWhatsNew = api;
if (typeof module !== 'undefined') module.exports = api;
})(globalThis);
