const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('flowAPI', {
  listMidi: () => ipcRenderer.invoke('midi:list'),
  connectMidi: (index) => ipcRenderer.invoke('midi:connect', index),
  disconnectMidi: () => ipcRenderer.invoke('midi:disconnect'),
  diag: () => ipcRenderer.invoke('midi:diag'),
  onMidiMessage: (callback) => ipcRenderer.on('midi:message', (_event, message) => callback(message)),
  onMidiLog: (callback) => ipcRenderer.on('midi:log', (_event, entry) => callback(entry))
});
