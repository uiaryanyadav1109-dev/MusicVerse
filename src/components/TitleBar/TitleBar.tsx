import { useEffect, useRef, useState } from 'react';
import { Disc3, Loader2, Minus, Square, Copy, Search, X } from 'lucide-react';
import { useLibraryStore } from '@/store/libraryStore';
import './TitleBar.css';

export function TitleBar() {
  const [isMaximized, setIsMaximized] = useState(false);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const searchQuery = useLibraryStore((s) => s.searchQuery);
  const setSearchQuery = useLibraryStore((s) => s.setSearchQuery);
  const scanProgress = useLibraryStore((s) => s.scanProgress);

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
      <div className="titlebar-brand">
        <Disc3 size={18} className="titlebar-icon" />
        <span className="titlebar-title">VibePlay</span>
      </div>

      <div className="titlebar-center">
        <div className="titlebar-search">
          <Search size={14} className="titlebar-search-icon" />
          <input
            ref={searchInputRef}
            type="text"
            value={searchQuery}
            onChange={(e) => void setSearchQuery(e.target.value)}
            placeholder="Search tracks, artists, albums... (Ctrl+K)"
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
              {scanProgress.totalFiles > 0 ? ` / ${scanProgress.totalFiles}` : ''}
            </span>
          </div>
        )}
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
    </header>
  );
}
