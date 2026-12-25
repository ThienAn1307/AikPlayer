const { app, BrowserWindow, ipcMain, dialog } = require('electron');
const path = require('path');
const fs = require('fs');

const MEDIA_EXTS = new Set([
  '.mp4', '.m4v', '.mov', '.webm', '.mkv', '.avi', '.ogv',
  '.mp3', '.m4a', '.aac', '.flac', '.wav', '.ogg', '.opus'
]);

let win = null;
let pendingOpenFile = null; // file passed before window ready (macOS open-file)

const stateFile = () => path.join(app.getPath('userData'), 'player-state.json');

function loadState() {
  try { return JSON.parse(fs.readFileSync(stateFile(), 'utf8')); }
  catch { return { positions: {}, volume: 1 }; }
}
function saveState(state) {
  try { fs.writeFileSync(stateFile(), JSON.stringify(state)); } catch {}
}

function scanFolder(filePath) {
  // Given one media file, return all media files in its folder, sorted naturally
  const dir = path.dirname(filePath);
  let entries = [];
  try { entries = fs.readdirSync(dir); } catch { return [filePath]; }
  const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });
  return entries
    .filter(f => MEDIA_EXTS.has(path.extname(f).toLowerCase()))
    .sort(collator.compare)
    .map(f => path.join(dir, f));
}

function createWindow() {
  win = new BrowserWindow({
    width: 1100,
    height: 680,
    minWidth: 480,
    minHeight: 320,
    backgroundColor: '#1b1b1b',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true
    }
  });
  win.setMenuBarVisibility(false);
  // Dùng chung một giao diện với bản chạy trực tiếp trên trình duyệt, để cả hai
  // đường đều có bộ xử lý âm thanh chất lượng cao và không bị lệch tính năng.
  win.loadFile('AikPlayer.html');
  win.webContents.on('did-finish-load', () => {
    if (pendingOpenFile) {
      win.webContents.send('open-path', pendingOpenFile);
      pendingOpenFile = null;
    }
  });
}

// macOS: double-click a media file associated with the app
app.on('open-file', (e, filePath) => {
  e.preventDefault();
  if (win && !win.isDestroyed()) win.webContents.send('open-path', filePath);
  else pendingOpenFile = filePath;
});

app.whenReady().then(() => {
  createWindow();
  app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
});
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });

// ---- IPC ----
ipcMain.handle('dialog:openFile', async () => {
  const r = await dialog.showOpenDialog(win, {
    properties: ['openFile'],
    filters: [
      { name: 'Media', extensions: [...MEDIA_EXTS].map(e => e.slice(1)) },
      { name: 'Playlist', extensions: ['m3u', 'm3u8'] },
      { name: 'All files', extensions: ['*'] }
    ]
  });
  return r.canceled ? null : r.filePaths[0];
});

ipcMain.handle('dialog:openFolder', async () => {
  const r = await dialog.showOpenDialog(win, { properties: ['openDirectory'] });
  return r.canceled ? null : r.filePaths[0];
});

ipcMain.handle('playlist:fromPath', (e, p) => {
  try {
    const st = fs.statSync(p);
    if (st.isDirectory()) {
      return scanFolder(path.join(p, 'x')); // scanFolder uses dirname
    }
    const ext = path.extname(p).toLowerCase();
    if (ext === '.m3u' || ext === '.m3u8') {
      const base = path.dirname(p);
      return fs.readFileSync(p, 'utf8').split(/\r?\n/)
        .map(l => l.trim())
        .filter(l => l && !l.startsWith('#'))
        .map(l => path.isAbsolute(l) ? l : path.join(base, l));
    }
    return scanFolder(p);
  } catch { return [p]; }
});

ipcMain.on('win:minimize', () => win.minimize());
ipcMain.on('win:maximize', () => win.isMaximized() ? win.unmaximize() : win.maximize());
ipcMain.on('win:close', () => win.close());
ipcMain.on('win:pin', (e, on) => win.setAlwaysOnTop(!!on));

ipcMain.handle('state:load', () => loadState());
ipcMain.handle('state:save', (e, state) => saveState(state));
