'use strict';
/*
 * עדת ישורון – אפליקציה למחשב (Windows).
 * חלון קטן סביב אתר בית הכנסת (אותו אתר שהטלפון פותח).
 * אין בה שום כתובת מנוע, קוד או פרט אישי: את החיבור לגיליון מכניסים במסך ⚙️ של האתר,
 * והוא נשמר אצל האתר עצמו במחשב, כמו בדפדפן.
 */
const { app, BrowserWindow, Menu, shell, session, dialog, Notification } = require('electron');
const path = require('path');
const fs = require('fs');

const APP_ID = 'com.oferhed.edatyeshurun.desktop';
const SITE = 'https://oferhed-tech.github.io/edat-yeshurun/';
const EXTERNAL_SCHEMES = new Set(['http:', 'https:', 'mailto:', 'tel:', 'sms:', 'whatsapp:']);
const ICON = path.join(__dirname, 'icon.ico');

// מצב בדיקה אוטומטית (רק כשמשתנה הסביבה מוגדר, בבנייה בגיטהאב): עובר על המסכים במצב הדגמה ומצלם
const SELFTEST_DIR = process.env.EY_SELFTEST_DIR || '';
const SELFTEST_SITE = process.env.EY_SELFTEST_SITE || '';

let win = null, quitting = false;

// יומן הפעלה קטן (בתיקיית הנתונים של האפליקציה) כדי שאפשר יהיה לדעת למה היא לא נפתחה
function log(msg) {
  try {
    const f = path.join(app.getPath('userData'), 'startup.log');
    fs.mkdirSync(path.dirname(f), { recursive: true });
    fs.appendFileSync(f, new Date().toISOString() + ' ' + msg + '\n');
  } catch (e) {}
}
process.on('uncaughtException', (e) => {
  log('ERROR ' + (e && e.stack || e));
  try { dialog.showErrorBox('עדת ישורון', 'האפליקציה נתקלה בשגיאה בפתיחה:\n' + (e && e.message || e)); } catch (x) {}
});
// בלי האצת גרפיקה: במחשבים עם כרטיס מסך או דרייבר בעייתי החלון נשאר שקוף/לא מופיע
app.disableHardwareAcceleration();

const cfgFile = () => path.join(app.getPath('userData'), 'window.json');
function readCfg() { try { return JSON.parse(fs.readFileSync(cfgFile(), 'utf8')); } catch (e) { return {}; } }
function writeCfg(c) { try { fs.mkdirSync(path.dirname(cfgFile()), { recursive: true }); fs.writeFileSync(cfgFile(), JSON.stringify(c)); } catch (e) {} }

function siteUrl() { return SELFTEST_DIR && SELFTEST_SITE ? SELFTEST_SITE : SITE; }
function sameSite(u) {
  try {
    const a = new URL(u), b = new URL(siteUrl());
    if (a.protocol === 'file:') return b.protocol === 'file:';
    return a.origin === b.origin && a.pathname.startsWith('/edat-yeshurun');
  } catch (e) { return false; }
}

if (!SELFTEST_DIR && !app.requestSingleInstanceLock()) {
  log('another copy is already running, passing the focus to it');
  app.quit();
} else {
  app.on('second-instance', () => {
    log('second launch: showing the window');
    if (!win || win.isDestroyed()) { if (app.isReady()) createMain(); return; }
    if (win.isMinimized()) win.restore();
    win.show(); win.focus();
  });
}
app.setAppUserModelId(APP_ID);

function openOutside(url) {
  let u;
  try { u = new URL(url); } catch (e) { return; }
  if (!EXTERNAL_SCHEMES.has(u.protocol)) return;
  // וואטסאפ: אם WhatsApp למחשב מותקן – פותחים שם, אחרת בדפדפן
  if (u.protocol === 'https:' && /(^|\.)wa\.me$/.test(u.hostname)) {
    let hasApp = false;
    try { hasApp = !!app.getApplicationNameForProtocol('whatsapp://'); } catch (e) {}
    if (hasApp) {
      const phone = u.pathname.replace(/\D/g, '');
      const text = u.searchParams.get('text') || '';
      url = 'whatsapp://send?' + (phone ? 'phone=' + phone + '&' : '') + 'text=' + encodeURIComponent(text);
    }
  }
  shell.openExternal(url).catch(() => {});
}

function createMain() {
  const c = readCfg();
  let b = c.bounds || {};
  // אם המיקום השמור כבר לא על אף מסך (למשל מסך שני שנותק) – פותחים במרכז
  try {
    const { screen } = require('electron');
    const onScreen = b.x !== undefined && screen.getAllDisplays().some(d => {
      const a = d.workArea; return b.x < a.x + a.width - 100 && b.x + (b.width || 0) > a.x + 100 && b.y >= a.y - 20 && b.y < a.y + a.height - 100;
    });
    if (!onScreen) b = { width: b.width, height: b.height };
  } catch (e) { b = {}; }
  win = new BrowserWindow({
    width: b.width || 1180, height: b.height || 820, x: b.x, y: b.y, minWidth: 380, minHeight: 520, center: b.x === undefined,
    title: 'בית הכנסת עדת ישורון', icon: ICON, backgroundColor: '#0c1b36', show: !SELFTEST_DIR,
    webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true, spellcheck: true }
  });
  if (c.maximized && !SELFTEST_DIR) win.maximize();
  win.once('ready-to-show', () => { log('window ready'); if (!win.isVisible()) win.show(); });
  win.webContents.on('render-process-gone', (e, d) => { log('page crashed: ' + d.reason); if (!quitting) win.reload(); });
  const wc = win.webContents;
  wc.setUserAgent(wc.getUserAgent().replace(/\s*Electron\/\S+/, '').replace(/\s*edat-yeshurun-desktop\/\S+/, ''));
  wc.setWindowOpenHandler(({ url }) => { if (!sameSite(url)) openOutside(url); return { action: 'deny' }; });
  // תפריט קליק ימני (גזירה / העתקה / הדבקה) – בלעדיו אי אפשר להדביק עם העכבר, למשל את קוד הגישה
  wc.on('context-menu', (e, p) => {
    const f = p.editFlags || {};
    const items = [];
    if (p.isEditable) items.push({ label: 'גזירה', role: 'cut', enabled: !!f.canCut }, { label: 'העתקה', role: 'copy', enabled: !!f.canCopy }, { label: 'הדבקה', role: 'paste', enabled: !!f.canPaste }, { type: 'separator' }, { label: 'בחירת הכל', role: 'selectAll' });
    else if (p.selectionText) items.push({ label: 'העתקה', role: 'copy' });
    if (items.length) Menu.buildFromTemplate(items).popup({ window: win });
  });
  wc.on('will-navigate', (e, url) => { if (sameSite(url)) return; e.preventDefault(); openOutside(url); });
  wc.on('did-fail-load', (e, code, desc, url, isMain) => {
    if (!isMain || code === -3) return;
    win.loadFile(path.join(__dirname, 'offline.html'));
  });
  win.on('close', () => {
    if (SELFTEST_DIR) return;
    const maximized = win.isMaximized();
    writeCfg({ maximized, bounds: maximized ? (readCfg().bounds || {}) : win.getBounds() });
  });
  // תמיד לטעון את הגרסה האחרונה של האתר (לא מהזיכרון של המחשב)
  session.defaultSession.clearCache().catch(() => {}).then(() => win.loadURL(siteUrl() + (SELFTEST_DIR ? '#demo' : '')).catch(() => {}));
  return win;
}

function buildMenu() {
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    { label: 'קובץ', submenu: [
      { label: 'הדפסה', accelerator: 'CmdOrCtrl+P', click: () => win && win.webContents.print({}) },
      { label: 'בדיקת עדכונים', click: () => checkUpdates(true) },
      { type: 'separator' },
      { label: 'יציאה', accelerator: 'CmdOrCtrl+Q', click: () => { quitting = true; app.quit(); } }
    ] },
    { label: 'עריכה', submenu: [
      { role: 'undo', label: 'בטל' }, { role: 'redo', label: 'בצע שוב' }, { type: 'separator' },
      { role: 'cut', label: 'גזור' }, { role: 'copy', label: 'העתק' }, { role: 'paste', label: 'הדבק' }, { role: 'selectAll', label: 'בחר הכול' }
    ] },
    { label: 'תצוגה', submenu: [
      { role: 'reload', label: 'רענן' }, { role: 'forceReload', label: 'רענון מלא', accelerator: 'CmdOrCtrl+Shift+R' }, { type: 'separator' },
      { role: 'zoomIn', label: 'הגדל', accelerator: 'CmdOrCtrl+=' }, { role: 'zoomOut', label: 'הקטן' }, { role: 'resetZoom', label: 'גודל רגיל' },
      { type: 'separator' }, { role: 'togglefullscreen', label: 'מסך מלא' }
    ] },
    { label: 'עזרה', submenu: [
      { label: 'אודות', click: () => dialog.showMessageBox(win || undefined, { type: 'info', title: 'עדת ישורון', message: 'בית הכנסת עדת ישורון – אפליקציה למחשב', detail: 'גרסה ' + app.getVersion(), buttons: ['סגור'] }) }
    ] }
  ]));
}

/* ---------- עדכונים אוטומטיים מגיטהאב ---------- */
let updater = null;
function setupUpdater() {
  if (!app.isPackaged || SELFTEST_DIR) return;
  try { updater = require('electron-updater').autoUpdater; } catch (e) { return; }
  updater.autoDownload = true;
  updater.autoInstallOnAppQuit = true;
  updater.disableDifferentialDownload = true;
  updater.on('update-downloaded', (info) => {
    if (!Notification.isSupported()) return;
    const n = new Notification({ title: 'יש גרסה חדשה של עדת ישורון', body: 'גרסה ' + info.version + ' תותקן בפתיחה הבאה. לחיצה כאן מתקינה עכשיו.' });
    n.on('click', () => { quitting = true; setImmediate(() => updater.quitAndInstall(true, true)); });
    n.show();
  });
  updater.on('error', () => {});
  setTimeout(() => checkUpdates(false), 20000);
  setInterval(() => checkUpdates(false), 6 * 3600 * 1000);
}
async function checkUpdates(manual) {
  if (!updater) {
    if (manual) dialog.showMessageBox(win || undefined, { type: 'info', title: 'עדת ישורון', message: 'עדכונים נבדקים רק בגרסה המותקנת.', buttons: ['סגור'] });
    return;
  }
  try {
    const r = await updater.checkForUpdates();
    if (manual) {
      const newer = r && r.updateInfo && r.updateInfo.version !== app.getVersion();
      dialog.showMessageBox(win || undefined, { type: 'info', title: 'עדת ישורון', message: newer ? 'נמצאה גרסה ' + r.updateInfo.version + ', היא יורדת עכשיו.' : 'יש לך את הגרסה האחרונה (' + app.getVersion() + ').', buttons: ['סגור'] });
    }
  } catch (e) {
    if (manual) dialog.showMessageBox(win || undefined, { type: 'warning', title: 'עדת ישורון', message: 'לא הצלחתי לבדוק עדכונים כרגע.', buttons: ['סגור'] });
  }
}

/* ---------- בדיקה אוטומטית: מעבר על המסכים במצב הדגמה וצילום ---------- */
async function selfTest() {
  const out = SELFTEST_DIR; fs.mkdirSync(out, { recursive: true });
  const report = { ok: true, errors: [], shots: [] };
  const wait = (ms) => new Promise(r => setTimeout(r, ms));
  win.webContents.on('console-message', (e, level, msg) => { if (level >= 3) report.errors.push('console: ' + msg); });
  const js = (code) => win.webContents.executeJavaScript(code, true);
  try {
    for (let i = 0; i < 60; i++) { if (await js('document.body && document.body.dataset.ready === "1"').catch(() => false)) break; await wait(500); }
    if (!(await js('document.body.dataset.ready === "1"'))) throw new Error('האתר לא נטען');
    const screens = ['home', 'shabbat', 'pay', 'aliyah', 'people', 'card', 'debtors', 'events', 'evform', 'hall', 'reports', 'expense', 'payroll', 'more', 'setup'];
    for (const s of screens) {
      await js('openStart(' + JSON.stringify(s) + ')');
      await wait(900);
      const err = await js('document.body.dataset.jserror || (document.querySelector("#main .err") ? document.querySelector("#main .err").textContent : "")');
      if (err) report.errors.push(s + ': ' + err);
      const img = await win.webContents.capturePage();
      fs.writeFileSync(path.join(out, 'win-' + s + '.png'), img.toPNG());
      report.shots.push(s);
    }
  } catch (e) { report.errors.push(String(e && e.message || e)); }
  report.ok = report.errors.length === 0;
  fs.writeFileSync(path.join(out, 'win-report.json'), JSON.stringify(report, null, 2));
  quitting = true; app.exit(report.ok ? 0 : 1);
}

log('start ' + app.getVersion());
app.whenReady().then(() => {
  log('ready');
  session.defaultSession.setPermissionRequestHandler((wc, permission, cb) => cb(['clipboard-sanitized-write', 'fullscreen'].includes(permission)));
  buildMenu();
  createMain();
  setupUpdater();
  if (SELFTEST_DIR) { win.setSize(1180, 820); selfTest(); }
  else { win.show(); win.focus(); }
}).catch(e => { log('ERROR ' + (e && e.stack || e)); dialog.showErrorBox('עדת ישורון', 'האפליקציה לא הצליחה להיפתח:\n' + (e && e.message || e)); });
app.on('window-all-closed', () => app.quit());
