// בדיקה אוטומטית: פתיחה מיידית מהזיכרון המקומי מול מנוע מדומה (בלי נתונים אמיתיים). הרצה: node tests/cache-open.js <תיקיית האתר>
const { chromium } = require('playwright');
const path = require('path');
const API = 'https://script.google.com/macros/s/FAKE/exec';
(async () => {
  const root = path.resolve(process.argv[2]);
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 400, height: 860 } });
  const errs = []; let delay = 0, ver = 1, calls = [];
  await ctx.route(API, async r => {
    const body = JSON.parse(r.request().postData()); calls.push(body.fn);
    await new Promise(z => setTimeout(z, delay));
    const res = {
      boot: { org: 'בדיקה', parasha: 'ויחי', today: '2026-12-27', stats: { balance: 100 * ver, debtors: ver }, dash: { rate: 50 },
        people: [{ name: 'אבי בדיקה', phone: '050', balance: 100 * ver }] },
      getHomeInfo: { monthIncome: 10 * ver, events: [] },
      getMemberCard: { name: 'אבי בדיקה', balance: 100 * ver, charges: 1, paid: 0, donations: 0, payments: [] },
      getDebtors: [{ name: 'אבי בדיקה', balance: 100 * ver, phone: '050' }],
    }[body.fn];
    await r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(res === undefined ? { ok: false, error: 'x' } : { ok: true, result: res }) });
  });
  const url = 'file://' + path.join(root, 'index.html');
  const p = await ctx.newPage();
  p.on('pageerror', e => errs.push('pageerror ' + e));
  await p.addInitScript(a => { localStorage.setItem('ey_api', a); localStorage.setItem('ey_code', 'x'); }, API);
  // פתיחה ראשונה: אין זיכרון, מחכים למנוע
  await p.goto(url); await p.waitForSelector('body[data-ready="1"]');
  await p.waitForTimeout(400);
  await p.evaluate(() => go('card', 'אבי בדיקה')); await p.waitForTimeout(400);
  await p.evaluate(() => go('debtors', null, true)); await p.waitForTimeout(400);
  // פתיחה שנייה: מנוע איטי (4 שניות) וגרסה חדשה של נתונים
  delay = 4000; ver = 2;
  const t0 = Date.now(); await p.reload(); await p.waitForSelector('body[data-ready="1"]');
  const tReady = Date.now() - t0;
  const first = await p.textContent('.stat.red b');
  const syncing = await p.evaluate(() => document.body.classList.contains('syncing'));
  await p.waitForTimeout(4800);
  const after = await p.textContent('.stat.red b');
  // אחרי שהנתונים התחלפו, מסך הבית מבקש שוב את אירועי השבוע – מחכים גם לזה
  await p.waitForTimeout(4500);
  const syncAfter = await p.evaluate(() => document.body.classList.contains('syncing'));
  // כרטיס מהזיכרון
  delay = 3000; ver = 3;
  const t1 = Date.now(); await p.evaluate(() => go('card', 'אבי בדיקה')); await p.waitForSelector('#cardPay');
  const tCard = Date.now() - t1;
  const cardOld = await p.textContent('.chip');
  // מעבר מסך לפני שהתשובה חוזרת: הכרטיס לא אמור לדרוס את המסך החדש
  await p.evaluate(() => go('more', null, true)); await p.waitForTimeout(3500);
  const stillMore = await p.evaluate(() => TAB === 'more' && !document.querySelector('#cardPay'));
  // שינוי חיבור מוחק את הזיכרון
  await p.evaluate(() => { cacheClear(); });
  const cleared = await p.evaluate(() => localStorage.getItem('ey_cache_v1') === null);
  // מסך ההגדרות מציג גם את כרטיס המצב המהיר (שדה מפתח, מייל, סיסמה) בלי שגיאה
  await p.evaluate(() => go('setup', null, true)); await p.waitForTimeout(300);
  const fbCard = await p.evaluate(() => !!document.getElementById('fbKey') && !!document.getElementById('fbPw') && !!document.getElementById('sApi'));
  // ספריית פיירבייס נטענת בתוך האפליקציה (מדיניות האבטחה של הדף מתירה אותה), עם מפתח בדיקה מזויף
  const fbLoad = await p.evaluate(async () => { localStorage.setItem('ey_fb_key', 'AIzaSyTEST_' + 'x'.repeat(28));
    try { await fbReady(); return typeof firebase === 'object' && !!FB.db && !!FB.auth ? 'ok' : 'missing'; } catch (e) { return 'error: ' + e.message; } });
  // כפתור הכניסה עם מפתח מזויף: צריכה להופיע הודעה שהמפתח לא נכון (ולא "המייל או הסיסמה לא נכונים")
  await p.evaluate(() => go('setup', null, true)); await p.waitForTimeout(300);
  await p.fill('#fbEmail', 'test@example.com'); await p.fill('#fbPw', 'test-only-123');
  await p.evaluate(() => fbSignIn()); await p.waitForFunction(() => /err/.test(document.getElementById('fbRes').innerHTML), null, { timeout: 15000 }).catch(() => {});
  const fbMsg = await p.evaluate(() => document.getElementById('fbRes').textContent);
  console.log(JSON.stringify({ tReady, first, syncing, after, syncAfter, tCard, cardOld, stillMore, cleared, fbCard, fbLoad, fbMsg, errs }));
  await b.close();
  const ok = tReady < 2500 && /100/.test(first) && syncing && /200/.test(after) && !syncAfter && tCard < 1500 && stillMore && cleared && fbCard && fbLoad === 'ok' && /מפתח הפרויקט לא נכון/.test(fbMsg) && !errs.filter(e => !/identitytoolkit|400/.test(e)).length;
  console.log(ok ? 'CACHE_TEST_PASS' : 'CACHE_TEST_FAIL'); process.exit(ok ? 0 : 1);
})();
