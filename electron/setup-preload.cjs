const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('cashcadeSetup', {
  getState: () => ipcRenderer.invoke('setup:get-state'),
  save: (patch) => ipcRenderer.invoke('setup:save', patch),
  finish: (patch) => ipcRenderer.invoke('setup:finish', patch),
  close: () => ipcRenderer.invoke('setup:close'),
  testNotification: () => ipcRenderer.invoke('setup:test-notification'),
});
