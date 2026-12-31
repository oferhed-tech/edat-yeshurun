// בדיקת ההגנות (1-6) מול מנוע מדומה – שום דבר לא נשלח לגיליון. הרצה: node tests/guards.js <תיקיית האתר>
const { chromium } = require('playwright'), path = require('path'), A = require('assert');
const API = 'https://script.google.com/macros/s/FAKE/exec';
(async () => {
  const root = path.resolve(process.argv[2] || '.');
  const b = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {});
  const ctx = await b.newContext({ viewport: { width: 400, height: 860 }, locale: 'he-IL' });
  const errs = [], calls = []; let charges = [{ label: 'מפטיר ויחי (26/12)', amount: 216, cat: 'עליות ומצוות' }];
  const M = 'אבי בדיקה';
  await ctx.route(API, async r => {
    const q = JSON.parse(r.request().postData()); calls.push(q);
    const a = q.args || [];
    const res = {
      boot: { org: 'בדיקה', parasha: 'ויחי', today: '2026-12-29', members: [M], people: [{ name: M, phone: '0501234567', balance: 216 }],
        cats: ['עליות ומצוות', 'תרומה', 'פרנסה שנתית', 'כסא', 'אולם', 'אחר'], methods: ['מזומן', 'העברה בנקאית'], types: ['מפטיר', 'כהן', 'לוי'], stats: {}, dash: {} },
      getHomeInfo: { events: [] }, parashaFor: 'ויחי',
      getMemberCharges: charges,
      payment: { status: 'ok', no: 300, amount: Number((a[0] || {}).amount) },
      saveShabbat: a[3] && a[3].allowDup ? { saved: 1 } : { saved: 0, duplicates: [{ name: M, type: 'מפטיר', amount: 216 }] },
      addAliyah: (a[0] || {}).allowDup ? { status: 'ok', name: M, balance: 0 } : { status: 'duplicate', msg: 'כבר רשום' },
      getHallMonth: [{ day: 29, type: 'בר מצווה', person: M }],
      addEventApp: { msg: 'האירוע נשמר' }, getMemberCard: { name: M, balance: 0, payments: [] },
    }[q.fn];
    await r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(res === undefined ? { ok: false, error: 'x ' + q.fn } : { ok: true, result: res }) });
  });
  const p = await ctx.newPage(); p.on('pageerror', e => errs.push(String(e)));
  await p.addInitScript(a => { localStorage.setItem('ey_api', a); localStorage.setItem('ey_code', 'x'); }, API);
  await p.goto('file://' + path.join(root, 'index.html')); await p.waitForSelector('body[data-ready="1"]');
  const sheet = async () => (await p.waitForSelector('.mask .sheet', { timeout: 5000 })).textContent();
  const press = async sel => { await p.click('.mask ' + sel); await p.waitForTimeout(150); };
  const fns = () => calls.map(c => c.fn);

  // 1. סכום נמוך מהחיוב שסומן: "האם התכוונת ל-216?" ותיקון אוטומטי
  await p.evaluate(m => go('pay', m), M); await p.waitForSelector('#ck0'); await p.check('#ck0');
  A.equal(await p.inputValue('#pa'), '216');
  await p.fill('#pa', '20'); await p.click('#payGo');
  let t = await sheet(); A.ok(t.includes('האם התכוונת ל-'), t);
  await press('[data-c="0"]'); t = await sheet(); A.ok(t.includes('תוקן'), t); await press('#mYes');
  A.equal(await p.inputValue('#pa'), '216'); A.ok(!fns().includes('payment'));
  // 2. מסך סיכום לפני הקבלה, ו-6. בדיקה חיה של החיוב לפני השליחה
  const before = calls.length; await p.click('#payGo');
  t = await sheet(); A.ok(t.includes('בדקו שהכול נכון') && t.includes('216') && t.includes(M), t);
  A.ok(calls.slice(before).some(c => c.fn === 'getMemberCharges'), 'live check');
  await press('#mYes'); await p.waitForSelector('#res .ok');
  const pay = calls.find(c => c.fn === 'payment'); A.equal(String(pay.args[0].amount), '216');
  // חזרה מסך הסיכום ("חזרה לתיקון") לא שולחת כלום
  calls.length = 0; await p.evaluate(m => go('pay', m), M); await p.waitForSelector('#ck0'); await p.check('#ck0');
  await p.click('#payGo'); await sheet(); await press('#mNo'); A.ok(!fns().includes('payment'));
  // 6. החיוב שולם בינתיים במחשב אחר
  charges = []; await p.click('#payGo'); t = await sheet(); A.ok(t.includes('כבר לא פתוח'), t); await press('#mYes');
  A.ok(!fns().includes('payment')); charges = [{ label: 'מפטיר ויחי (26/12)', amount: 216, cat: 'עליות ומצוות' }];
  // תשלום חלקי עדיין אפשרי
  calls.length = 0; await p.evaluate(m => go('pay', m), M); await p.waitForSelector('#ck0'); await p.check('#ck0');
  await p.fill('#pa', '100'); await p.click('#payGo'); await sheet(); await press('[data-c="1"]');
  t = await sheet(); A.ok(t.includes('בדקו שהכול נכון'), t); await press('#mYes'); await p.waitForSelector('#res .ok');
  A.equal(String(calls.find(c => c.fn === 'payment').args[0].amount), '100');

  // 3+5. עלייה בודדת: כפילות מהמנוע – שואלים, ושולחים שוב עם allowDup
  calls.length = 0; await p.evaluate(() => go('aliyah')); await p.waitForSelector('#aa');
  await p.fill('#am', M); await p.selectOption('#aty', 'מפטיר'); await p.fill('#aa', '216'); await p.click('#alGo');
  t = await sheet(); A.ok(t.includes('כבר רשום'), t); await press('#mYes'); await p.waitForSelector('#res .ok');
  A.ok(calls.filter(c => c.fn === 'addAliyah').length === 2 && calls.filter(c => c.fn === 'addAliyah')[1].args[0].allowDup === true);

  // 3+5. רישום שבת: שורה בלי סוג נחסמת; כפילות – שואלים ושולחים עם allowDup
  calls.length = 0; await p.evaluate(() => go('shabbat')); await p.waitForSelector('#sm0');
  await p.fill('#sy0', ''); await p.fill('#sm0', M); await p.fill('#sa0', '216'); await p.click('#shGo');
  t = await sheet(); A.ok(t.includes('סוג עלייה'), t); await press('#mYes'); A.ok(!fns().includes('saveShabbat'));
  await p.fill('#sy0', 'מפטיר'); await p.fill('#sp', 'ויחי'); await p.click('#shGo');
  t = await sheet(); A.ok(t.includes('כבר רשומות'), t); await press('#mYes'); await p.waitForSelector('#res .ok');
  const ss = calls.filter(c => c.fn === 'saveShabbat'); A.equal(ss.length, 2); A.ok(ss[1].args[3] && ss[1].args[3].allowDup);

  // 3+5. אירוע באולם: בלי מחיר נחסם, טלפון לא תקין נחסם, אירוע כפול שואל
  calls.length = 0; await p.evaluate(() => go('evform', '2026-12-29')); await p.waitForSelector('#epr');
  await p.selectOption('#ek', 'בר מצווה'); await p.fill('#ep', M); await p.fill('#epr', '');
  await p.click('#evGo'); t = await sheet(); A.ok(t.includes('חסר מחיר'), t); await press('#mYes');
  await p.fill('#epr', '200'); await p.fill('#eph', '528750081'); await p.click('#evGo'); t = await sheet(); A.ok(t.includes('10 ספרות'), t); await press('#mYes');
  await p.fill('#eph', ''); await p.click('#evGo'); t = await sheet(); A.ok(t.includes('כבר רשום'), t); await press('#mNo');
  A.ok(!fns().includes('addEventApp'));

  A.deepEqual(errs, []); await b.close(); console.log('GUARDS_TEST_PASS');
})().catch(e => { console.error(e); process.exit(1); });
