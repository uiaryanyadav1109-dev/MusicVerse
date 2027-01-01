import { useEffect, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Copy,
  Loader2,
  Minus,
  Palette,
  Search,
  Settings,
  Square,
  X
} from 'lucide-react';
import { useLibraryStore } from '@/store/libraryStore';
import { useUiStore } from '@/store/uiStore';
import './TitleBar.css';

export function TitleBar() {
  const [isMaximized, setIsMaximized] = useState(false);
  const searchInputRef = useRef<HTMLInputElement>(null);

  const searchQuery = useLibraryStore((s) => s.searchQuery);
  const setSearchQuery = useLibraryStore((s) => s.setSearchQuery);
  const scanProgress = useLibraryStore((s) => s.scanProgress);
  const cancelScan = useLibraryStore((s) => s.cancelScan);

  const historyIndex = useUiStore((s) => s.historyIndex);
  const historyLength = useUiStore((s) => s.history.length);
  const goBack = useUiStore((s) => s.goBack);
  const goForward = useUiStore((s) => s.goForward);
  const setView = useUiStore((s) => s.setView);
  const toggleTheme = useUiStore((s) => s.toggleTheme);
  const theme = useUiStore((s) => s.theme);

  const canGoBack = historyIndex > 0;
  const canGoForward = historyIndex < historyLength - 1;

  useEffect(() => {
    void window.vibeplay.window.isMaximized().then(setIsMaximized);
    const unsub = window.vibeplay.window.onMaximizedChange(setIsMaximized);

    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        searchInputRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      unsub();
      window.removeEventListener('keydown', onKeyDown);
    };
  }, []);

  const isScanning = scanProgress.status === 'scanning';

  return (
    <header className="titlebar">
      <div className="titlebar-nav">
        <button
          type="button"
          className="nav-circle-btn"
          disabled={!canGoBack}
          onClick={goBack}
          title="Back"
          aria-label="Back"
        >
          <ChevronLeft size={16} />
        </button>
        <button
          type="button"
          className="nav-circle-btn"
          disabled={!canGoForward}
          onClick={goForward}
          title="Forward"
          aria-label="Forward"
        >
          <ChevronRight size={16} />
        </button>
      </div>

      <div className="titlebar-center">
        <div className="titlebar-search">
          <Search size={14} className="titlebar-search-icon" />
          <input
            ref={searchInputRef}
            type="text"
            value={searchQuery}
            onChange={(e) => void setSearchQuery(e.target.value)}
            placeholder="Search songs, artists, albums, genres... (Ctrl+K)"
            className="titlebar-search-input"
          />
          {searchQuery && (
            <button
              type="button"
              className="titlebar-search-clear"
              aria-label="Clear search"
              onClick={() => void setSearchQuery('')}
            >
              <X size={13} />
            </button>
          )}
        </div>

        {isScanning && (
          <div className="titlebar-scan-pill" title={scanProgress.currentFile ?? 'Scanning library...'}>
            <Loader2 size={13} className="spin" />
            <span>
              Scanning {scanProgress.processedFiles}
              {scanProgress.totalFiles > 0 ? ` / ${scanProgress.totalFiles}` : '...'}
            </span>
            <button
              type="button"
              className="scan-cancel-btn"
              title="Cancel scan"
              aria-label="Cancel scan"
              onClick={() => void cancelScan()}
            >
              <X size={12} />
            </button>
          </div>
        )}
      </div>

      <div className="titlebar-right">
        <div className="titlebar-shortcuts">
          <button
            type="button"
            className="shortcut-btn"
            title={`Switch Theme (Current: ${theme})`}
            onClick={toggleTheme}
          >
            <Palette size={15} />
          </button>
          <button
            type="button"
            className="shortcut-btn"
            title="Settings & Folders"
            onClick={() => {
              void setSearchQuery('');
              setView('settings');
            }}
          >
            <Settings size={15} />
          </button>
        </div>

        <div className="titlebar-controls">
          <button
            type="button"
            className="titlebar-btn"
            aria-label="Minimize"
            onClick={() => void window.vibeplay.window.minimize()}
          >
            <Minus size={15} />
          </button>
          <button
            type="button"
            className="titlebar-btn"
            aria-label={isMaximized ? 'Restore' : 'Maximize'}
            onClick={() => void window.vibeplay.window.toggleMaximize()}
          >
            {isMaximized ? <Copy size={13} /> : <Square size={13} />}
          </button>
          <button
            type="button"
            className="titlebar-btn titlebar-btn--close"
            aria-label="Close"
            onClick={() => void window.vibeplay.window.close()}
          >
            <X size={15} />
          </button>
        </div>
      </div>
    </header>
  );
}
