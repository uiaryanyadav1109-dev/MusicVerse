import { Maximize2, Pause, Play, SkipBack, SkipForward } from 'lucide-react';
import { Artwork } from '@/components/Artwork/Artwork';
import { usePlayerStore } from '@/store/playerStore';
import { useUiStore } from '@/store/uiStore';
import { formatDuration } from '@/utils/format';
import './PwaMiniPlayer.css';

export function PwaMiniPlayer() {
  const currentTrack = usePlayerStore((s) => s.currentTrack);
  const isPlaying = usePlayerStore((s) => s.isPlaying);
  const positionSec = usePlayerStore((s) => s.positionSec);
  const durationSec = usePlayerStore((s) => s.durationSec);
  const togglePlay = usePlayerStore((s) => s.togglePlay);
  const next = usePlayerStore((s) => s.next);
  const previous = usePlayerStore((s) => s.previous);
  const seek = usePlayerStore((s) => s.seek);
  const toggleMiniPlayer = useUiStore((s) => s.toggleMiniPlayer);

  return (
    <div className="pwa-mini-player" role="region" aria-label="Mini Player">
      <div className="pwa-mini-header">
        <span className="pwa-mini-badge">Mini Player</span>
        <button
          type="button"
          className="pwa-mini-expand"
          onClick={toggleMiniPlayer}
          title="Restore Full Player (Ctrl+M)"
        >
          <Maximize2 size={14} />
        </button>
      </div>

      <div className="pwa-mini-body">
        <Artwork hash={currentTrack?.artworkHash} size={48} radius={8} />
        <div className="pwa-mini-meta">
          <div className="pwa-mini-title">{currentTrack?.title ?? 'No track selected'}</div>
          <div className="pwa-mini-artist">{currentTrack?.artistName ?? 'MusicVault'}</div>
        </div>
        <div className="pwa-mini-controls">
          <button type="button" className="pwa-mini-btn" onClick={() => void previous()}>
            <SkipBack size={15} fill="currentColor" />
          </button>
          <button type="button" className="pwa-mini-play" onClick={() => void togglePlay()}>
            {isPlaying ? <Pause size={15} fill="currentColor" /> : <Play size={15} fill="currentColor" />}
          </button>
          <button type="button" className="pwa-mini-btn" onClick={() => void next()}>
            <SkipForward size={15} fill="currentColor" />
          </button>
        </div>
      </div>

      <div className="pwa-mini-seek">
        <span>{formatDuration(positionSec)}</span>
        <input
          type="range"
          min={0}
          max={Math.max(durationSec, 1)}
          step={0.1}
          value={Math.min(positionSec, durationSec || 0)}
          onChange={(e) => seek(Number(e.target.value))}
        />
        <span>{formatDuration(durationSec)}</span>
      </div>
    </div>
  );
}
