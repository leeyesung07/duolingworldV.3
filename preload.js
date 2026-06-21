'use strict';

const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('duoAPI', Object.freeze({
  getVersion: () => ipcRenderer.invoke('app:get-version'),
  closeApp: () => ipcRenderer.invoke('app:close'),
  openMicrophoneSettings: () => ipcRenderer.invoke('app:open-microphone-settings'),
  openOfficialLink: (url) => ipcRenderer.invoke('app:open-official-link', url),
  getVoskModelStatus: () => ipcRenderer.invoke('vosk:get-model-status'),
  prepareVoskModel: () => ipcRenderer.invoke('vosk:prepare-model'),
  deleteVoskModel: () => ipcRenderer.invoke('vosk:delete-model'),
  onVoskModelProgress: (listener) => {
    const wrapped = (_event, payload) => listener(payload);
    ipcRenderer.on('vosk:model-progress', wrapped);
    return () => ipcRenderer.removeListener('vosk:model-progress', wrapped);
  }
}));
