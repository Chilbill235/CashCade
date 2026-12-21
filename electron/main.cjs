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

function loadSettingsSync() {
  try {
    const parsed = JSON.parse(fs.readFileSync(configPath(), 'utf8'));
    return { ...DEFAULT_SETTINGS, ...parsed };
  } catch {
    return { ...DEFAULT_SETTINGS, ...readInstallerDefaults() };
  }
}

app.setName('Cashcade');
if (process.platform === 'win32') {
  app.setAppUserModelId('app.cashcade.desktop');
}

let settings = loadSettingsSync();
if (settings.hardwareAcceleration === false) {
  app.disableHardwareAcceleration();
}

let mainWindow = null;
let tray = null;
let isQuitting = false;
let pollTimer = null;
let pollBusy = false;
let firstPoll = true;
let currentAccountId = null;
let unreadCount = 0;
const seenItems = new Set();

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

function applySettings() {
  saveSettings();
  applyLoginItem();
  applyGlobalShortcut();
  rebuildTrayMenu();
  broadcastSettings();
  if (settings.notificationsEnabled) startPolling();
  else stopPolling();
}

function parsePatch(raw) {
  const patch = {};
  if (!raw || typeof raw !== 'object') return patch;
  for (const key of ['notificationsEnabled', 'minimizeToTray', 'startWithWindows', 'globalShortcut', 'hardwareAcceleration']) {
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
    { type: 'separator' },
    {
      label: 'Windows notifications',
      type: 'checkbox',
      checked: Boolean(settings.notificationsEnabled),
      click: (item) => updateSettings({ notificationsEnabled: item.checked }),
    },
    {
      label: 'Keep running in tray when closed',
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

  mainWindow.once('ready-to-show', () => {
    if (process.env.CASHCADE_START_HIDDEN !== '1') mainWindow.show();
  });

  mainWindow.on('close', (event) => {
    if (isQuitting) return;
    if (settings.minimizeToTray && tray) {
      event.preventDefault();
      mainWindow.hide();
    }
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

  void mainWindow.loadURL(APP_URL);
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
  ipcMain.handle('desktop:relaunch', () => {
    app.relaunch();
    isQuitting = true;
    app.exit(0);
  });
  ipcMain.handle('desktop:show-window', () => {
    showWindow();
    return { ok: true };
  });
}

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', () => showWindow());

  app.whenReady().then(() => {
    registerIpc();
    createWindow();
    createTray();
    applyLoginItem();
    applyGlobalShortcut();
    if (settings.notificationsEnabled) startPolling();

    app.on('activate', () => {
      if (!mainWindow || BrowserWindow.getAllWindows().length === 0) createWindow();
      else showWindow();
    });
  });

  app.on('before-quit', () => {
    isQuitting = true;
  });

  app.on('will-quit', () => {
    stopPolling();
    globalShortcut.unregisterAll();
  });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit();
  });
}
