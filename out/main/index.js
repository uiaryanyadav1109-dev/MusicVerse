"use strict";
const electron = require("electron");
const path = require("path");
electron.protocol.registerSchemesAsPrivileged([
  {
    scheme: "vibeplay-media",
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true,
      stream: true,
      corsEnabled: false
    }
  }
]);
const gotSingleInstanceLock = electron.app.requestSingleInstanceLock();
if (!gotSingleInstanceLock) {
  electron.app.quit();
}
let mainWindow = null;
function isValidSender(event) {
  const senderUrl = event.senderFrame?.url ?? "";
  if (process.env.ELECTRON_RENDERER_URL) {
    return senderUrl.startsWith(process.env.ELECTRON_RENDERER_URL);
  }
  return senderUrl.startsWith("file://");
}
function configureSecurityHeaders() {
  electron.session.defaultSession.webRequest.onHeadersReceived((details, callback) => {
    const isDev = Boolean(process.env.ELECTRON_RENDERER_URL);
    const csp = isDev ? "default-src 'self' http://localhost:* ws://localhost:*; script-src 'self' 'unsafe-inline' http://localhost:*; style-src 'self' 'unsafe-inline' http://localhost:*; media-src 'self' vibeplay-media:; img-src 'self' vibeplay-media: data:; connect-src 'self' http://localhost:* ws://localhost:*;" : "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; media-src 'self' vibeplay-media:; img-src 'self' vibeplay-media: data:; connect-src 'self'; object-src 'none'; base-uri 'self';";
    callback({
      responseHeaders: {
        ...details.responseHeaders,
        "Content-Security-Policy": [csp]
      }
    });
  });
}
function createMainWindow() {
  const win = new electron.BrowserWindow({
    width: 1280,
    height: 820,
    minWidth: 960,
    minHeight: 640,
    frame: false,
    backgroundColor: "#0e0f13",
    show: false,
    webPreferences: {
      preload: path.join(__dirname, "../preload/index.js"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
      allowRunningInsecureContent: false
    }
  });
  win.once("ready-to-show", () => {
    win.show();
  });
  win.on("maximize", () => {
    win.webContents.send("window:maximized-changed", true);
  });
  win.on("unmaximize", () => {
    win.webContents.send("window:maximized-changed", false);
  });
  win.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
  win.webContents.on("will-navigate", (event, url) => {
    const allowedOrigin = process.env.ELECTRON_RENDERER_URL;
    if (allowedOrigin && url.startsWith(allowedOrigin)) {
      return;
    }
    if (!allowedOrigin && url.startsWith("file://")) {
      return;
    }
    event.preventDefault();
  });
  if (process.env.ELECTRON_RENDERER_URL) {
    void win.loadURL(process.env.ELECTRON_RENDERER_URL);
  } else {
    void win.loadFile(path.join(__dirname, "../renderer/index.html"));
  }
  return win;
}
function registerBaseIpc() {
  electron.ipcMain.handle("app:get-info", (event) => {
    if (!isValidSender(event)) {
      throw new Error("Unauthorized IPC sender");
    }
    return {
      name: electron.app.getName(),
      version: electron.app.getVersion(),
      platform: process.platform
    };
  });
  electron.ipcMain.handle("window:minimize", (event) => {
    if (!isValidSender(event)) throw new Error("Unauthorized IPC sender");
    mainWindow?.minimize();
  });
  electron.ipcMain.handle("window:toggle-maximize", (event) => {
    if (!isValidSender(event)) throw new Error("Unauthorized IPC sender");
    if (!mainWindow) return false;
    if (mainWindow.isMaximized()) {
      mainWindow.unmaximize();
      return false;
    }
    mainWindow.maximize();
    return true;
  });
  electron.ipcMain.handle("window:close", (event) => {
    if (!isValidSender(event)) throw new Error("Unauthorized IPC sender");
    mainWindow?.close();
  });
  electron.ipcMain.handle("window:is-maximized", (event) => {
    if (!isValidSender(event)) throw new Error("Unauthorized IPC sender");
    return mainWindow?.isMaximized() ?? false;
  });
}
electron.app.on("second-instance", () => {
  if (mainWindow) {
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.focus();
  }
});
electron.app.whenReady().then(() => {
  configureSecurityHeaders();
  registerBaseIpc();
  mainWindow = createMainWindow();
});
electron.app.on("window-all-closed", () => {
  if (process.platform !== "darwin") {
    electron.app.quit();
  }
});
