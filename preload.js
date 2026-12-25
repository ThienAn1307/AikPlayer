const { contextBridge, ipcRenderer, webUtils } = require('electron');

contextBridge.exposeInMainWorld('api', {
  openFileDialog: () => ipcRenderer.invoke('dialog:openFile'),
  openFolderDialog: () => ipcRenderer.invoke('dialog:openFolder'),
  playlistFromPath: (p) => ipcRenderer.invoke('playlist:fromPath', p),
  loadState: () => ipcRenderer.invoke('state:load'),
  saveState: (s) => ipcRenderer.invoke('state:save', s),
  pathForFile: (file) => webUtils.getPathForFile(file),
  winMinimize: () => ipcRenderer.send('win:minimize'),
  winMaximize: () => ipcRenderer.send('win:maximize'),
  winClose: () => ipcRenderer.send('win:close'),
  winPin: (on) => ipcRenderer.send('win:pin', on),
  onOpenPath: (cb) => ipcRenderer.on('open-path', (e, p) => cb(p))
});
