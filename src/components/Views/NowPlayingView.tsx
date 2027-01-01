import { useEffect, useRef, useState } from 'react';
import {
  ChevronDown,
  FileText,
  Heart,
  ListMusic,
  Music,
  Pause,
  Play,
  Repeat,
  Repeat1,
  Shuffle,
  SkipBack,
  SkipForward,
  SlidersHorizontal,
  Volume2,
  VolumeX
} from 'lucide-react';
import { Artwork } from '@/components/Artwork/Artwork';
import { VisualizerBar } from '@/components/PlayerBar/VisualizerBar';
import { resolveArtworkUrl } from '@/services/artworkCache';
import { useLibraryStore } from '@/store/libraryStore';
import { usePlayerStore } from '@/store/playerStore';
import { useUiStore } from '@/store/uiStore';
import { formatDuration } from '@/utils/format';
import './Views.css';

export function NowPlayingView() {
  const currentTrack = usePlayerStore((s) => s.currentTrack);
  const isPlaying = usePlayerStore((s) => s.isPlaying);
  const positionSec = usePlayerStore((s) => s.positionSec);
  const durationSec = usePlayerStore((s) => s.durationSec);
  const volume = usePlayerStore((s) => s.volume);
  const isMuted = usePlayerStore((s) => s.isMuted);
  const repeatMode = usePlayerStore((s) => s.repeatMode);
  const shuffleEnabled = usePlayerStore((s) => s.shuffleEnabled);
  const togglePlay = usePlayerStore((s) => s.togglePlay);
  const next = usePlayerStore((s) => s.next);
  const previous = usePlayerStore((s) => s.previous);
  const seek = usePlayerStore((s) => s.seek);
  const setVolume = usePlayerStore((s) => s.setVolume);
  const toggleMute = usePlayerStore((s) => s.toggleMute);
  const cycleRepeat = usePlayerStore((s) => s.cycleRepeat);
  const toggleShuffle = usePlayerStore((s) => s.toggleShuffle);

  const tracks = useLibraryStore((s) => s.tracks);
  const toggleFavorite = useLibraryStore((s) => s.toggleFavorite);
  const setView = useUiStore((s) => s.setView);
  const goBack = useUiStore((s) => s.goBack);
  const toggleLyrics = useUiStore((s) => s.toggleLyrics);
  const toggleQueue = useUiStore((s) => s.toggleQueue);

  const touchStartRef = useRef<{ x: number; y: number; ignore: boolean } | null>(null);

  const handleTouchStart = (e: React.TouchEvent) => {
    const target = e.target as HTMLElement | null;
    const isSlider = target?.tagName === 'INPUT';
    const t = e.touches[0];
    touchStartRef.current = { x: t.clientX, y: t.clientY, ignore: Boolean(isSlider) };
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    const start = touchStartRef.current;
    touchStartRef.current = null;
    if (!start || start.ignore) return;
    const t = e.changedTouches[0];
    const dx = t.clientX - start.x;
    const dy = t.clientY - start.y;

    if (dy > 70 && Math.abs(dy) > Math.abs(dx)) {
      goBack();
    } else if (dx < -70 && Math.abs(dx) > Math.abs(dy)) {
      void next();
    } else if (dx > 70 && Math.abs(dx) > Math.abs(dy)) {
      void previous();
    }
  };

  const liveTrack = currentTrack
    ? tracks.find((t) => t.id === currentTrack.id) ?? currentTrack
    : null;

  const [bgArtUrl, setBgArtUrl] = useState<string | null>(null);
  useEffect(() => {
    let active = true;
    if (!liveTrack?.artworkHash) {
      setBgArtUrl(null);
      return;
    }
    void resolveArtworkUrl(liveTrack.artworkHash).then((url) => {
      if (active) setBgArtUrl(url);
    });
    return () => {
      active = false;
    };
  }, [liveTrack?.artworkHash]);

  if (!liveTrack) {
    return (
      <div className="view-container">
        <div className="home-empty-state">
          <div className="home-empty-icon">
            <Music size={34} />
          </div>
          <h1 className="home-empty-title">Nothing Playing</h1>
          <p className="home-empty-desc">
            Select any song from your offline library to see artwork, controls, and track details
            here.
          </p>
          <button type="button" className="primary-btn" onClick={() => setView('tracks')}>
            Browse Songs
          </button>
        </div>
      </div>
    );
  }

  return (
    <div
      className="view-container view-animate"
      style={{ position: 'relative' }}
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
    >
      {bgArtUrl && (
        <div
          aria-hidden="true"
          style={{
            position: 'absolute',
            inset: 0,
            backgroundImage: `url(${bgArtUrl})`,
            backgroundSize: 'cover',
            backgroundPosition: 'center',
            filter: 'blur(64px) saturate(1.3)',
            opacity: 0.18,
            pointerEvents: 'none',
            transform: 'scale(1.15)'
          }}
        />
      )}
      <div className="view-header" style={{ paddingBottom: 4, position: 'relative', zIndex: 1 }}>
        <button type="button" className="back-btn" onClick={goBack}>
          <ChevronDown size={16} /> Minimize
        </button>
        <span style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
          Swipe left/right to skip • Swipe down to minimize
        </span>
      </div>

      <div
        className="home-scroll"
        style={{
          alignItems: 'center',
          justifyContent: 'center',
          textAlign: 'center',
          gap: 16
        }}
      >
        <div style={{ width: 'clamp(130px, 28vmin, 240px)', height: 'clamp(130px, 28vmin, 240px)' }}>
          <Artwork hash={liveTrack.artworkHash} size={240} radius={16} />
        </div>

        <div>
          <h1 className="view-title" style={{ fontSize: 22 }}>
            {liveTrack.title}
          </h1>
          <p className="view-subtitle" style={{ fontSize: 14 }}>
            {liveTrack.artistName} • {liveTrack.albumTitle}
          </p>
          <p style={{ fontSize: 11.5, color: 'var(--text-muted)', marginTop: 4 }}>
            {liveTrack.codec ?? 'Audio'}
            {liveTrack.bitrate ? ` • ${Math.round(liveTrack.bitrate / 1000)} kbps` : ''}
            {liveTrack.lossless ? ' • Lossless' : ''}
          </p>
        </div>

        <div style={{ width: '100%', maxWidth: 480 }}>
          <VisualizerBar />
        </div>

        <div className="player-seek-row" style={{ maxWidth: 480, width: '100%' }}>
          <span className="player-time">{formatDuration(positionSec)}</span>
          <input
            type="range"
            min={0}
            max={Math.max(durationSec, 1)}
            step={0.1}
            value={Math.min(positionSec, durationSec || 0)}
            onChange={(e) => seek(Number(e.target.value))}
            className="player-seek-slider"
          />
          <span className="player-time">{formatDuration(durationSec)}</span>
        </div>

        <div className="player-controls" style={{ gap: 18 }}>
          <button
            type="button"
            className={`player-icon-btn ${shuffleEnabled ? 'active' : ''}`}
            onClick={toggleShuffle}
            title="Shuffle"
          >
            <Shuffle size={18} />
          </button>
          <button type="button" className="player-icon-btn" onClick={() => void previous()}>
            <SkipBack size={22} fill="currentColor" />
          </button>
          <button
            type="button"
            className="player-play-btn"
            style={{ width: 50, height: 50 }}
            onClick={() => void togglePlay()}
          >
            {isPlaying ? <Pause size={22} fill="currentColor" /> : <Play size={22} fill="currentColor" />}
          </button>
          <button type="button" className="player-icon-btn" onClick={() => void next()}>
            <SkipForward size={22} fill="currentColor" />
          </button>
          <button
            type="button"
            className={`player-icon-btn ${repeatMode !== 'off' ? 'active' : ''}`}
            onClick={cycleRepeat}
            title="Repeat"
          >
            {repeatMode === 'one' ? <Repeat1 size={18} /> : <Repeat size={18} />}
          </button>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 10, width: '100%', maxWidth: 220 }}>
          <button type="button" className="player-icon-btn" onClick={toggleMute} aria-label="Toggle Mute">
            {isMuted || volume === 0 ? <VolumeX size={16} /> : <Volume2 size={16} />}
          </button>
          <input
            type="range"
            min={0}
            max={1}
            step={0.01}
            value={isMuted ? 0 : volume}
            onChange={(e) => setVolume(Number(e.target.value))}
            className="player-seek-slider"
            aria-label="Volume"
          />
        </div>

        <div className="view-actions" style={{ flexWrap: 'wrap', justifyContent: 'center' }}>
          <button
            type="button"
            className="secondary-btn"
            onClick={() => void toggleFavorite(liveTrack.id)}
          >
            <Heart
              size={14}
              fill={liveTrack.isFavorite ? '#f43f5e' : 'none'}
              color={liveTrack.isFavorite ? '#f43f5e' : 'currentColor'}
            />
            {liveTrack.isFavorite ? 'Favorited' : 'Favorite'}
          </button>
          <button type="button" className="secondary-btn" onClick={() => setView('equalizer')}>
            <SlidersHorizontal size={14} /> Equalizer
          </button>
          <button type="button" className="secondary-btn" onClick={toggleLyrics}>
            <FileText size={14} /> Lyrics
          </button>
          <button type="button" className="secondary-btn" onClick={toggleQueue}>
            <ListMusic size={14} /> Queue
          </button>
        </div>
      </div>
    </div>
  );
}
