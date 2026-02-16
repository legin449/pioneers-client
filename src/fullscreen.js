const { ipcRenderer, contextBridge } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
  openAnotherWindow: () => ipcRenderer.send('open-another-window')
});