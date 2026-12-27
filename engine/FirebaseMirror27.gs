/* ---------- העתקה לפיירבייס (27.12.26) ----------
 * קובץ חדש. לא משנה שום קוד קיים ושום נתון בגיליון: רק קורא את אותן תשובות שהאפליקציה מקבלת
 * מהמנוע (boot, getHomeInfo, getDebtors, getEventsView, getMemberCard) וכותב אותן לפיירבייס,
 * כדי שהאפליקציה תוכל לקרוא אותן משם מהר. שמירות ממשיכות להגיע לגיליון כמו היום.
 * הכניסה לפיירבייס היא בחשבון מנוע נפרד, שהסיסמה שלו נוצרת כאן באקראי ונשמרת רק במאפייני הסקריפט.
 * הגדרות: מאפייני סקריפט FB_API_KEY (מפתח האינטרנט הציבורי של הפרויקט). */
const FB_PROJECT_ = 'edat-yeshurun';
const FB_ENGINE_EMAIL_ = 'engine-sync@edat-yeshurun.app';
const FB_EVENT_DAYS_ = [7, 14, 30, 60];

function fbProps_() { return PropertiesService.getScriptProperties(); }
function fbApiKey_() { const k = fbProps_().getProperty('FB_API_KEY'); if (!k) throw new Error('חסר FB_API_KEY במאפייני הסקריפט'); return k; }

function fbAuthPost_(path, body) {
  const r = UrlFetchApp.fetch('https://identitytoolkit.googleapis.com/v1/' + path + '?key=' + encodeURIComponent(fbApiKey_()),
    { method: 'post', contentType: 'application/json', payload: JSON.stringify(body), muteHttpExceptions: true });
  const d = JSON.parse(r.getContentText() || '{}');
  if (r.getResponseCode() !== 200) throw new Error('כניסה לפיירבייס נכשלה: ' + ((d.error && d.error.message) || r.getResponseCode()));
  return d;
}

// אסימון כניסה של חשבון המנוע (נשמר שעה פחות 5 דקות)
function fbToken_() {
  const cache = CacheService.getScriptCache(); const hit = cache.get('FB_ID_TOKEN'); if (hit) return hit;
  const p = fbProps_(); let pw = p.getProperty('FB_ENGINE_PW'); let d;
  if (!pw) {
    pw = Utilities.getUuid() + Utilities.getUuid();
    d = fbAuthPost_('accounts:signUp', { email: FB_ENGINE_EMAIL_, password: pw, returnSecureToken: true });
    p.setProperty('FB_ENGINE_PW', pw);
  } else {
    d = fbAuthPost_('accounts:signInWithPassword', { email: FB_ENGINE_EMAIL_, password: pw, returnSecureToken: true });
  }
  cache.put('FB_ID_TOKEN', d.idToken, 3300);
  return d.idToken;
}

function fbDocName_(path) { return 'projects/' + FB_PROJECT_ + '/databases/(default)/documents/' + path; }
function fbKey_(name) { return String(name || '').trim().replace(/\//g, '_').replace(/^\.+$/, '_') || '_'; }
function fbHash_(s) { return Utilities.base64Encode(Utilities.computeDigest(Utilities.DigestAlgorithm.MD5, s, Utilities.Charset.UTF_8)); }

// כותב רק מסמכים שהתוכן שלהם השתנה מאז הפעם הקודמת
function fbCommit_(docs) {
  const p = fbProps_(); const hashes = JSON.parse(p.getProperty('FB_HASHES') || '{}');
  const now = new Date().toISOString(); const writes = []; let changed = 0;
  Object.keys(docs).forEach(function (path) {
    const json = JSON.stringify(docs[path] === undefined ? null : docs[path]); const h = fbHash_(json);
    if (hashes[path] === h) return;
    hashes[path] = h; changed++;
    writes.push({ update: { name: fbDocName_(path), fields: { json: { stringValue: json }, t: { timestampValue: now } } } });
  });
  for (let i = 0; i < writes.length; i += 400) {
    const r = UrlFetchApp.fetch('https://firestore.googleapis.com/v1/' + fbDocName_('').replace(/\/$/, '') + ':commit',
      { method: 'post', contentType: 'application/json', headers: { Authorization: 'Bearer ' + fbToken_() },
        payload: JSON.stringify({ writes: writes.slice(i, i + 400) }), muteHttpExceptions: true });
    if (r.getResponseCode() !== 200) throw new Error('כתיבה לפיירבייס נכשלה: ' + r.getContentText().slice(0, 300));
  }
  p.setProperty('FB_HASHES', JSON.stringify(hashes));
  return changed;
}

function fbQuickDocs_() {
  const d = {};
  d['views/boot'] = APP_API_FNS_.boot([]);
  d['views/home'] = APP_API_FNS_.getHomeInfo([]);
  d['views/debtors'] = APP_API_FNS_.getDebtors([]);
  FB_EVENT_DAYS_.forEach(function (n) { d['views/events_' + n + '_0'] = APP_API_FNS_.getEventsView([n, 0]); });
  return d;
}
function fbCardDocs_(names) {
  const d = {};
  names.forEach(function (n) { try { d['cards/' + fbKey_(n)] = APP_API_FNS_.getMemberCard([n]); } catch (e) { Logger.log('כרטיס ' + n + ': ' + e); } });
  return d;
}
function fbAllNames_(boot) { return ((boot && boot.people) || []).map(function (p) { return p.name; }).filter(Boolean); }
// שמות שמופיעים בבקשת שמירה (name / member / person), כדי לעדכן את הכרטיסים שלהם
function fbNamesIn_(x, out) {
  out = out || [];
  if (Array.isArray(x)) x.forEach(function (v) { fbNamesIn_(v, out); });
  else if (x && typeof x === 'object') Object.keys(x).forEach(function (k) {
    if (/^(name|member|person|payer)$/.test(k) && typeof x[k] === 'string' && x[k].trim()) out.push(x[k].trim()); else fbNamesIn_(x[k], out); });
  return out;
}

// עדכון מהיר: המסכים הכלליים + הכרטיסים של השמות שנמסרו. האפליקציה קוראת לזה אחרי כל שמירה.
function fbPublishQuick(names) {
  const docs = fbQuickDocs_();
  const list = (names || []).filter(Boolean);
  Object.assign(docs, fbCardDocs_(list.filter(function (v, i) { return list.indexOf(v) === i; })));
  return fbCommit_(docs);
}
// עדכון מלא: כל המסכים וכל הכרטיסים. רץ בטריגר כל 10 דקות, כדי לתפוס גם שינויים שנעשו ישר בגיליון.
// maxMs מגביל את הזמן: כרטיסים שלא הספיקו ממשיכים מאותו מקום בפעם הבאה.
function fbPublishAll(maxMs) {
  if (!fbProps_().getProperty('FB_API_KEY')) return 'no key';
  const lock = LockService.getScriptLock(); if (!lock.tryLock(1000)) return 'busy';
  try {
    const t0 = Date.now(); maxMs = (typeof maxMs === 'number' && maxMs > 0) ? maxMs : 240000; // טריגר מעביר אובייקט אירוע
    const docs = fbQuickDocs_(); let n = fbCommit_(docs);
    const names = fbAllNames_(docs['views/boot']); const p = fbProps_();
    let i = Number(p.getProperty('FB_CARD_POS') || 0); if (i >= names.length) i = 0;
    let batch = {};
    for (let done = 0; done < names.length && Date.now() - t0 < maxMs; done++, i = (i + 1) % names.length) {
      Object.assign(batch, fbCardDocs_([names[i]]));
      if (Object.keys(batch).length >= 20) { n += fbCommit_(batch); batch = {}; }
    }
    n += fbCommit_(batch); p.setProperty('FB_CARD_POS', String(i));
    return n;
  } finally { lock.releaseLock(); }
}
function fbEnsureTrigger_() {
  const has = ScriptApp.getProjectTriggers().some(function (t) { return t.getHandlerFunction() === 'fbPublishAll'; });
  if (!has) ScriptApp.newTrigger('fbPublishAll').timeBased().everyMinutes(10).create();
}
// נקרא מהאפליקציה אחרי שעופר הדביק את מפתח האינטרנט של הפרויקט במסך ⚙ ונכנס לחשבון שלו.
// המפתח נשמר רק במאפייני הסקריפט. אחר כך: חשבון המנוע, העתקה ראשונה של המסכים, וטריגר כל 10 דקות.
APP_API_FNS_.fbSetKey = function (a) {
  const k = String((a && a[0]) || '').trim();
  if (!/^[A-Za-z0-9_\-]{30,60}$/.test(k)) throw new Error('המפתח לא נראה תקין. כדאי להעתיק אותו שוב.');
  const p = fbProps_(); const same = p.getProperty('FB_API_KEY') === k;
  p.setProperty('FB_API_KEY', k);
  if (!same) { CacheService.getScriptCache().remove('FB_ID_TOKEN'); p.deleteProperty('FB_HASHES'); }
  fbToken_();
  const n = fbPublishAll(20000);
  fbEnsureTrigger_();
  // שאר הכרטיסים מועתקים ברקע תוך דקה, בלי לעכב את האפליקציה
  ScriptApp.newTrigger('fbPublishAll').timeBased().after(30 * 1000).create();
  return { ok: true, changed: n };
};
// מכשיר חדש (למשל המחשב של בית הכנסת) מקבל מכאן את מפתח האינטרנט של הפרויקט, כדי שיצטרכו בו רק מייל וסיסמה.
// גם הבקשה הזו עוברת דרך קוד הגישה של המנוע, כמו כל שאר הבקשות.
APP_API_FNS_.fbGetKey = function () { return { key: fbProps_().getProperty('FB_API_KEY') || '' }; };
APP_API_FNS_.fbStatus = function () { return { key: !!fbProps_().getProperty('FB_API_KEY') }; };
// בדיקת זמנים בלבד (לא כותב כלום): כמה זמן לוקח לחשב את כל הכרטיסים
function fbTimeCards() {
  const t0 = Date.now(); const boot = APP_API_FNS_.boot([]); const t1 = Date.now();
  const names = fbAllNames_(boot); names.slice(0, 15).forEach(function (n) { APP_API_FNS_.getMemberCard([n]); });
  const t2 = Date.now();
  Logger.log('boot ' + (t1 - t0) + 'ms, 15 כרטיסים ' + (t2 - t1) + 'ms, סה"כ שמות ' + names.length);
}

APP_API_FNS_.fbSync = function (a) {
  if (!fbProps_().getProperty('FB_API_KEY')) return { changed: 0 };
  const names = fbNamesIn_(a || []).concat((a || []).filter(function (v) { return typeof v === 'string'; }));
  return { changed: fbPublishQuick(names) };
};

// הפעלה ראשונה מהעורך: יוצר את חשבון המנוע, מעתיק הכול ובודק שמה שנשמר בפיירבייס זהה למה שהמנוע מחזיר
function fbSetupAndVerify() {
  const t0 = Date.now();
  fbProps_().deleteProperty('FB_HASHES');
  const n = fbPublishAll();
  const t1 = Date.now();
  const r = fbVerify();
  Logger.log('נכתבו ' + n + ' מסמכים ב-' + Math.round((t1 - t0) / 1000) + ' שניות. ' + r);
  return r;
}
function fbReadDoc_(path) {
  const res = UrlFetchApp.fetch('https://firestore.googleapis.com/v1/' + fbDocName_(path.split('/').map(encodeURIComponent).join('/')),
    { headers: { Authorization: 'Bearer ' + fbToken_() }, muteHttpExceptions: true });
  if (res.getResponseCode() !== 200) return undefined;
  return JSON.parse(JSON.parse(res.getContentText()).fields.json.stringValue);
}
function fbVerify() {
  const docs = fbQuickDocs_(); const names = fbAllNames_(docs['views/boot']);
  Object.assign(docs, fbCardDocs_(names));
  let ok = 0, bad = []; Object.keys(docs).forEach(function (p) { const got = fbReadDoc_(p);
    if (JSON.stringify(got) === JSON.stringify(docs[p] === undefined ? null : docs[p])) ok++; else bad.push(p); });
  const s = (docs['views/boot'] && docs['views/boot'].stats) || {};
  return 'בדיקה: ' + ok + ' מתוך ' + Object.keys(docs).length + ' זהים' + (bad.length ? ' | שונים: ' + bad.slice(0, 10).join(', ') : '') +
    ' | יתרה פתוחה ' + (s.balance !== undefined ? s.balance : s.open) + ', חייבים ' + s.debtors + ', מתפללים ' + names.length;
}

// בדיקה בלבד מהעורך: משווה את כל המסכים בפיירבייס למה שהמנוע מחזיר עכשיו, וכותב את התוצאה ליומן
function fbVerifyLog() { Logger.log(fbVerify()); }
