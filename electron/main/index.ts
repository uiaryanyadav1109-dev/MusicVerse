import { app, BrowserWindow, protocol, session } from 'electron';
import { join } from 'path';
import { closeDatabase, configurePortableMode, initDatabase } from './db/connection';
import { stateRepo } from './db/repositories/stateRepo';
import { registerIpcHandlers } from './ipc/registerHandlers';
import { registerMediaProtocol } from './protocol';
import { ScanManager } from './scanner/scanManager';
import {
  createSystemTray,
  destroyTray,
  getAppQuitting,
  registerGlobalShortcuts,
  setAppQuitting,
  unregisterGlobalShortcuts
} from './trayAndShortcuts';

// Register custom media scheme before app ready so Chromium treats it as a secure streaming origin
protocol.registerSchemesAsPrivileged([
  {
    scheme: 'vibeplay-media',
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true,
      stream: true,
      corsEnabled: false
    }
  }
]);

const gotSingleInstanceLock = app.requestSingleInstanceLock();
if (!gotSingleInstanceLock) {
  app.quit();
}

let mainWindow: BrowserWindow | null = null;
let scanManager: ScanManager | null = null;

function configureSecurityHeaders(): void {
  session.defaultSession.webRequest.onHeadersReceived((details, callback) => {
    const isDev = Boolean(process.env.ELECTRON_RENDERER_URL);
    const csp = isDev
      ? "default-src 'self' http://localhost:* ws://localhost:*; script-src 'self' 'unsafe-inline' http://localhost:*; style-src 'self' 'unsafe-inline' http://localhost:*; media-src 'self' vibeplay-media:; img-src 'self' vibeplay-media: data:; connect-src 'self' http://localhost:* ws://localhost:*;"
      : "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; media-src 'self' vibeplay-media:; img-src 'self' vibeplay-media: data:; connect-src 'self'; object-src 'none'; base-uri 'self';";

    callback({
      responseHeaders: {
        ...details.responseHeaders,
        'Content-Security-Policy': [csp]
      }
    });
  });
}

function createMainWindow(): BrowserWindow {
  const win = new BrowserWindow({
    width: 1280,
    height: 820,
    minWidth: 960,
    minHeight: 640,
    frame: false,
    backgroundColor: '#0e0f13',
    show: false,
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
      allowRunningInsecureContent: false,
      backgroundThrottling: false
    }
  });

  win.once('ready-to-show', () => {
    win.show();
  });

  win.on('maximize', () => {
    win.webContents.send('window:maximized-changed', true);
  });

  win.on('unmaximize', () => {
    win.webContents.send('window:maximized-changed', false);
  });

  win.on('close', (event) => {
    const settings = stateRepo.getAllSettings();
    if (!getAppQuitting() && settings.minimizeToTray === true) {
      event.preventDefault();
      win.hide();
    }
  });

  // Block all external navigations and new-window popups
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', (event, url) => {
    const allowedOrigin = process.env.ELECTRON_RENDERER_URL;
    if (allowedOrigin && url.startsWith(allowedOrigin)) {
      return;
    }
    if (!allowedOrigin && url.startsWith('file://')) {
      return;
    }
    event.preventDefault();
  });

  if (process.env.ELECTRON_RENDERER_URL) {
    void win.loadURL(process.env.ELECTRON_RENDERER_URL);
  } else {
    void win.loadFile(join(__dirname, '../renderer/index.html'));
  }

  return win;
}

app.on('second-instance', () => {
  if (mainWindow) {
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.focus();
  }
});

app.whenReady().then(() => {
  app.setAppUserModelId('com.vibeplay.desktop');
  configurePortableMode();
  initDatabase();
  registerMediaProtocol();
  configureSecurityHeaders();

  scanManager = new ScanManager(() => mainWindow);
  registerIpcHandlers({
    getMainWindow: () => mainWindow,
    triggerScanAll: () => scanManager!.scanAll(),
    triggerScanFolder: (folderId) => scanManager!.scanFolder(folderId),
    cancelScan: () => scanManager!.cancelScan(),
    onFolderAdded: () => {
      scanManager?.startWatching();
      void scanManager?.scanAll();
    },
    onFolderRemoved: () => {
      scanManager?.startWatching();
      mainWindow?.webContents.send('library:updated');
    }
  });

  mainWindow = createMainWindow();
  createSystemTray(() => mainWindow);
  const settings = stateRepo.getAllSettings();
  if (settings.globalShortcutsEnabled !== false) {
    registerGlobalShortcuts(() => mainWindow);
  }
  scanManager.startWatching();
  // Incremental startup sync for remembered folders
  mainWindow.once('ready-to-show', () => {
    void scanManager?.scanAll();
  });
});

app.on('before-quit', () => {
  setAppQuitting(true);
});

app.on('will-quit', () => {
  unregisterGlobalShortcuts();
  destroyTray();
  scanManager?.shutdown();
  closeDatabase();
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
