const {
  app,
  BrowserWindow,
  Menu,
  Notification,
  Tray,
  globalShortcut,
  ipcMain,
  nativeImage,
  session,
  shell,
} = require('electron');
const fs = require('node:fs');
const path = require('node:path');

const APP_URL = (process.env.CASHCADE_APP_URL || 'https://cash-cade.vercel.app').replace(/\/+$/, '');
const APP_ORIGIN = new URL(APP_URL).origin;
const POLL_INTERVAL_MS = 12_000;

const DEFAULT_SETTINGS = {
  notificationsEnabled: true,
  minimizeToTray: true,
  startWithWindows: false,
  desktopShortcut: true,
  globalShortcut: true,
  hardwareAcceleration: true,
};

function userDataDir() {
  try {
    return app.getPath('userData');
  } catch {
    return path.join(process.env.APPDATA || process.env.HOME || process.cwd(), 'Cashcade');
  }
}

function configPath() {
  return path.join(userDataDir(), 'desktop-config.json');
}

function installerIniPath() {
  return path.join(userDataDir(), 'desktop.ini');
}

function readInstallerDefaults() {
  const defaults = {};
  try {
    const raw = fs.readFileSync(installerIniPath(), 'utf8');
    const values = {};
    for (const line of raw.split(/\r?\n/)) {
      const match = /^([^=]+)=(.*)$/.exec(line.trim());
      if (match) values[match[1].trim().toLowerCase()] = match[2].trim();
    }
    if (values.desktopshortcut !== undefined) defaults.installerDesktopShortcut = values.desktopshortcut === '1';
    if (values.startwithwindows !== undefined) defaults.startWithWindows = values.startwithwindows === '1';
    if (values.minimizetotray !== undefined) defaults.minimizeToTray = values.minimizetotray === '1';
    if (values.notifications !== undefined) defaults.notificationsEnabled = values.notifications === '1';
  } catch {
    /* first run or no installer options */
  }
  return defaults;
}

function configExists() {
  try {
    return fs.existsSync(configPath());
  } catch {
    return false;
  }
}

function loadSettingsSync() {
  try {
    const parsed = JSON.parse(fs.readFileSync(configPath(), 'utf8'));
    // Configs written before the setup window existed are already configured.
    const setupComplete = parsed.setupComplete !== false;
    return { ...DEFAULT_SETTINGS, ...parsed, setupComplete };
  } catch {
    return { ...DEFAULT_SETTINGS, ...readInstallerDefaults(), setupComplete: false };
  }
}

app.setName('Cashcade');
if (process.platform === 'win32') {
  app.setAppUserModelId('app.cashcade.desktop');
}

let settings = loadSettingsSync();
if (typeof settings.rememberedEmail !== 'string') settings.rememberedEmail = '';
if (typeof settings.rememberedUsername !== 'string') settings.rememberedUsername = '';
if (settings.hardwareAcceleration === false) {
  app.disableHardwareAcceleration();
}

let mainWindow = null;
let splashWindow = null;
let setupWindow = null;
let tray = null;
let isQuitting = false;
let firstRun = false;
let startupDone = false;
let mainReadyToShow = false;
let splashMinUntil = 0;
let pollTimer = null;
let pollBusy = false;
let firstPoll = true;
let currentAccountId = null;
let unreadCount = 0;
let quitInProgress = false;
let quitLogoutDone = false;
let rememberBusy = false;
const seenItems = new Set();

/** The app always opens on sign-in. Remembered email only pre-fills the account. */
function startUrl() {
  const params = new URLSearchParams({ desktop: '1', next: '/dashboard' });
  if (settings.rememberedEmail) params.set('email', settings.rememberedEmail);
  return `${APP_URL}/login?${params.toString()}`;
}

/**
 * Stops Chromium from ever asking for notification or media permissions in the
 * desktop app. Windows toasts are sent by the main process, not the web page.
 */
function lockDownPermissions() {
  try {
    const ses = session.defaultSession;
    ses.setPermissionRequestHandler((_webContents, _permission, callback) => callback(false));
    ses.setPermissionCheckHandler(() => false);
  } catch (error) {
    console.warn('[desktop] permission handler failed', error);
  }
}

/** Deletes every local cookie and storage entry so no session survives on disk. */
async function clearElectronSessionData() {
  try {
    // Clear the auth cookie and push worker, but keep the local device id so
    // the next launch is still recognised as this PC (no extra device prompt).
    await session.defaultSession.clearStorageData({
      storages: ['cookies', 'serviceworkers', 'cachestorage'],
    });
  } catch (error) {
    console.warn('[desktop] could not clear local session', error);
  }
}

/** Ends the server session for this browser session and wipes local storage. */
async function revokeDesktopSession() {
  stopPolling();
  try {
    const cookie = await sessionCookieHeader();
    if (cookie) {
      await fetch(`${APP_URL}/api/auth/logout`, {
        method: 'POST',
        headers: {
          accept: 'application/json',
          'content-type': 'application/json',
          cookie,
          origin: APP_ORIGIN,
          'x-cashcade-desktop': '1',
        },
        body: '{}',
      });
    }
  } catch {
    /* offline: local data is still cleared below */
  }
  await clearElectronSessionData();
  currentAccountId = null;
  seenItems.clear();
}

/**
 * Reads the signed-in account from the live session and remembers only the
 * email/username in the local config so the next launch can show a quick
 * verify screen. No password or session token is stored on disk.
 */
async function refreshRememberedAccount() {
  if (rememberBusy) return;
  rememberBusy = true;
  try {
    const cookie = await sessionCookieHeader();
    if (!cookie) return;
    const response = await fetch(`${APP_URL}/api/auth/session`, {
      cache: 'no-store',
      headers: { accept: 'application/json', cookie, 'x-cashcade-desktop': '1' },
    });
    if (!response.ok) return;
    const data = await response.json().catch(() => null);
    const account = data && data.authenticated ? data.account : null;
    if (!account || typeof account.email !== 'string') return;
    let changed = false;
    if (settings.rememberedEmail !== account.email) {
      settings.rememberedEmail = account.email;
      changed = true;
    }
    if (typeof account.username === 'string' && settings.rememberedUsername !== account.username) {
      settings.rememberedUsername = account.username;
      changed = true;
    }
    if (changed) saveSettings();
  } catch {
    /* offline or signed out */
  } finally {
    rememberBusy = false;
  }
}

function saveSettings() {
  try {
    fs.mkdirSync(userDataDir(), { recursive: true });
    fs.writeFileSync(configPath(), JSON.stringify(settings, null, 2), 'utf8');
  } catch (error) {
    console.warn('[desktop] could not save settings', error);
  }
}

function appIconPath() {
  const candidates = app.isPackaged
    ? [path.join(process.resourcesPath, 'icon.png'), path.join(process.resourcesPath, 'icons', 'icon-512.png')]
    : [path.join(__dirname, '..', 'build', 'icon.png'), path.join(__dirname, '..', 'public', 'icons', 'icon-512.png')];
  for (const candidate of candidates) {
    try {
      if (fs.existsSync(candidate)) return candidate;
    } catch {
      /* keep looking */
    }
  }
  return candidates[0];
}

function iconImage(size) {
  const image = nativeImage.createFromPath(appIconPath());
  if (image.isEmpty()) return undefined;
  return size ? image.resize({ width: size, height: size }) : image;
}

function safeInternalUrl(raw) {
  try {
    const url = new URL(raw || '/dashboard', APP_URL);
    return url.origin === APP_ORIGIN ? url.href : new URL('/dashboard', APP_URL).href;
  } catch {
    return new URL('/dashboard', APP_URL).href;
  }
}

function showWindow(navigateTo) {
  if (firstRun) {
    openSetupWindow('first-run');
    return;
  }
  if (!mainWindow || mainWindow.isDestroyed()) {
    createWindow();
  }
  if (!mainWindow) return;
  if (mainWindow.isMinimized()) mainWindow.restore();
  mainWindow.show();
  mainWindow.focus();
  mainWindow.flashFrame(false);
  if (navigateTo) void mainWindow.loadURL(safeInternalUrl(navigateTo));
}

function showDesktopNotification(input) {
  if (!Notification.isSupported()) return false;
  const title = String(input.title || 'Cashcade').slice(0, 120);
  const body = String(input.body || 'New activity on your account.').slice(0, 320);
  const notification = new Notification({
    title,
    body,
    icon: appIconPath(),
    silent: Boolean(input.silent),
    urgency: input.urgent ? 'critical' : 'normal',
  });
  notification.on('click', () => {
    showWindow(input.url || '/dashboard');
    if (input.notificationId) void markNotificationRead(input.notificationId);
  });
  notification.show();
  return true;
}

function broadcastSettings() {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  try {
    mainWindow.webContents.send('desktop:settings-changed', settings);
  } catch {
    /* window went away */
  }
}

function updateUnread(count) {
  const next = Math.max(0, Math.round(Number(count) || 0));
  unreadCount = next;
  if (tray) {
    tray.setToolTip(next > 0 ? `Cashcade · ${next} unread` : 'Cashcade');
  }
  if (mainWindow && !mainWindow.isDestroyed() && process.platform === 'win32') {
    try {
      const overlay = next > 0 ? iconImage(16) : null;
      mainWindow.setOverlayIcon(overlay || null, next > 0 ? `${next} unread notifications` : '');
    } catch {
      /* overlay icon unsupported */
    }
  }
  rebuildTrayMenu();
}

function applyGlobalShortcut() {
  try {
    globalShortcut.unregister('CommandOrControl+Alt+C');
    if (settings.globalShortcut) {
      globalShortcut.register('CommandOrControl+Alt+C', () => {
        if (mainWindow && mainWindow.isVisible() && mainWindow.isFocused()) mainWindow.hide();
        else showWindow();
      });
    }
  } catch (error) {
    console.warn('[desktop] global shortcut failed', error);
  }
}

function applyLoginItem() {
  if (process.platform !== 'win32' || !app.isPackaged) return;
  try {
    app.setLoginItemSettings({
      openAtLogin: Boolean(settings.startWithWindows),
      path: process.execPath,
      args: [],
    });
  } catch (error) {
    console.warn('[desktop] start with Windows failed', error);
  }
}

function applyDesktopShortcut() {
  if (process.platform !== 'win32' || !app.isPackaged) return;
  try {
    const linkPath = path.join(app.getPath('desktop'), 'Cashcade.lnk');
    if (settings.desktopShortcut) {
      if (typeof shell.writeShortcutLink === 'function') {
        shell.writeShortcutLink(linkPath, 'create', {
          target: process.execPath,
          cwd: path.dirname(process.execPath),
          icon: process.execPath,
          iconIndex: 0,
          description: 'Cashcade',
        });
      }
    } else if (fs.existsSync(linkPath)) {
      fs.unlinkSync(linkPath);
    }
  } catch (error) {
    console.warn('[desktop] desktop shortcut failed', error);
  }
}

function applySettings() {
  saveSettings();
  applyLoginItem();
  applyDesktopShortcut();
  applyGlobalShortcut();
  rebuildTrayMenu();
  broadcastSettings();
  if (settings.notificationsEnabled) startPolling();
  else stopPolling();
}

function parsePatch(raw) {
  const patch = {};
  if (!raw || typeof raw !== 'object') return patch;
  for (const key of [
    'notificationsEnabled',
    'minimizeToTray',
    'startWithWindows',
    'desktopShortcut',
    'globalShortcut',
    'hardwareAcceleration',
  ]) {
    if (typeof raw[key] === 'boolean') patch[key] = raw[key];
  }
  return patch;
}

function updateSettings(rawPatch) {
  const patch = parsePatch(rawPatch);
  const accelerationChanged =
    patch.hardwareAcceleration !== undefined && patch.hardwareAcceleration !== settings.hardwareAcceleration;
  settings = { ...settings, ...patch };
  applySettings();
  return { ...settings, requiresRestart: accelerationChanged };
}

function rebuildTrayMenu() {
  if (!tray) return;
  const menu = Menu.buildFromTemplate([
    { label: unreadCount > 0 ? `Open Cashcade (${unreadCount} unread)` : 'Open Cashcade', click: () => showWindow() },
    { label: 'Setup & options…', click: () => openSetupWindow('settings') },
    { type: 'separator' },
    {
      label: 'Windows notifications',
      type: 'checkbox',
      checked: Boolean(settings.notificationsEnabled),
      click: (item) => updateSettings({ notificationsEnabled: item.checked }),
    },
    {
      label: 'Minimize to tray instead of taskbar',
      type: 'checkbox',
      checked: Boolean(settings.minimizeToTray),
      click: (item) => updateSettings({ minimizeToTray: item.checked }),
    },
    {
      label: 'Start with Windows',
      type: 'checkbox',
      checked: Boolean(settings.startWithWindows),
      click: (item) => updateSettings({ startWithWindows: item.checked }),
    },
    {
      label: 'Quick show shortcut (Ctrl+Alt+C)',
      type: 'checkbox',
      checked: Boolean(settings.globalShortcut),
      click: (item) => updateSettings({ globalShortcut: item.checked }),
    },
    { type: 'separator' },
    {
      label: 'Send test notification',
      click: () => {
        showDesktopNotification({
          title: 'Cashcade notifications work',
          body: 'Payouts, offer credits and security alerts appear here with the desktop app.',
          url: '/dashboard/notifications',
        });
      },
    },
    { label: 'Open Downloads folder', click: () => void shell.openPath(app.getPath('downloads')) },
    { type: 'separator' },
    {
      label: 'Quit Cashcade',
      click: () => {
        isQuitting = true;
        app.quit();
      },
    },
  ]);
  tray.setContextMenu(menu);
}

function createTray() {
  if (tray) return;
  try {
    const image = iconImage(32) || iconImage();
    if (!image) return;
    tray = new Tray(image);
    tray.setToolTip('Cashcade');
    tray.on('click', () => {
      if (mainWindow && mainWindow.isVisible() && !mainWindow.isMinimized()) {
        if (mainWindow.isFocused()) mainWindow.hide();
        else mainWindow.focus();
      } else {
        showWindow();
      }
    });
    tray.on('double-click', () => showWindow());
    rebuildTrayMenu();
  } catch (error) {
    console.warn('[desktop] tray failed', error);
  }
}

const SPLASH_HTML = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>Cashcade</title>
<style>
  *{box-sizing:border-box}
  html,body{margin:0;height:100%;overflow:hidden}
  body{font-family:'Segoe UI',-apple-system,BlinkMacSystemFont,Roboto,Helvetica,Arial,sans-serif;color:#e6edf6;background:radial-gradient(520px 280px at 18% 0%,rgba(78,242,192,.2),transparent 68%),radial-gradient(420px 240px at 100% 10%,rgba(139,92,246,.18),transparent 68%),#06090d;display:flex;flex-direction:column;align-items:center;justify-content:center;padding:28px;text-align:center;-webkit-app-region:drag;user-select:none}
  .logo{width:62px;height:62px;border-radius:19px;background:linear-gradient(145deg,#4ef2c0,#14b8a6 55%,#8b5cf6);display:grid;place-items:center;color:#04130d;font-weight:900;font-size:30px;box-shadow:0 18px 40px -16px rgba(78,242,192,.85);margin-bottom:16px}
  h1{margin:0;font-size:20px;letter-spacing:-.02em;font-weight:800}
  p{margin:6px 0 0;font-size:12px;color:#8b9bb0}
  .track{width:min(300px,86%);height:6px;border-radius:99px;background:rgba(255,255,255,.08);overflow:hidden;margin-top:22px}
  .fill{height:100%;width:8%;border-radius:99px;background:linear-gradient(90deg,#4ef2c0,#2dd4bf 60%,#8b5cf6);transition:width 320ms cubic-bezier(.22,1,.36,1)}
  #msg{margin-top:12px;font-size:11.5px;color:#a9b8cc;min-height:16px}
  .hint{margin-top:20px;font-size:10px;color:#526076;letter-spacing:.04em}
</style></head>
<body>
  <div class="logo">C</div>
  <h1>Cashcade</h1>
  <p>Windows desktop app</p>
  <div class="track"><div class="fill" id="bar"></div></div>
  <div id="msg">Starting Cashcade…</div>
  <div class="hint">Loading the latest version securely</div>
  <script>
    window.setSplash = function (progress, message) {
      var bar = document.getElementById('bar');
      var msg = document.getElementById('msg');
      if (bar) bar.style.width = Math.max(6, Math.min(100, Number(progress) || 0)) + '%';
      if (msg && message) msg.textContent = message;
    };
  </script>
</body></html>`;

function createSplash() {
  if (splashWindow && !splashWindow.isDestroyed()) return;
  splashMinUntil = Date.now() + 750;
  try {
    splashWindow = new BrowserWindow({
      width: 430,
      height: 330,
      frame: false,
      resizable: false,
      movable: true,
      show: true,
      center: true,
      title: 'Cashcade',
      backgroundColor: '#06090d',
      alwaysOnTop: true,
      icon: appIconPath(),
      webPreferences: {
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
      },
    });
    splashWindow.setMenuBarVisibility(false);
    splashWindow.on('closed', () => {
      splashWindow = null;
    });
    void splashWindow.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(SPLASH_HTML));
  } catch (error) {
    console.warn('[desktop] splash failed', error);
  }
}

function setSplash(progress, message) {
  if (!splashWindow || splashWindow.isDestroyed()) return;
  try {
    void splashWindow.webContents
      .executeJavaScript(`window.setSplash && window.setSplash(${Number(progress) || 0}, ${JSON.stringify(String(message || ''))})`)
      .catch(() => undefined);
  } catch {
    /* splash closed */
  }
}

function closeSplash() {
  if (!splashWindow || splashWindow.isDestroyed()) return;
  const wait = Math.max(0, splashMinUntil - Date.now());
  setTimeout(() => {
    if (splashWindow && !splashWindow.isDestroyed()) splashWindow.close();
  }, wait);
}

function maybeRevealMain() {
  if (!startupDone || !mainReadyToShow || firstRun) return;
  if (!mainWindow || mainWindow.isDestroyed()) return;
  if (process.env.CASHCADE_START_HIDDEN === '1') return;
  mainWindow.show();
  mainWindow.focus();
}

function finishStartup() {
  if (startupDone) return;
  startupDone = true;
  setSplash(100, 'Ready');
  if (firstRun) {
    closeSplash();
    openSetupWindow('first-run');
  } else {
    closeSplash();
    setTimeout(maybeRevealMain, 260);
  }
}

function leaveFirstRun() {
  if (!firstRun) return;
  firstRun = false;
  if (!settings.setupComplete) {
    settings = { ...settings, setupComplete: true };
    saveSettings();
  }
  closeSplash();
  setTimeout(maybeRevealMain, 120);
}

function openSetupWindow(mode) {
  if (setupWindow && !setupWindow.isDestroyed()) {
    setupWindow.show();
    setupWindow.focus();
    return;
  }
  const win = new BrowserWindow({
    width: 680,
    height: 780,
    minWidth: 520,
    minHeight: 620,
    show: false,
    title: mode === 'first-run' ? 'Set up Cashcade' : 'Cashcade setup & options',
    backgroundColor: '#06090d',
    autoHideMenuBar: true,
    resizable: true,
    icon: appIconPath(),
    webPreferences: {
      preload: path.join(__dirname, 'setup-preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: false,
    },
  });
  setupWindow = win;
  win.setMenuBarVisibility(false);
  win.once('ready-to-show', () => {
    if (win.isDestroyed()) return;
    win.show();
    win.focus();
    if (firstRun) closeSplash();
  });
  win.on('closed', () => {
    if (setupWindow === win) setupWindow = null;
    // Closing the first-run window still launches the app with saved choices.
    if (firstRun) leaveFirstRun();
  });
  void win.loadFile(path.join(__dirname, 'setup.html'), { query: { mode: mode || 'settings' } });
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1360,
    height: 880,
    minWidth: 390,
    minHeight: 640,
    backgroundColor: '#06090b',
    title: 'Cashcade',
    autoHideMenuBar: true,
    show: false,
    icon: appIconPath(),
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: false,
    },
  });

  mainReadyToShow = false;
  startupDone = false;
  mainWindow.once('ready-to-show', () => {
    mainReadyToShow = true;
    maybeRevealMain();
  });

  // Closing the app always ends the session for security. The before-quit
  // handler revokes the server session and clears cookies before exiting.
  mainWindow.on('close', (event) => {
    if (isQuitting) return;
    event.preventDefault();
    isQuitting = true;
    stopPolling();
    app.quit();
  });

  // The minimize button can still tuck the window into the tray while the app
  // stays open, when that option is enabled.
  mainWindow.on('minimize', (event) => {
    if (!settings.minimizeToTray || !tray) return;
    event.preventDefault();
    mainWindow.hide();
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });

  mainWindow.on('focus', () => {
    if (mainWindow) mainWindow.flashFrame(false);
  });

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    try {
      if (new URL(url).origin === APP_ORIGIN) return { action: 'allow' };
    } catch {
      /* malformed url */
    }
    if (/^https?:\/\//i.test(url)) void shell.openExternal(url);
    return { action: 'deny' };
  });

  mainWindow.webContents.on('will-navigate', (event, url) => {
    try {
      if (new URL(url).origin === APP_ORIGIN) return;
    } catch {
      /* malformed url */
    }
    event.preventDefault();
    if (/^https?:\/\//i.test(url)) void shell.openExternal(url);
  });

  // Splash progress: loading the page, then connecting the session.
  let retryTimer = null;
  mainWindow.webContents.on('did-start-loading', () => {
    setSplash(30, 'Loading Cashcade…');
  });
  mainWindow.webContents.on('dom-ready', () => {
    setSplash(72, 'Connecting your account…');
  });
  mainWindow.webContents.on('did-stop-loading', () => {
    setSplash(94, 'Preparing notifications…');
    finishStartup();
    // After a sign-in completes the email is saved for the next quick verify.
    setTimeout(() => void refreshRememberedAccount(), 900);
  });
  mainWindow.webContents.on('did-navigate-in-page', () => {
    // Next.js client-side navigation after sign-in does not trigger a full load.
    setTimeout(() => void refreshRememberedAccount(), 1200);
  });
  mainWindow.webContents.on('did-fail-load', (_event, errorCode, _description, _url, isMainFrame) => {
    if (!isMainFrame || errorCode === -3) return;
    setSplash(34, 'Cannot reach Cashcade. Retrying…');
    if (retryTimer) clearTimeout(retryTimer);
    retryTimer = setTimeout(() => {
      if (mainWindow && !mainWindow.isDestroyed()) void mainWindow.loadURL(startUrl()).catch(() => undefined);
    }, 3000);
  });
  mainWindow.on('closed', () => {
    if (retryTimer) clearTimeout(retryTimer);
  });

  void mainWindow.loadURL(startUrl()).catch(() => undefined);
}

async function sessionCookieHeader() {
  try {
    const cookies = await session.defaultSession.cookies.get({ url: APP_URL });
    return cookies.map((cookie) => `${cookie.name}=${cookie.value}`).join('; ');
  } catch {
    return '';
  }
}

async function markNotificationRead(id) {
  try {
    const cookie = await sessionCookieHeader();
    if (!cookie) return;
    await fetch(`${APP_URL}/api/notifications`, {
      method: 'PATCH',
      headers: {
        'content-type': 'application/json',
        cookie,
        origin: APP_ORIGIN,
        'x-cashcade-desktop': '1',
      },
      body: JSON.stringify({ ids: [id] }),
    });
  } catch {
    /* read sync is best effort */
  }
}

async function pollNotifications() {
  if (pollBusy || !settings.notificationsEnabled) return;
  pollBusy = true;
  try {
    const cookie = await sessionCookieHeader();
    if (!cookie) return;
    const response = await fetch(`${APP_URL}/api/desktop/poll`, {
      cache: 'no-store',
      headers: { accept: 'application/json', cookie, 'x-cashcade-desktop': '1' },
    });
    if (!response.ok) return;
    const data = await response.json().catch(() => null);
    if (!data) return;
    if (data.accountId && data.accountId !== currentAccountId) {
      currentAccountId = data.accountId;
      seenItems.clear();
      firstPoll = true;
      void refreshRememberedAccount();
    }
    updateUnread(Number(data.unread) || 0);
    const items = Array.isArray(data.items) ? data.items : [];
    if (firstPoll) {
      for (const item of items) if (item && item.id) seenItems.add(String(item.id));
      firstPoll = false;
      return;
    }
    const fresh = [];
    for (const item of items) {
      if (!item || !item.id) continue;
      const key = String(item.id);
      if (seenItems.has(key)) continue;
      seenItems.add(key);
      fresh.push(item);
    }
    if (seenItems.size > 600) {
      const keep = [...seenItems].slice(-300);
      seenItems.clear();
      for (const key of keep) seenItems.add(key);
    }
    if (!fresh.length) return;
    const hidden = !mainWindow || mainWindow.isDestroyed() || !mainWindow.isVisible() || mainWindow.isMinimized();
    if (!hidden) return; // Visible app shows its own in-app toast; never both.
    for (const item of fresh.slice(0, 3)) {
      const shown = showDesktopNotification({
        title: item.title,
        body: item.body,
        url: item.url,
        notificationId: item.source === 'notification' ? item.notificationId : null,
        urgent: item.kind === 'owner_alert' || item.kind === 'security' || item.kind === 'cashout',
      });
      if (shown && mainWindow && !mainWindow.isDestroyed()) {
        try {
          mainWindow.flashFrame(true);
        } catch {
          /* flashing unsupported */
        }
      }
    }
  } catch {
    /* offline or session expired; next poll retries */
  } finally {
    pollBusy = false;
  }
}

function startPolling() {
  if (pollTimer) return;
  setTimeout(() => void pollNotifications(), 1500);
  pollTimer = setInterval(() => void pollNotifications(), POLL_INTERVAL_MS);
}

function stopPolling() {
  if (!pollTimer) return;
  clearInterval(pollTimer);
  pollTimer = null;
}

function registerIpc() {
  ipcMain.handle('desktop:get-version', () => app.getVersion());
  ipcMain.handle('desktop:get-settings', () => settings);
  ipcMain.handle('desktop:update-settings', (_event, patch) => updateSettings(patch));
  ipcMain.handle('desktop:enable-push', () => {
    updateSettings({ notificationsEnabled: true });
    showDesktopNotification({
      title: 'Windows notifications enabled',
      body: 'Cashcade will show payout, offer and security alerts here while the app is open or in the tray.',
      url: '/dashboard/notifications',
    });
    return { ok: true, message: 'Windows notifications enabled. A test alert is on its way.' };
  });
  ipcMain.handle('desktop:disable-push', () => {
    updateSettings({ notificationsEnabled: false });
    return { ok: true, message: 'Windows notifications disabled for this app.' };
  });
  ipcMain.handle('desktop:push-enabled', () => Boolean(settings.notificationsEnabled));
  ipcMain.handle('desktop:test-notification', (_event, kind) => {
    const title =
      kind === 'cashout'
        ? 'Cashout confirmed on-chain'
        : kind === 'security'
          ? 'New device signed in'
          : 'Test notification';
    const body =
      kind === 'cashout'
        ? 'Your payout reached the wallet. Click to open the withdrawal tracker.'
        : kind === 'security'
          ? 'Check this device in Security Center. Click to review sessions.'
          : 'Payouts, offer credits and login alerts appear here with the Cashcade Windows app.';
    const url = kind === 'cashout' ? '/dashboard/withdrawals' : kind === 'security' ? '/dashboard/security' : '/dashboard/notifications';
    const shown = showDesktopNotification({ title, body, url });
    return shown
      ? { ok: true, message: 'Windows notification sent.' }
      : { ok: false, message: 'Windows notifications are not supported on this system.' };
  });
  ipcMain.handle('desktop:open-downloads', async () => {
    await shell.openPath(app.getPath('downloads'));
    return { ok: true };
  });
  ipcMain.handle('desktop:open-external', async (_event, url) => {
    if (typeof url !== 'string' || !/^https?:\/\//i.test(url)) return { ok: false };
    await shell.openExternal(url);
    return { ok: true };
  });
  ipcMain.handle('desktop:relaunch', async () => {
    stopPolling();
    isQuitting = true;
    await Promise.race([revokeDesktopSession(), new Promise((resolve) => setTimeout(resolve, 2000))]);
    quitLogoutDone = true;
    app.relaunch();
    app.exit(0);
  });
  ipcMain.handle('desktop:show-window', () => {
    showWindow();
    return { ok: true };
  });
  ipcMain.handle('desktop:open-setup', () => {
    openSetupWindow('settings');
    return { ok: true };
  });
  ipcMain.handle('setup:get-state', () => ({
    firstRun,
    settings,
    version: app.getVersion(),
    appName: 'Cashcade',
    platform: process.platform,
  }));
  ipcMain.handle('setup:save', (_event, patch) => updateSettings(patch));
  ipcMain.handle('setup:finish', (_event, patch) => {
    if (patch && typeof patch === 'object') updateSettings(patch);
    settings = { ...settings, setupComplete: true };
    applySettings();
    firstRun = false;
    const win = setupWindow;
    setupWindow = null;
    if (win && !win.isDestroyed()) win.close();
    closeSplash();
    setTimeout(maybeRevealMain, 120);
    return { ok: true };
  });
  ipcMain.handle('setup:close', () => {
    const win = setupWindow;
    setupWindow = null;
    if (win && !win.isDestroyed()) win.close();
    if (firstRun) leaveFirstRun();
    return { ok: true };
  });
  ipcMain.handle('setup:test-notification', () => {
    const shown = showDesktopNotification({
      title: 'Cashcade notifications work',
      body: 'Payouts, offer credits and security alerts appear here with the desktop app.',
      url: '/dashboard/notifications',
    });
    return shown
      ? { ok: true, message: 'Test notification sent.' }
      : { ok: false, message: 'Windows notifications are not supported on this system.' };
  });
}

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', () => showWindow());

  app.whenReady().then(async () => {
    // First launch (no saved config yet, or setup was never finished) opens
    // the setup window with the installer defaults already selected.
    firstRun = !configExists() || settings.setupComplete === false;
    // A crash or force-close could leave a cookie behind. Revoke that session
    // and clear cookies, then show the remembered account ready for quick
    // verification on the sign-in screen.
    await Promise.race([revokeDesktopSession(), new Promise((resolve) => setTimeout(resolve, 2500))]);
    lockDownPermissions();
    registerIpc();
    createSplash();
    createWindow();
    if (firstRun) openSetupWindow('first-run');
    createTray();
    applyLoginItem();
    applyDesktopShortcut();
    applyGlobalShortcut();
    if (settings.notificationsEnabled) startPolling();
    // Safety net in case the page load events never arrive (offline, blocked).
    setTimeout(() => finishStartup(), 14_000);

    app.on('activate', () => {
      if (firstRun) {
        openSetupWindow('first-run');
        return;
      }
      if (!mainWindow || mainWindow.isDestroyed()) createWindow();
      else showWindow();
    });
  });

  app.on('before-quit', (event) => {
    isQuitting = true;
    stopPolling();
    if (quitLogoutDone) return;
    // Always revoke the server session and clear local cookies before exit.
    event.preventDefault();
    if (quitInProgress) return;
    quitInProgress = true;
    Promise.race([revokeDesktopSession(), new Promise((resolve) => setTimeout(resolve, 2500))]).finally(() => {
      quitLogoutDone = true;
      app.exit(0);
    });
  });

  app.on('will-quit', () => {
    stopPolling();
    globalShortcut.unregisterAll();
  });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit();
  });
}
