import { app, BrowserWindow, globalShortcut, Menu, nativeImage, Notification, Tray } from 'electron';

let tray: Tray | null = null;
let isQuitting = false;

// Minimal valid 16x16 violet-circle PNG icon encoded in base64 so Tray always has a crisp icon
const TRAY_ICON_DATA_URL =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAABAAAAAQCAYAAAAf8/9hAAAAWElEQVR42mNgGAWjAAwMjP8ZGBgY/zMwMPxHk4MpwGQA0yAyBq8BjIwQNooYugZUMTQNsGlAswGdBqg0IKsBqg3IaoBqA7IaoNqArAaoNiCrAaoNRkEAABtZExH3H3n2AAAAAElFTkSuQmCC';

export function setAppQuitting(quitting: boolean): void {
  isQuitting = quitting;
}

export function getAppQuitting(): boolean {
  return isQuitting;
}

export function createSystemTray(getMainWindow: () => BrowserWindow | null): void {
  if (tray) return;
  const icon = nativeImage.createFromDataURL(TRAY_ICON_DATA_URL);
  tray = new Tray(icon);
  tray.setToolTip('VibePlay — Offline Music Player');

  const sendCmd = (cmd: 'toggle-play' | 'next' | 'previous') => {
    getMainWindow()?.webContents.send('app:global-command', cmd);
  };

  const contextMenu = Menu.buildFromTemplate([
    {
      label: 'Show VibePlay',
      click: () => {
        const win = getMainWindow();
        if (win) {
          if (win.isMinimized()) win.restore();
          win.show();
          win.focus();
        }
      }
    },
    { type: 'separator' },
    { label: 'Play / Pause', click: () => sendCmd('toggle-play') },
    { label: 'Next Track', click: () => sendCmd('next') },
    { label: 'Previous Track', click: () => sendCmd('previous') },
    { type: 'separator' },
    {
      label: 'Quit VibePlay',
      click: () => {
        isQuitting = true;
        app.quit();
      }
    }
  ]);

  tray.setContextMenu(contextMenu);
  tray.on('click', () => {
    const win = getMainWindow();
    if (!win) return;
    if (win.isVisible()) {
      win.focus();
    } else {
      win.show();
    }
  });
}

export function registerGlobalShortcuts(getMainWindow: () => BrowserWindow | null): void {
  unregisterGlobalShortcuts();
  const sendCmd = (cmd: 'toggle-play' | 'next' | 'previous') => {
    getMainWindow()?.webContents.send('app:global-command', cmd);
  };

  const shortcuts: Array<[string, () => void]> = [
    ['MediaPlayPause', () => sendCmd('toggle-play')],
    ['MediaNextTrack', () => sendCmd('next')],
    ['MediaPreviousTrack', () => sendCmd('previous')],
    ['CommandOrControl+Shift+Space', () => sendCmd('toggle-play')],
    ['CommandOrControl+Shift+Right', () => sendCmd('next')],
    ['CommandOrControl+Shift+Left', () => sendCmd('previous')]
  ];

  for (const [accel, fn] of shortcuts) {
    try {
      globalShortcut.register(accel, fn);
    } catch {
      // Ignore if another app owns the global shortcut
    }
  }
}

export function unregisterGlobalShortcuts(): void {
  globalShortcut.unregisterAll();
}

export function showTrackNotification(title: string, body: string): void {
  if (!Notification.isSupported()) return;
  const n = new Notification({ title, body, silent: true });
  n.show();
}

export function destroyTray(): void {
  if (tray) {
    tray.destroy();
    tray = null;
  }
}
