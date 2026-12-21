const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('cashcadeDesktop', {
  isDesktop: true,
  platform: process.platform,
  getVersion: () => ipcRenderer.invoke('desktop:get-version'),
  getSettings: () => ipcRenderer.invoke('desktop:get-settings'),
  updateSettings: (patch) => ipcRenderer.invoke('desktop:update-settings', patch),
  enablePush: () => ipcRenderer.invoke('desktop:enable-push'),
  disablePush: () => ipcRenderer.invoke('desktop:disable-push'),
  pushEnabled: () => ipcRenderer.invoke('desktop:push-enabled'),
  testNotification: (kind) => ipcRenderer.invoke('desktop:test-notification', kind),
  openDownloadsFolder: () => ipcRenderer.invoke('desktop:open-downloads'),
  openExternal: (url) => ipcRenderer.invoke('desktop:open-external', url),
  relaunch: () => ipcRenderer.invoke('desktop:relaunch'),
  showWindow: () => ipcRenderer.invoke('desktop:show-window'),
  openSetup: () => ipcRenderer.invoke('desktop:open-setup'),
  onSettingsChanged: (callback) => {
    if (typeof callback !== 'function') return () => undefined;
    const listener = (_event, settings) => callback(settings);
    ipcRenderer.on('desktop:settings-changed', listener);
    return () => ipcRenderer.removeListener('desktop:settings-changed', listener);
  },
  onNavigate: (callback) => {
    if (typeof callback !== 'function') return () => undefined;
    const listener = (_event, url) => callback(url);
    ipcRenderer.on('desktop:navigate', listener);
    return () => ipcRenderer.removeListener('desktop:navigate', listener);
  },
});
