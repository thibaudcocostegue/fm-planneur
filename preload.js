const { contextBridge, ipcRenderer } = require('electron')

contextBridge.exposeInMainWorld('electronAPI', {
  ping: () => console.log('Electron prêt'),
  exportState: payload => ipcRenderer.invoke('export-state', payload),
  importState: () => ipcRenderer.invoke('import-state')
})
