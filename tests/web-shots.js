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
  await p.click('#payGo'); await p.waitForSelector('.mask #mYes'); await shot('pay-summary');
  await p.click('.mask #mYes'); await p.waitForTimeout(700); await shot('pay-done');
  await p.evaluate(() => openStart('shabbat')); await p.waitForTimeout(300);
  await p.fill('#sm0', 'כהן אברהם'); await p.fill('#sa0', '180'); await p.fill('#sn0', 'לזכות המשפחה');
  await p.fill('#sm1', 'לוי יצחק'); await p.fill('#sa1', '52');
  await p.click('#shGo'); await p.waitForTimeout(700); await shot('shabbat-done');
  // רישום שבת עם שם חדש: חלון, טלפון, וכרטיס חדש
  await p.evaluate(() => openStart('shabbat')); await p.waitForTimeout(300);
  await p.fill('#sp', 'מקץ'); await p.fill('#sm0', 'שמעון חדשי'); await p.fill('#sa0', '72');
  await p.waitForSelector('#npOk'); await shot('shabbat-newperson');
  await p.fill('#npP', '0521112233'); await p.click('#npOk'); await p.waitForTimeout(500);
  await p.click('#shGo'); await p.waitForTimeout(700); await shot('shabbat-newperson-done');
  if (!(await p.evaluate(() => (document.querySelector('#res .ok') || {}).textContent || '')).includes('שמעון חדשי')) errs.push('shabbat: new card not reported');
  // שם חדש: החלון נפתח כבר כשעוזבים את שדה השם (בלי ללחוץ שמור) – רישום שבת ועלייה בודדת
  await p.evaluate(() => openStart('shabbat')); await p.waitForTimeout(300);
  await p.fill('#sm2', 'גדליה חדשן'); await p.dispatchEvent('#sm2', 'change'); await p.waitForSelector('#npOk', { timeout: 3000 }).catch(() => errs.push('shabbat: popup did not open on leaving the name field'));
  await shot('shabbat-leave-popup');
  if (await p.$('#npOk')) { await p.fill('#npP', '0541112233'); await p.click('#npOk'); await p.waitForTimeout(600);
    if (await p.inputValue('#sm2') !== 'גדליה חדשן') errs.push('shabbat: name field not kept after new card');
    if (!(await p.evaluate(() => D.members.includes('גדליה חדשן')))) errs.push('shabbat: new card not in list'); }
  await p.evaluate(() => openStart('aliyah')); await p.waitForTimeout(300);
  await p.fill('#am', 'נחמיה חדשני'); await p.dispatchEvent('#am', 'change'); await p.waitForSelector('#npOk', { timeout: 3000 }).catch(() => errs.push('aliyah: popup did not open on leaving the name field'));
  await shot('aliyah-leave-popup');
  if (await p.$('#npNo')) await p.click('#npNo');
  await p.fill('#aa', '36'); await p.click('#alGo'); await p.waitForSelector('#npOk', { timeout: 3000 }).catch(() => errs.push('aliyah: popup did not open on save'));
  if (await p.$('#npOk')) { await p.fill('#npP', '0551112233'); await p.click('#npOk'); await p.waitForTimeout(700); }
  if (!(await p.evaluate(() => (document.querySelector('#res .ok') || {}).textContent || '')).includes('נשמר')) errs.push('aliyah: not saved after new card');
  await shot('aliyah-newperson-done');
  // עלייה בודדת ואז קבלה: החיוב של העלייה מסומן והסכום מלא, גם בלי הערה וגם עם הערה
  for (const note of ['', 'לזכות המשפחה']) {
    await p.evaluate(() => openStart('aliyah')); await p.waitForTimeout(300);
    await p.fill('#am', 'כהן אברהם'); await p.selectOption('#aty', 'לוי'); await p.fill('#aa', '52'); await p.fill('#an', note);
    await p.click('#alGo'); await p.waitForTimeout(600); await shot('aliyah-done' + (note ? '-note' : ''));
    await p.click('#res .btn.gold'); await p.waitForTimeout(700); await shot('aliyah-receipt' + (note ? '-note' : ''));
    if (await p.inputValue('#pm') !== 'כהן אברהם' || !(await p.isChecked('#ck0')) || await p.isChecked('#ck1') || await p.inputValue('#pa') !== '52') errs.push('aliyah: receipt screen not prefilled');
    await p.click('#payGo'); await p.waitForSelector('.mask #mYes'); await p.click('.mask #mYes'); await p.waitForTimeout(700);
    if (!(await p.evaluate(() => (document.querySelector('#res .ok') || {}).textContent || '')).includes('קבלה מס')) errs.push('aliyah: receipt not produced');
  }
  // התאמת החיוב: לפי סוג, סכום ותאריך. בלי התאמה ברורה לא מסומן כלום
  const m = await p.evaluate(() => { const al = { type: 'כהן יום חול בוקר', detail: 'שמות', date: '2026-12-28', amount: 50 };
    const t = L => { ITEMS = L.map(l => ({ label: l, amount: 50 })); return findAl(al); };
    return [t(['כהן יום חול בוקר ויחי (21/12)', 'כהן יום חול בוקר שמות (28/12)']), t(['כהן יום חול בוקר ויחי (21/12)']), t(['לוי שמות (28/12)']), t([])].join(); });
  if (m !== '1,-1,-1,-1') errs.push('aliyah: charge matching ' + m);
  // עריכה וביטול אירוע
  await p.evaluate(() => openStart('evlist')); await p.waitForTimeout(500); await shot('evlist');
  await p.evaluate(() => go('evedit', 0)); await p.waitForTimeout(300); await p.fill('#xpr', '900'); await shot('evedit');
  await p.click('#xGo'); await p.waitForTimeout(800); if (!(await p.$('#ell'))) errs.push('evedit: did not return to list');
  await p.evaluate(() => { cancelEv(0) }); await p.waitForSelector('#mYes'); await shot('evcancel'); await p.click('#mYes'); await p.waitForTimeout(800);
  // קבלה לשם חדש: חלון עם אפשרות משלם חיצוני
  await p.evaluate(() => openStart('pay')); await p.waitForTimeout(300);
  await p.fill('#pm', 'ראובן חדשני'); await p.dispatchEvent('#pm', 'change'); await p.waitForSelector('#npEx'); await shot('pay-newperson');
  await p.fill('#npP', '0531112233'); await p.click('#npOk'); await p.waitForTimeout(700);
  await p.fill('#pa', '100'); await p.click('#payGo'); await p.waitForSelector('.mask #mYes'); await p.click('.mask #mYes'); await p.waitForTimeout(900); await shot('pay-newperson-done');
  if (!(await p.evaluate(() => (document.querySelector('#res .ok') || {}).textContent || '')).includes('ראובן חדשני')) errs.push('pay: new card not reported');
  await p.evaluate(() => openStart('evform')); await p.waitForTimeout(300);
  await p.fill('#ep', 'ישראלי יעקב'); await p.fill('#epr', '800'); await p.click('#evGo'); await p.waitForTimeout(600); await shot('evform-done');
  // אירוע למתפלל שלא ברשימה: נפתח חלון – טלפון חובה, ואז נשמר עם כרטיס חדש
  await p.evaluate(() => openStart('evform')); await p.waitForTimeout(300);
  await p.fill('#ep', 'פלוני אלמוני חדש'); await p.fill('#epr', '300'); await p.waitForSelector('#npOk'); await shot('evform-newperson');
  await p.click('#npOk'); await p.waitForTimeout(200); if (!(await p.$('#npE .err'))) errs.push('new person: phone was not required');
  await p.fill('#npP', '0501234567'); await p.click('#npOk'); await p.waitForTimeout(500);
  await p.click('#evGo'); await p.waitForTimeout(600); await shot('evform-newperson-done');
  if (!(await p.evaluate(() => (document.querySelector('#res .ok') || {}).textContent || '')).includes('כרטיס')) errs.push('new person: event not saved with new card');
  // מחירון: המחיר מתמלא לפי סוג האירוע, ומחיר שהוקלד ידנית לא נדרס
  await p.evaluate(() => openStart('evform')); await p.waitForTimeout(300);
  for (const [k, pr] of [['אזכרה / כיבוד', '200'], ['אזכרה / סעודה', '1600'], ['בר מצווה יום חול / כיבוד', '500'], ['שבת חתן חתונה / סעודה', '1600'], ['ברית / סעודה', '2000'], ['ברית ללא סעודה', '']]) {
    await p.selectOption('#ek', k); const g = await p.inputValue('#epr'); if (g !== pr) errs.push('price ' + k + ': ' + g);
  }
  await p.fill('#epr', '750'); await p.selectOption('#ek', 'אזכרה / כיבוד');
  if (await p.inputValue('#epr') !== '750') errs.push('price: typed value overwritten');
  // זמינות: בנתוני ההדגמה יש אירוע ביום מסוים בחודש
  await p.evaluate(async () => { const t = todayISO(), h = await call('getHallMonth', 0, 0); $('ed').value = t.slice(0, 8) + ('0' + h[0].day).slice(-2); await evFree(); });
  if (!(await p.textContent('#evfr')).includes('תפוס')) errs.push('availability: busy date not shown');
  await shot('evform-busy');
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
