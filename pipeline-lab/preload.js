// Renderer'a yalnızca anahtar saklama işlevleri açılır
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('qplNative', {
  saveKey: (key) => ipcRenderer.invoke('key:save', key),
  loadKey: () => ipcRenderer.invoke('key:load'),
});
