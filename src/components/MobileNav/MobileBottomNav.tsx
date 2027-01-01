import { Disc, Home, Music, Settings, SlidersHorizontal } from 'lucide-react';
import { useUiStore } from '@/store/uiStore';
import './MobileBottomNav.css';

export function MobileBottomNav() {
  const activeView = useUiStore((s) => s.activeView);
  const setView = useUiStore((s) => s.setView);

  return (
    <nav className="mobile-bottom-nav" aria-label="Mobile navigation">
      <button
        type="button"
        className={`mobile-nav-btn ${activeView === 'home' ? 'active' : ''}`}
        onClick={() => setView('home')}
      >
        <Home size={18} />
        <span>Home</span>
      </button>
      <button
        type="button"
        className={`mobile-nav-btn ${activeView === 'tracks' ? 'active' : ''}`}
        onClick={() => setView('tracks')}
      >
        <Music size={18} />
        <span>Songs</span>
      </button>
      <button
        type="button"
        className={`mobile-nav-btn ${activeView === 'albums' || activeView === 'album-detail' ? 'active' : ''}`}
        onClick={() => setView('albums')}
      >
        <Disc size={18} />
        <span>Albums</span>
      </button>
      <button
        type="button"
        className={`mobile-nav-btn ${activeView === 'equalizer' ? 'active' : ''}`}
        onClick={() => setView('equalizer')}
      >
        <SlidersHorizontal size={18} />
        <span>EQ</span>
      </button>
      <button
        type="button"
        className={`mobile-nav-btn ${activeView === 'settings' ? 'active' : ''}`}
        onClick={() => setView('settings')}
      >
        <Settings size={18} />
        <span>Settings</span>
      </button>
    </nav>
  );
}
