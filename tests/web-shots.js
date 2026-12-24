// בדיקה אוטומטית של מסך האפליקציה במצב הדגמה (בלי חיבור לגיליון): עוברת על כל המסכים, מצלמת, ונכשלת אם יש שגיאה.
// הרצה: node tests/web-shots.js <תיקיית האתר> <תיקיית צילומים>
const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');
(async () => {
  const root = path.resolve(process.argv[2] || '.'), out = path.resolve(process.argv[3] || 'shots');
  fs.mkdirSync(out, { recursive: true });
  const errs = [];
  const b = await chromium.launch(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{});
  const p = await b.newPage({ viewport: { width: 400, height: 860 }, deviceScaleFactor: 2, locale: 'he-IL' });
  p.on('pageerror', e => errs.push('pageerror: ' + e));
  p.on('console', m => { if (m.type() === 'error') errs.push('console: ' + m.text()); });
  await p.goto('file://' + path.join(root, 'index.html') + '#demo');
  await p.waitForSelector('body[data-ready="1"]', { timeout: 20000 });
  await p.waitForTimeout(500);
  const shot = async (n) => {
    const e = await p.evaluate(() => { const x = document.querySelector('#main .err'); return document.body.dataset.jserror || (x ? x.textContent : ''); });
    if (e) errs.push(n + ': ' + e);
    await p.screenshot({ path: path.join(out, 'web-' + n + '.png'), fullPage: true });
  };
  for (const s of ['home', 'shabbat', 'pay', 'aliyah', 'people', 'card', 'debtors', 'events', 'evform', 'evlist', 'hall', 'reports', 'expense', 'payroll', 'more', 'dups', 'memedit', 'forms', 'evorder', 'resend', 'setup']) {
    await p.evaluate(s => openStart(s), s);
    await p.waitForTimeout(600);
    await shot(s);
  }
  // שליחה חוזרת של קבלה
  await p.evaluate(() => go('resend', 223)); await p.waitForTimeout(800); await shot('resend-223');
  // זרימות: תשלום עם סימון חיובים, רישום שבת, אירוע, משכורות, סבב תזכורות
  await p.evaluate(() => openStart('pay')); await p.waitForTimeout(300);
  await p.fill('#pm', 'כהן אברהם'); await p.dispatchEvent('#pm', 'change'); await p.waitForTimeout(500);
  await p.check('#ck0'); await p.check('#ck1'); await shot('pay-items');
  await p.click('#payGo'); await p.waitForTimeout(700); await shot('pay-done');
  await p.evaluate(() => openStart('shabbat')); await p.waitForTimeout(300);
  await p.fill('#sm0', 'כהן אברהם'); await p.fill('#sa0', '180'); await p.fill('#sn0', 'לזכות המשפחה');
  await p.fill('#sm1', 'לוי יצחק'); await p.fill('#sa1', '52');
  await p.click('#shGo'); await p.waitForTimeout(700); await shot('shabbat-done');
  // רישום שבת עם שם חדש: חלון, טלפון, וכרטיס חדש
  await p.evaluate(() => openStart('shabbat')); await p.waitForTimeout(300);
  await p.fill('#sp', 'מקץ'); await p.fill('#sm0', 'שמעון חדשי'); await p.fill('#sa0', '72');
  await p.click('#shGo'); await p.waitForSelector('#npOk'); await shot('shabbat-newperson');
  await p.fill('#npP', '0521112233'); await p.click('#npOk'); await p.waitForTimeout(700); await shot('shabbat-newperson-done');
  if (!(await p.evaluate(() => (document.querySelector('#res .ok') || {}).textContent || '')).includes('שמעון חדשי')) errs.push('shabbat: new card not reported');
  // עריכה וביטול אירוע
  await p.evaluate(() => openStart('evlist')); await p.waitForTimeout(500); await shot('evlist');
  await p.evaluate(() => go('evedit', 0)); await p.waitForTimeout(300); await p.fill('#xpr', '900'); await shot('evedit');
  await p.click('#xGo'); await p.waitForTimeout(800); if (!(await p.$('#ell'))) errs.push('evedit: did not return to list');
  await p.evaluate(() => { cancelEv(0) }); await p.waitForSelector('#mYes'); await shot('evcancel'); await p.click('#mYes'); await p.waitForTimeout(800);
  // קבלה לשם חדש: חלון עם אפשרות משלם חיצוני
  await p.evaluate(() => openStart('pay')); await p.waitForTimeout(300);
  await p.fill('#pm', 'ראובן חדשני'); await p.fill('#pa', '100'); await p.click('#payGo'); await p.waitForSelector('#npEx'); await shot('pay-newperson');
  await p.fill('#npP', '0531112233'); await p.click('#npOk'); await p.waitForTimeout(900); await shot('pay-newperson-done');
  if (!(await p.evaluate(() => (document.querySelector('#res .ok') || {}).textContent || '')).includes('ראובן חדשני')) errs.push('pay: new card not reported');
  await p.evaluate(() => openStart('evform')); await p.waitForTimeout(300);
  await p.fill('#ep', 'ישראלי יעקב'); await p.fill('#epr', '800'); await p.click('#evGo'); await p.waitForTimeout(600); await shot('evform-done');
  // אירוע למתפלל שלא ברשימה: נפתח חלון – טלפון חובה, ואז נשמר עם כרטיס חדש
  await p.evaluate(() => openStart('evform')); await p.waitForTimeout(300);
  await p.fill('#ep', 'פלוני אלמוני חדש'); await p.fill('#epr', '300'); await p.click('#evGo'); await p.waitForSelector('#npOk'); await shot('evform-newperson');
  await p.click('#npOk'); await p.waitForTimeout(200); if (!(await p.$('#npE .err'))) errs.push('new person: phone was not required');
  await p.fill('#npP', '0501234567'); await p.click('#npOk'); await p.waitForTimeout(600); await shot('evform-newperson-done');
  if (!(await p.evaluate(() => (document.querySelector('#res .ok') || {}).textContent || '')).includes('כרטיס')) errs.push('new person: event not saved with new card');
  // מחירון: המחיר מתמלא לפי סוג האירוע, ומחיר שהוקלד ידנית לא נדרס
  await p.evaluate(() => openStart('evform')); await p.waitForTimeout(300);
  for (const [k, pr] of [['אזכרה / כיבוד', '200'], ['אזכרה / סעודה', '1600'], ['שבת חתן בוקר', '1600'], ['ברית', '']]) {
    await p.selectOption('#ek', k); const g = await p.inputValue('#epr'); if (g !== pr) errs.push('price ' + k + ': ' + g);
  }
  await p.fill('#epr', '750'); await p.selectOption('#ek', 'אזכרה / כיבוד');
  if (await p.inputValue('#epr') !== '750') errs.push('price: typed value overwritten');
  // טופס הזמנת אירוע – המנוע מדומה, שום דבר לא נשלח
  const f = await b.newPage({ viewport: { width: 400, height: 860 }, deviceScaleFactor: 2, locale: 'he-IL' });
  f.on('pageerror', e => errs.push('event form: ' + e));
  let sent = null;
  await f.route('https://script.google.com/**', r => { sent = JSON.parse(r.request().postData()); r.fulfill({ contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ ok: true, result: { price: 1600 } }) }); });
  await f.goto('file://' + path.join(root, 'event.html'));
  await f.screenshot({ path: path.join(out, 'web-event-form.png'), fullPage: true });
  const errTxt = () => f.textContent('#err');
  await f.click('#go'); if (!(await errTxt()).includes('סוג')) errs.push('event form: type not required');
  await f.check('[name=t][value="2"]');
  const nx = (day) => { const d = new Date(Date.now() + 7 * 864e5); while (d.getUTCDay() !== day) d.setUTCDate(d.getUTCDate() + 1); return d.toISOString().slice(0, 10); };
  await f.fill('#dt', nx(2)); await f.click('#go'); if (!(await errTxt()).includes('שבת')) errs.push('event form: weekday accepted for shabbat chatan');
  await f.fill('#dt', nx(6)); await f.fill('#fn', 'ישראל'); await f.fill('#ln', 'ישראלי'); await f.fill('#ph', '050-1234567');
  await f.click('#go'); if (!(await errTxt()).includes('החתן')) errs.push('event form: groom not required');
  if (sent) errs.push('event form: sent before valid');
  await f.fill('#gr', 'דוד'); await f.fill('#gs', '60'); await f.screenshot({ path: path.join(out, 'web-event-form-filled.png'), fullPage: true });
  await f.click('#go'); await f.waitForSelector('.ok'); await f.screenshot({ path: path.join(out, 'web-event-form-done.png'), fullPage: true });
  if (!sent || sent.fn !== 'eventForm' || sent.args[0].type !== 'שבת חתן בוקר' || sent.args[0].phone !== '0501234567' || sent.args[0].groom !== 'דוד') errs.push('event form: bad payload ' + JSON.stringify(sent));
  await f.close();
  await p.evaluate(() => openStart('payroll')); await p.waitForTimeout(300);
  await p.click('#wGo'); await p.waitForTimeout(300); await shot('payroll-ask'); await p.click('#mYes'); await p.waitForTimeout(600); await shot('payroll-done');
  await p.evaluate(() => openStart('debtors')); await p.waitForTimeout(500);
  await p.evaluate(() => roundStart()); await p.waitForTimeout(500); await shot('round');
  await p.setViewportSize({ width: 1280, height: 820 });
  await p.evaluate(() => openStart('home')); await p.waitForTimeout(600);
  await p.screenshot({ path: path.join(out, 'web-desktop-home.png') });
  await b.close();
  fs.writeFileSync(path.join(out, 'web-report.json'), JSON.stringify({ ok: !errs.length, errors: errs }, null, 2));
  if (errs.length) { console.error(errs.join('\n')); process.exit(1); }
  console.log('web test ok');
})().catch(e => { console.error(e); process.exit(1); });
