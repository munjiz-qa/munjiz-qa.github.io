// تدريب محاضرة السكري على الكمبيوتر: يعمل من ملفاته المضمّنة دون إنترنت.
const { app, BrowserWindow, protocol, net, shell, session, Menu } = require('electron');
const path = require('path'), fs = require('fs'), { pathToFileURL } = require('url');
protocol.registerSchemesAsPrivileged([{ scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true } }]);
const ROOT = path.join(__dirname, '..', 'www');
function openPdf() {
  const out = path.join(app.getPath('temp'), 'Diabetes-Lecture-Map.pdf');
  try { fs.writeFileSync(out, fs.readFileSync(path.join(ROOT, 'lecture-map.pdf'))); } catch (e) { if (!fs.existsSync(out)) return; }
  shell.openPath(out);
}
function create() {
  const win = new BrowserWindow({ width: 1100, height: 820, minWidth: 360, minHeight: 560, title: 'منجز - تدريب السكري', autoHideMenuBar: true, icon: path.join(ROOT, 'icon-512.png'),
    webPreferences: { contextIsolation: true, sandbox: true, spellcheck: false } });
  win.webContents.setWindowOpenHandler(({ url }) => { if (url === 'app://trainer/lecture-map.pdf') openPdf(); else if (/^https:/.test(url)) shell.openExternal(url); return { action: 'deny' }; });
  win.webContents.on('will-navigate', (e, url) => { if (!url.startsWith('app://trainer/')) e.preventDefault(); });
  win.loadURL('app://trainer/index.html');
}
if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.whenReady().then(() => {
    Menu.setApplicationMenu(null);
    protocol.handle('app', req => {
      const p = path.normalize(path.join(ROOT, decodeURIComponent(new URL(req.url).pathname)));
      return p.startsWith(ROOT + path.sep) ? net.fetch(pathToFileURL(p).toString()) : new Response('', { status: 403 });
    });
    session.defaultSession.setPermissionRequestHandler((w, p, cb) => cb(false));
    create();
  });
  app.on('second-instance', () => { const w = BrowserWindow.getAllWindows()[0]; if (w) { if (w.isMinimized()) w.restore(); w.focus(); } });
  app.on('window-all-closed', () => app.quit());
}
