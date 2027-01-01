import { useEffect, useState } from 'react';
import { Disc3, Minus, Square, Copy, X } from 'lucide-react';
import './TitleBar.css';

export function TitleBar() {
  const [isMaximized, setIsMaximized] = useState(false);

  useEffect(() => {
    void window.vibeplay.window.isMaximized().then(setIsMaximized);
    return window.vibeplay.window.onMaximizedChange(setIsMaximized);
  }, []);

  return (
    <header className="titlebar">
      <div className="titlebar-brand">
        <Disc3 size={18} className="titlebar-icon" />
        <span className="titlebar-title">VibePlay</span>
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
