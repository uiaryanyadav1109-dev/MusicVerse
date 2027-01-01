import { Maximize2, Pause, Pin, Play, SkipBack, SkipForward, X } from 'lucide-react';
import { Artwork } from '@/components/Artwork/Artwork';
import { usePlayerStore } from '@/store/playerStore';
import { useUiStore } from '@/store/uiStore';
import { formatDuration } from '@/utils/format';
import './MiniPlayer.css';

export function MiniPlayer() {
  const currentTrack = usePlayerStore((s) => s.currentTrack);
  const isPlaying = usePlayerStore((s) => s.isPlaying);
  const positionSec = usePlayerStore((s) => s.positionSec);
  const durationSec = usePlayerStore((s) => s.durationSec);
  const togglePlay = usePlayerStore((s) => s.togglePlay);
  const next = usePlayerStore((s) => s.next);
  const previous = usePlayerStore((s) => s.previous);
  const seek = usePlayerStore((s) => s.seek);

  const alwaysOnTop = useUiStore((s) => s.alwaysOnTop);
  const toggleMiniPlayer = useUiStore((s) => s.toggleMiniPlayer);
  const toggleAlwaysOnTop = useUiStore((s) => s.toggleAlwaysOnTop);

  return (
    <div className="mini-player">
      <div className="mini-topbar">
        <span className="mini-brand">VibePlay Mini</span>
        <div className="mini-win-actions">
          <button
            type="button"
            className={`mini-icon-btn ${alwaysOnTop ? 'active' : ''}`}
            title="Always on Top"
            onClick={() => void toggleAlwaysOnTop()}
          >
            <Pin size={13} />
          </button>
          <button
            type="button"
            className="mini-icon-btn"
            title="Expand to Full Player (Ctrl+M)"
            onClick={() => void toggleMiniPlayer()}
          >
            <Maximize2 size={13} />
          </button>
          <button
            type="button"
            className="mini-icon-btn danger"
            title="Close"
            onClick={() => void window.vibeplay.window.close()}
          >
            <X size={14} />
          </button>
        </div>
      </div>

      <div className="mini-body">
        <Artwork hash={currentTrack?.artworkHash} size={56} radius={8} />
        <div className="mini-meta">
          <div className="mini-title">{currentTrack?.title ?? 'No track selected'}</div>
          <div className="mini-artist">{currentTrack?.artistName ?? 'VibePlay Offline'}</div>
          <div className="mini-controls">
            <button type="button" className="mini-ctrl-btn" onClick={() => void previous()}>
              <SkipBack size={16} fill="currentColor" />
            </button>
            <button type="button" className="mini-play-btn" onClick={() => void togglePlay()}>
              {isPlaying ? <Pause size={16} fill="currentColor" /> : <Play size={16} fill="currentColor" />}
            </button>
            <button type="button" className="mini-ctrl-btn" onClick={() => void next()}>
              <SkipForward size={16} fill="currentColor" />
            </button>
          </div>
        </div>
      </div>

      <div className="mini-seek-row">
        <span className="mini-time">{formatDuration(positionSec)}</span>
        <input
          type="range"
          min={0}
          max={Math.max(durationSec, 1)}
          step={0.1}
          value={Math.min(positionSec, durationSec || 0)}
          onChange={(e) => seek(Number(e.target.value))}
          className="mini-seek-slider"
        />
        <span className="mini-time">{formatDuration(durationSec)}</span>
      </div>
    </div>
  );
}
