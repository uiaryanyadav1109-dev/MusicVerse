import { contextBridge, ipcRenderer } from 'electron';
import type { VibePlayAPI } from '@shared/types/ipc';

const vibeplayApi: VibePlayAPI = {
  app: {
    getInfo: () => ipcRenderer.invoke('app:get-info')
  },
  window: {
    minimize: () => ipcRenderer.invoke('window:minimize'),
    toggleMaximize: () => ipcRenderer.invoke('window:toggle-maximize'),
    close: () => ipcRenderer.invoke('window:close'),
    isMaximized: () => ipcRenderer.invoke('window:is-maximized'),
    onMaximizedChange: (callback) => {
      const listener = (_event: Electron.IpcRendererEvent, isMaximized: boolean) => {
        callback(isMaximized);
      };
      ipcRenderer.on('window:maximized-changed', listener);
      return () => {
        ipcRenderer.removeListener('window:maximized-changed', listener);
      };
    }
  }
};

contextBridge.exposeInMainWorld('vibeplay', vibeplayApi);
