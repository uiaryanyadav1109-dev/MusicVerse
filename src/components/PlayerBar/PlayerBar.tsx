import {
  Activity,
  AlertCircle,
  FileText,
  Heart,
  ListMusic,
  Minimize2,
  Pause,
  Play,
  Repeat,
  Repeat1,
  Shuffle,
  SkipBack,
  SkipForward,
  SlidersHorizontal,
  Square,
  Volume2,
  VolumeX,
  X
} from 'lucide-react';
import { Artwork } from '@/components/Artwork/Artwork';
import { useLibraryStore } from '@/store/libraryStore';
import { usePlayerStore } from '@/store/playerStore';
import { useUiStore } from '@/store/uiStore';
import { formatDuration } from '@/utils/format';
import { EqualizerPopover } from './EqualizerPopover';
import { VisualizerBar } from './VisualizerBar';
import './PlayerBar.css';

export function PlayerBar() {
  const currentTrack = usePlayerStore((s) => s.currentTrack);
  const isPlaying = usePlayerStore((s) => s.isPlaying);
  const positionSec = usePlayerStore((s) => s.positionSec);
  const durationSec = usePlayerStore((s) => s.durationSec);
  const volume = usePlayerStore((s) => s.volume);
  const isMuted = usePlayerStore((s) => s.isMuted);
  const repeatMode = usePlayerStore((s) => s.repeatMode);
  const shuffleEnabled = usePlayerStore((s) => s.shuffleEnabled);
  const togglePlay = usePlayerStore((s) => s.togglePlay);
  const stop = usePlayerStore((s) => s.stop);
  const next = usePlayerStore((s) => s.next);
  const previous = usePlayerStore((s) => s.previous);
  const errorMessage = usePlayerStore((s) => s.errorMessage);
  const clearError = usePlayerStore((s) => s.clearError);
  const seek = usePlayerStore((s) => s.seek);
  const setVolume = usePlayerStore((s) => s.setVolume);
  const toggleMute = usePlayerStore((s) => s.toggleMute);
  const cycleRepeat = usePlayerStore((s) => s.cycleRepeat);
  const toggleShuffle = usePlayerStore((s) => s.toggleShuffle);

  const toggleFavorite = useLibraryStore((s) => s.toggleFavorite);
  const tracks = useLibraryStore((s) => s.tracks);

  const rightPanel = useUiStore((s) => s.rightPanel);
  const isEqOpen = useUiStore((s) => s.isEqOpen);
  const isVisualizerOpen = useUiStore((s) => s.isVisualizerOpen);
  const toggleQueue = useUiStore((s) => s.toggleQueue);
  const toggleLyrics = useUiStore((s) => s.toggleLyrics);
  const toggleEq = useUiStore((s) => s.toggleEq);
  const toggleVisualizer = useUiStore((s) => s.toggleVisualizer);
  const toggleMiniPlayer = useUiStore((s) => s.toggleMiniPlayer);
  const setView = useUiStore((s) => s.setView);

  const liveTrack = currentTrack
    ? tracks.find((t) => t.id === currentTrack.id) ?? currentTrack
    : null;

  return (
    <footer className="playerbar-shell">
      {errorMessage && (
        <div className="player-error-banner">
          <AlertCircle size={14} />
          <span>{errorMessage}</span>
          <button type="button" className="player-error-close" onClick={clearError} aria-label="Dismiss">
            <X size={13} />
          </button>
        </div>
      )}
      {isVisualizerOpen && <VisualizerBar />}

      <div className="playerbar">
        <div className="playerbar-left">
          {liveTrack ? (
            <>
              <div
                style={{ display: 'flex', alignItems: 'center', gap: 12, minWidth: 0, flex: 1, cursor: 'pointer' }}
                onClick={() => setView('now-playing')}
                title="Open Now Playing"
              >
                <Artwork hash={liveTrack.artworkHash} size={48} radius={6} />
                <div className="player-track-info">
                  <div className="player-track-title">{liveTrack.title}</div>
                  <div className="player-track-artist">{liveTrack.artistName}</div>
                </div>
              </div>
              <button
                type="button"
                className={`player-icon-btn ${liveTrack.isFavorite ? 'is-fav' : ''}`}
                title="Toggle Favorite"
                onClick={() => void toggleFavorite(liveTrack.id)}
              >
                <Heart size={16} fill={liveTrack.isFavorite ? 'currentColor' : 'none'} />
              </button>
            </>
          ) : (
            <div className="player-empty">Select a track to play</div>
          )}
        </div>

        <div className="playerbar-center">
          <div className="player-controls">
            <button
              type="button"
              className={`player-icon-btn ${shuffleEnabled ? 'active' : ''}`}
              title="Shuffle"
              onClick={toggleShuffle}
            >
              <Shuffle size={16} />
            </button>
            <button
              type="button"
              className="player-icon-btn"
              title="Previous"
              onClick={() => void previous()}
            >
              <SkipBack size={18} fill="currentColor" />
            </button>
            <button
              type="button"
              className="player-play-btn"
              title={isPlaying ? 'Pause' : 'Play'}
              onClick={() => void togglePlay()}
            >
              {isPlaying ? <Pause size={18} fill="currentColor" /> : <Play size={18} fill="currentColor" />}
            </button>
            <button
              type="button"
              className="player-icon-btn"
              title="Stop"
              onClick={stop}
            >
              <Square size={14} fill="currentColor" />
            </button>
            <button
              type="button"
              className="player-icon-btn"
              title="Next"
              onClick={() => void next()}
            >
              <SkipForward size={18} fill="currentColor" />
            </button>
            <button
              type="button"
              className={`player-icon-btn ${repeatMode !== 'off' ? 'active' : ''}`}
              title={`Repeat: ${repeatMode}`}
              onClick={cycleRepeat}
            >
              {repeatMode === 'one' ? <Repeat1 size={16} /> : <Repeat size={16} />}
            </button>
          </div>

          <div className="player-seek-row">
            <span className="player-time">{formatDuration(positionSec)}</span>
            <input
              type="range"
              min={0}
              max={Math.max(durationSec, 1)}
              step={0.1}
              value={Math.min(positionSec, durationSec || 0)}
              onChange={(e) => seek(Number(e.target.value))}
              className="player-seek-slider"
              aria-label="Seek"
            />
            <span className="player-time">{formatDuration(durationSec)}</span>
          </div>
        </div>

        <div className="playerbar-right">
          <div className="eq-anchor">
            <button
              type="button"
              className={`player-icon-btn ${isEqOpen ? 'active' : ''}`}
              title="Equalizer"
              onClick={toggleEq}
            >
              <SlidersHorizontal size={16} />
            </button>
            {isEqOpen && <EqualizerPopover />}
          </div>

          <button
            type="button"
            className={`player-icon-btn ${isVisualizerOpen ? 'active' : ''}`}
            title="Spectrum Visualizer"
            onClick={toggleVisualizer}
          >
            <Activity size={16} />
          </button>

          <button
            type="button"
            className={`player-icon-btn ${rightPanel === 'lyrics' ? 'active' : ''}`}
            title="Lyrics"
            onClick={toggleLyrics}
          >
            <FileText size={16} />
          </button>

          <button
            type="button"
            className={`player-icon-btn ${rightPanel === 'queue' ? 'active' : ''}`}
            title="Up Next Queue"
            onClick={toggleQueue}
          >
            <ListMusic size={16} />
          </button>

          <button
            type="button"
            className="player-icon-btn"
            title="Mini Player (Ctrl+M)"
            onClick={toggleMiniPlayer}
          >
            <Minimize2 size={15} />
          </button>

          <div className="player-volume">
            <button
              type="button"
              className="player-icon-btn"
              title={isMuted ? 'Unmute' : 'Mute'}
              onClick={toggleMute}
            >
              {isMuted || volume === 0 ? <VolumeX size={16} /> : <Volume2 size={16} />}
            </button>
            <input
              type="range"
              min={0}
              max={1}
              step={0.01}
              value={isMuted ? 0 : volume}
              onChange={(e) => setVolume(Number(e.target.value))}
              className="player-volume-slider"
              aria-label="Volume"
            />
          </div>
        </div>
      </div>
    </footer>
  );
}
