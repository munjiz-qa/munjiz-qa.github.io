// كيدز تيوب على الكمبيوتر: نافذة آمنة للأطفال تعرض كيدز تيوب وحدها، ولا تسمح بالخروج إلى أي موقع آخر.
const { app, BrowserWindow, shell, session, Menu } = require('electron');
const path = require('path');
const HOME = 'https://munjiz-qa.github.io/kidstube/';
const ALLOWED = [/^https:\/\/munjiz-qa\.github\.io\/kidstube\//, /^https:\/\/www\.youtube(-nocookie)?\.com\/(embed|iframe_api|s\/)/];
if (!app.requestSingleInstanceLock()) app.quit();
function create() {
  const win = new BrowserWindow({
    width: 1280, height: 820, minWidth: 380, minHeight: 600, title: 'كيدز تيوب', backgroundColor: '#2f2a7a',
    icon: path.join(__dirname, '..', 'icon.png'), autoHideMenuBar: true,
    webPreferences: { contextIsolation: true, sandbox: true, spellcheck: false }
  });
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', (e, url) => { if (!ALLOWED.some(r => r.test(url))) { e.preventDefault(); if (/^mailto:/.test(url)) shell.openExternal(url); } });
  win.webContents.on('did-fail-load', (e, code, desc, url, isMain) => { if (isMain && code !== -3) win.loadFile(path.join(__dirname, '..', 'www', 'offline.html')); });
  win.loadURL(HOME);
}
app.whenReady().then(() => {
  Menu.setApplicationMenu(null);
  session.defaultSession.setPermissionRequestHandler((wc, perm, cb) => cb(['fullscreen'].includes(perm)));
  create();
  app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) create(); });
});
app.on('second-instance', () => { const w = BrowserWindow.getAllWindows()[0]; if (w) { if (w.isMinimized()) w.restore(); w.focus(); } });
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
