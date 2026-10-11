// Qualytiq Pipeline Lab — Electron ana süreç
const { app, BrowserWindow, ipcMain, safeStorage, shell } = require('electron');
const path = require('path');
const fs = require('fs');

const keyFile = () => path.join(app.getPath('userData'), 'openai-key.bin');

function createWindow() {
  const win = new BrowserWindow({
    width: 1480,
    height: 920,
    minWidth: 1100,
    minHeight: 700,
    title: 'Qualytiq Pipeline Lab',
    backgroundColor: '#0f1115',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      additionalArguments: ['--qpl-version=' + app.getVersion()],
    },
  });
  win.removeMenu();
  win.loadFile(path.join(__dirname, 'src', 'index.html'));
  // Harici bağlantılar sistem tarayıcısında açılsın
  win.webContents.setWindowOpenHandler(({ url }) => {
    shell.openExternal(url);
    return { action: 'deny' };
  });
}

// API anahtarı işletim sisteminin anahtar zinciriyle şifrelenerek saklanır
ipcMain.handle('key:save', (_e, key) => {
  if (!key) {
    if (fs.existsSync(keyFile())) fs.unlinkSync(keyFile());
    return true;
  }
  const data = safeStorage.isEncryptionAvailable()
    ? safeStorage.encryptString(key)
    : Buffer.from('plain:' + key, 'utf8');
  fs.writeFileSync(keyFile(), data);
  return true;
});

ipcMain.handle('key:load', () => {
  if (!fs.existsSync(keyFile())) return '';
  const buf = fs.readFileSync(keyFile());
  if (buf.slice(0, 6).toString('utf8') === 'plain:') return buf.slice(6).toString('utf8');
  try { return safeStorage.decryptString(buf); } catch { return ''; }
});

app.whenReady().then(() => {
  createWindow();
  app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
});

app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
