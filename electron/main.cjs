const { app, BrowserWindow, shell, Menu } = require('electron');
const path = require('node:path');

const APP_URL = process.env.CASHCADE_APP_URL || 'https://cash-cade.vercel.app';

function createWindow() {
  const win = new BrowserWindow({
    width: 1360,
    height: 880,
    minWidth: 390,
    minHeight: 640,
    backgroundColor: '#06090b',
    title: 'Cashcade',
    autoHideMenuBar: true,
    icon: path.join(__dirname, '..', 'public', 'icons', 'icon-512.png'),
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: false,
    },
  });

  win.webContents.setWindowOpenHandler(({ url }) => {
    try {
      if (new URL(url).origin === new URL(APP_URL).origin) {
        return { action: 'allow' };
      }
    } catch {
      /* malformed url */
    }
    void shell.openExternal(url);
    return { action: 'deny' };
  });

  win.webContents.on('will-navigate', (event, url) => {
    try {
      if (new URL(url).origin === new URL(APP_URL).origin) return;
    } catch {
      /* malformed url */
    }
    event.preventDefault();
    void shell.openExternal(url);
  });

  void win.loadURL(APP_URL);
}

Menu.setApplicationMenu(null);

app.whenReady().then(() => {
  createWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
