const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('soundwaveDesktop', {
  isDesktop: true,
  openSoundCloudLogin: () => ipcRenderer.invoke('soundwave:sc-login'),
  clearSoundCloudSession: () => ipcRenderer.invoke('soundwave:sc-logout'),
});
