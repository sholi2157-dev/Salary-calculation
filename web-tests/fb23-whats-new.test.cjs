// FB23-F11: the release highlights show once in a browser that had the site before, never on a first visit, only for a
// version that has them, and the 2.3.0 draft is short and features only. Same wording as the Android app.
const { test } = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const W = require('../web/kis/whatsnew.js');
const notes = { '2.3.0': ['הוספנו X'] };

test('a returning browser without a record sees this version\'s highlights', () => assert.deepEqual(W.decide(null, '2.3.0', true, notes), ['הוספנו X']));
test('a first visit sees nothing', () => assert.equal(W.decide(null, '2.3.0', false, notes), null));
test('the same version again shows nothing', () => assert.equal(W.decide('2.3.0', '2.3.0', true, notes), null));
test('an older record shows the new version\'s highlights', () => assert.deepEqual(W.decide('2.2.1', '2.3.0', false, notes), ['הוספנו X']));
test('a version without highlights stays quiet', () => assert.equal(W.decide('2.3.0', '2.3.1', true, notes), null));
test('pending records at once when there is nothing to show; seen records after the card is closed', () => {
  const local = {}, store = { local, setLocal: (k, v) => { local[k] = v; } };
  assert.equal(W.pending(store, false), null); assert.equal(local[W.KEY], W.VERSION);
  delete local[W.KEY];
  assert.ok(W.pending(store, true)); assert.equal(local[W.KEY], undefined, 'not recorded until seen');
  W.seen(store); assert.equal(local[W.KEY], W.VERSION);
});
test('the 2.3.0 draft: 3–5 short lines, features only, same as Android', () => {
  const draft = W.NOTES['2.3.0'];
  assert.ok(draft.length >= 3 && draft.length <= 5);
  for (const line of draft) assert.doesNotMatch(line, /תקלה|באג|תיקון/);
  const kt = path.join(__dirname, '..', 'app', 'src', 'main', 'java', 'com', 'example', 'ui', 'kis', 'KisWhatsNew.kt');
  if (fs.existsSync(kt)) { const src = fs.readFileSync(kt, 'utf8'); for (const line of draft.slice(0, 3)) assert.ok(src.includes(line), 'Android has: ' + line); }
});
test('the script is in the page and in the offline shell', () => {
  const root = path.join(__dirname, '..');
  assert.match(fs.readFileSync(path.join(root, 'index.html'), 'utf8'), /web\/kis\/whatsnew\.js/);
  assert.match(fs.readFileSync(path.join(root, 'sw.js'), 'utf8'), /\/web\/kis\/whatsnew\.js/);
});
test('2.4.0: exactly the three agreed highlights, the same lines as Android', () => {
  const lines = W.NOTES['2.4.0'];
  assert.deepEqual(lines, [
    'משמרות שלא שולמו יותר מ-30 יום מופיעות עכשיו במסך הבית, לכל מקום עבודה, ובלחיצה רואים בדיוק אילו.',
    'לחיצה ארוכה על האייקון במסך הבית פותחת ישר את "הוספת משמרת".',
    'בהגדרות, כרטיס ההתראות מראה בדיוק מה פועל: הכול, חלק או כלום.',
  ]);
  for (const line of lines) assert.doesNotMatch(line, /תקלה|באג|תיקון/);
  const kt = path.join(__dirname, '..', 'app', 'src', 'main', 'java', 'com', 'example', 'ui', 'kis', 'KisWhatsNew.kt');
  if (fs.existsSync(kt)) { const src = fs.readFileSync(kt, 'utf8'); for (const line of lines) assert.ok(src.includes(line.replace(/"/g, '\\"')), 'Android has: ' + line); }
});
test('2.4.1: four highlights, the same lines as Android, ', () => {
  const lines = W.NOTES['2.4.1'];
  assert.deepEqual(lines, [
    'בטלפון מתקפל, כשפותחים אותו, הכול נראה כמו בטלפון רגיל, רק גדול ונוח יותר.',
    'בהיסטוריה יש כפתור שיתוף ששולח בדיוק את המשמרות שמוצגות לפי הסינון או החיפוש.',
    'דוחות לשיתוף קצרים וברורים יותר: מה שמשותף לכל המשמרות כתוב פעם אחת למעלה.',
    'העתקה של משמרות נעשית עכשיו כטבלה מוכנה להדבקה ב-Excel.',
  ]);
  for (const line of lines) assert.doesNotMatch(line, /תקלה|באג|תיקון/);
  // The welcome label follows VERSION (rendered check in browser-tests/signin-modal).
  const kt = path.join(__dirname, '..', 'app', 'src', 'main', 'java', 'com', 'example', 'ui', 'kis', 'KisWhatsNew.kt');
  if (fs.existsSync(kt)) { const src = fs.readFileSync(kt, 'utf8'); for (const line of lines) assert.ok(src.includes(line.replace(/"/g, '\\"')), 'Android has: ' + line); }
});
test('2.4.2: four highlights, the same lines as Android', () => {
  assert.deepEqual(W.NOTES['2.4.2'], ['מסך הוספת משמרת נקי וקצר יותר: השעות בלי מסגרת, ובלי הצעות מוכנות שלא ביקשת.', 'תאריך, תעריף, +, משמרת חוזרת ומטבע בשורה אחת. בונוס, החזר הוצאות, הפסקה והערה מוסיפים מה-+.', 'כשיש בונוס או החזר הוצאות, רואים בדיוק מה ההכנסה שלך ומה לקבל מהמעסיק.', 'כל המסך נגלל יחד, גם כשהמקלדת פתוחה.']);
  for (const line of W.NOTES['2.4.2']) assert.doesNotMatch(line, /תקלה|באג|תיקון/);
  const kt = path.join(__dirname, '..', 'app', 'src', 'main', 'java', 'com', 'example', 'ui', 'kis', 'KisWhatsNew.kt');
  if (fs.existsSync(kt)) { const src = fs.readFileSync(kt, 'utf8'); for (const line of W.NOTES['2.4.2']) assert.ok(src.includes(line), 'Android has: ' + line); }
});

test('2.4.3: two highlights, the same lines as Android', () => {
  assert.deepEqual(W.NOTES['2.4.3'], ['אפשר לשמור משמרת אחת בכמה ימים: בוחרים ימים בלוח, והיא נשמרת באותן שעות ובאותם פרטים בכל אחד מהם.', 'הלוח מראה תאריך עברי, לועזי או את שניהם, לפי מה שבחרת בהגדרות.']);
  for (const line of W.NOTES['2.4.3']) assert.doesNotMatch(line, /תקלה|באג|תיקון/);
  const kt = path.join(__dirname, '..', 'app/src/main/java/com/example/ui/kis/KisWhatsNew.kt');
  if (fs.existsSync(kt)) { const src = fs.readFileSync(kt, 'utf8'); for (const line of W.NOTES['2.4.3']) assert.ok(src.includes(line), 'Android has: ' + line); }
});

test('2.5.0 keeps its three feature lines; this site is 2.5.1', () => {
  assert.equal(W.VERSION, '2.5.1'); assert.equal(W.NOTES['2.5.1'].length, 3);
  assert.equal(W.NOTES['2.5.0'].length, 3);
  for (const line of W.NOTES['2.5.0']) assert.doesNotMatch(line, /תקלה|באג|תיקון/);
});
test('2.4.4: two feature lines', () => {
  assert.equal(W.NOTES['2.4.4'].length, 2);
  for (const line of W.NOTES['2.4.4']) assert.doesNotMatch(line, /תקלה|באג|תיקון/);
});
