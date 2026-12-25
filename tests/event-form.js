// בדיקת טופס הזמנת אירוע (event.html) מול מנוע מדומה – שום דבר לא נשלח לגיליון.
const { chromium } = require('playwright'), path = require('path'), fs = require('fs'), A = require('assert');
(async () => {
  const root = path.resolve(process.argv[2] || '.'), out = path.resolve(process.argv[3] || 'shots');
  fs.mkdirSync(out, { recursive: true });
  const b = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {});
  const f = await b.newPage({ viewport: { width: 400, height: 860 }, deviceScaleFactor: 2, locale: 'he-IL' });
  const errs = []; f.on('pageerror', e => errs.push(String(e)));
  let sent = null, busy = [];
  await f.route('https://script.google.com/**', r => {
    const q = JSON.parse(r.request().postData()); if (q.fn === 'eventForm') sent = q.args[0];
    r.fulfill({ contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ ok: true, result: q.fn === 'eventDateCheck' ? { busy } : { price: 1 } }) });
  });
  const nx = (day, w = 1) => { const d = new Date(Date.now() + w * 7 * 864e5); while (d.getUTCDay() !== day) d.setUTCDate(d.getUTCDate() + 1); return d.toISOString().slice(0, 10); };
  const pick = async t => f.evaluate(t => document.querySelector('[name=t][value="' + EVENT_PRICES.findIndex(p => p.type === t) + '"]').click(), t);
  const go = async want => { await f.click('#go'); A.ok((await f.textContent('#err')).includes(want), want + ' / ' + await f.textContent('#err')); A.equal(sent, null); };
  const av = async (d, want) => { await f.fill('#dt', d); await f.waitForFunction(w => document.getElementById('av').textContent.includes(w), want, { timeout: 5000 }); };
  await f.goto('file://' + path.join(root, 'event.html'));
  await f.screenshot({ path: path.join(out, 'web-event-form.png'), fullPage: true });
  await go('סוג');
  await pick('בר מצווה יום חול / כיבוד'); await av(nx(6), 'התאריך פנוי'); await go('יום חול');
  await pick('שבת חתן חתונה / סעודה'); await av(nx(2), 'התאריך פנוי'); await go('יום שבת');
  await f.fill('#fn', 'ישראל'); await f.fill('#ln', 'ישראלי'); await f.fill('#ph', '050-1234567');
  busy = [{ start: '', end: '' }]; await av(nx(6), 'התאריך תפוס'); await go('תפוס');
  busy = [{ start: '18:00', end: '22:00' }]; await av(nx(6, 2), 'תפוס חלקית'); await go('תפוס חלקית');
  await f.fill('#ts', '17:00'); await f.fill('#te', '19:00'); await go('תפוסות');
  await f.screenshot({ path: path.join(out, 'web-event-form-busy.png'), fullPage: true });
  await f.fill('#ts', '09:00'); await f.fill('#te', '12:00');
  A.ok((await f.textContent('#av')).includes('פנויות'));
  await go('שם החתן'); await f.fill('#gr', 'דוד'); await f.click('#go'); await f.waitForSelector('.ok');
  await f.screenshot({ path: path.join(out, 'web-event-form-done.png'), fullPage: true });
  A.equal(sent.type, 'שבת חתן חתונה / סעודה'); A.equal(sent.phone, '0501234567'); A.equal(sent.groom, 'דוד');
  // ברית ללא סעודה – ללא עלות
  sent = null; busy = []; await f.goto('file://' + path.join(root, 'event.html')); await pick('ברית ללא סעודה');
  A.equal(await f.textContent('#sumP'), 'ללא עלות'); A.ok(await f.isHidden('#grW'));
  await av(nx(3), 'התאריך פנוי'); await f.fill('#fn', 'א'); await f.fill('#ln', 'ב'); await f.fill('#ph', '0501234567'); await f.click('#go'); await f.waitForSelector('.ok');
  A.ok((await f.textContent('.ok')).includes('ללא עלות')); A.deepEqual(errs, []);
  await b.close(); console.log('event form ok');
})().catch(e => { console.error(e); process.exit(1); });
