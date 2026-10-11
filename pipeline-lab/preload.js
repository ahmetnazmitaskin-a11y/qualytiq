// Renderer'a yalnızca anahtar saklama işlevleri ve uygulama sürümü açılır
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('qplNative', {
  saveKey: (key) => ipcRenderer.invoke('key:save', key),
  loadKey: () => ipcRenderer.invoke('key:load'),
  version: ((process.argv.find((a) => a.startsWith('--qpl-version=')) || '').split('=')[1]) || '',
});
