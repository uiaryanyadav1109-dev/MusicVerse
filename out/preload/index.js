"use strict";
const electron = require("electron");
const vibeplayApi = {
  app: {
    getInfo: () => electron.ipcRenderer.invoke("app:get-info")
  },
  window: {
    minimize: () => electron.ipcRenderer.invoke("window:minimize"),
    toggleMaximize: () => electron.ipcRenderer.invoke("window:toggle-maximize"),
    close: () => electron.ipcRenderer.invoke("window:close"),
    isMaximized: () => electron.ipcRenderer.invoke("window:is-maximized"),
    onMaximizedChange: (callback) => {
      const listener = (_event, isMaximized) => {
        callback(isMaximized);
      };
      electron.ipcRenderer.on("window:maximized-changed", listener);
      return () => {
        electron.ipcRenderer.removeListener("window:maximized-changed", listener);
      };
    }
  }
};
electron.contextBridge.exposeInMainWorld("vibeplay", vibeplayApi);
