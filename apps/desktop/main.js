// Bimzi desktop: a window onto https://bimzi.live with voice, camera and screen share allowed,
// a tray icon, one window per computer, and automatic updates from GitHub Releases.
const { app, BrowserWindow, Menu, Tray, desktopCapturer, session, shell, nativeImage } = require('electron');
const path = require('path');
const fs = require('fs');

const APP_URL = process.env.BIMZI_URL || 'https://bimzi.live/app';
const ORIGIN = new URL(APP_URL).origin;
const STATE_FILE = path.join(app.getPath('userData'), 'window.json');

let win = null;
let tray = null;
let quitting = false;

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (!win) return;
    if (win.isMinimized()) win.restore();
    win.show();
    win.focus();
  });
}

function loadBounds() {
  try { return JSON.parse(fs.readFileSync(STATE_FILE, 'utf8')); } catch { return { width: 1280, height: 800 }; }
}
function saveBounds() {
  if (!win || win.isMinimized()) return;
  try { fs.writeFileSync(STATE_FILE, JSON.stringify({ ...win.getBounds(), maximized: win.isMaximized() })); } catch { /* not important */ }
}

function createWindow() {
  const b = loadBounds();
  win = new BrowserWindow({
    ...b,
    minWidth: 940,
    minHeight: 560,
    backgroundColor: '#000000',
    title: 'Bimzi',
    icon: path.join(__dirname, 'icons', 'icon.png'),
    autoHideMenuBar: true,
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      sandbox: true,
      backgroundThrottling: false, // keep voice smooth when the window is in the background
    },
  });
  if (b.maximized) win.maximize();
  win.once('ready-to-show', () => win.show());
  win.loadURL(APP_URL);

  // No internet: show a small page that retries by itself.
  win.webContents.on('did-fail-load', (_e, code, _desc, url, isMain) => {
    if (isMain && code !== -3) win.loadFile(path.join(__dirname, 'offline.html'), { query: { url: url || APP_URL } });
  });

  // Links to other sites open in the normal browser; Bimzi pages stay in the app.
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith(ORIGIN)) { win.loadURL(url); return { action: 'deny' }; }
    shell.openExternal(url);
    return { action: 'deny' };
  });
  win.webContents.on('will-navigate', (e, url) => {
    if (!url.startsWith(ORIGIN) && !url.startsWith('file://')) { e.preventDefault(); shell.openExternal(url); }
  });

  // Closing hides to the tray so calls keep going; Quit from the tray really quits.
  win.on('close', e => {
    saveBounds();
    if (!quitting && tray) { e.preventDefault(); win.hide(); }
  });
  win.on('resize', saveBounds);
  win.on('move', saveBounds);
}

function setupPermissions() {
  const ses = session.defaultSession;
  const trusted = origin => typeof origin === 'string' && origin.startsWith(ORIGIN);
  const allowed = new Set(['media', 'display-capture', 'notifications', 'clipboard-sanitized-write', 'fullscreen']);
  ses.setPermissionRequestHandler((wc, permission, cb) => cb(allowed.has(permission) && trusted(wc.getURL())));
  ses.setPermissionCheckHandler((_wc, permission, origin) => allowed.has(permission) && trusted(origin));
  // Go Live: share the main screen, with system sound on Windows.
  ses.setDisplayMediaRequestHandler(async (_request, callback) => {
    const sources = await desktopCapturer.getSources({ types: ['screen'] });
    callback(sources[0] ? { video: sources[0], audio: process.platform === 'win32' ? 'loopback' : undefined } : {});
  }, { useSystemPicker: true });
}

function setupTray() {
  const icon = nativeImage.createFromPath(path.join(__dirname, 'icons', 'tray.png'));
  tray = new Tray(icon);
  tray.setToolTip('Bimzi');
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: 'Open Bimzi', click: () => { win.show(); win.focus(); } },
    { type: 'separator' },
    { label: 'Quit Bimzi', click: () => { quitting = true; app.quit(); } },
  ]));
  tray.on('click', () => { win.isVisible() ? win.focus() : win.show(); });
}

function setupUpdates() {
  if (!app.isPackaged || process.platform === 'darwin') return; // unsigned Mac apps cannot self-update
  try {
    const { autoUpdater } = require('electron-updater');
    autoUpdater.checkForUpdatesAndNotify().catch(() => {});
    setInterval(() => autoUpdater.checkForUpdatesAndNotify().catch(() => {}), 6 * 60 * 60 * 1000);
  } catch { /* updater missing in dev */ }
}

app.whenReady().then(() => {
  app.setAppUserModelId('live.bimzi.app');
  setupPermissions();
  createWindow();
  setupTray();
  setupUpdates();
  app.on('activate', () => { if (win) { win.show(); } else { createWindow(); } });
});

app.on('before-quit', () => { quitting = true; });
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
