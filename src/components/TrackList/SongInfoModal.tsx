import { X } from 'lucide-react';
import type { Track } from '@shared/types/music';
import { Artwork } from '@/components/Artwork/Artwork';
import { formatDuration } from '@/utils/format';
import './SongInfoModal.css';

interface SongInfoModalProps {
  track: Track;
  onClose: () => void;
}

export function SongInfoModal({ track, onClose }: SongInfoModalProps) {
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="song-info-modal" onClick={(e) => e.stopPropagation()}>
        <div className="song-info-header">
          <span>Song Information</span>
          <button type="button" className="song-info-close" onClick={onClose} aria-label="Close">
            <X size={16} />
          </button>
        </div>

        <div className="song-info-hero">
          <Artwork hash={track.artworkHash} size={76} radius={10} />
          <div className="song-info-hero-meta">
            <div className="song-info-title">{track.title}</div>
            <div className="song-info-artist">{track.artistName}</div>
            <div className="song-info-album">{track.albumTitle}</div>
          </div>
        </div>

        <div className="song-info-grid">
          <div className="info-cell">
            <span className="info-label">Album Artist</span>
            <span className="info-value">{track.albumArtist ?? track.artistName}</span>
          </div>
          <div className="info-cell">
            <span className="info-label">Genre</span>
            <span className="info-value">{track.genre ?? '—'}</span>
          </div>
          <div className="info-cell">
            <span className="info-label">Year</span>
            <span className="info-value">{track.year ?? '—'}</span>
          </div>
          <div className="info-cell">
            <span className="info-label">Track / Disc</span>
            <span className="info-value">
              {track.trackNumber ?? '—'} {track.discNumber ? `(Disc ${track.discNumber})` : ''}
            </span>
          </div>
          <div className="info-cell">
            <span className="info-label">Duration</span>
            <span className="info-value">{formatDuration(track.durationSec)}</span>
          </div>
          <div className="info-cell">
            <span className="info-label">Format</span>
            <span className="info-value">
              {track.codec ?? 'Unknown'} {track.lossless ? '(Lossless)' : ''}
            </span>
          </div>
          <div className="info-cell">
            <span className="info-label">Bitrate</span>
            <span className="info-value">
              {track.bitrate ? `${Math.round(track.bitrate / 1000)} kbps` : '—'}
            </span>
          </div>
          <div className="info-cell">
            <span className="info-label">Sample Rate</span>
            <span className="info-value">
              {track.sampleRate ? `${(track.sampleRate / 1000).toFixed(1)} kHz` : '—'}
            </span>
          </div>
          <div className="info-cell">
            <span className="info-label">Play Count</span>
            <span className="info-value">{track.playCount}</span>
          </div>
          <div className="info-cell">
            <span className="info-label">Date Added</span>
            <span className="info-value">{new Date(track.dateAdded).toLocaleDateString()}</span>
          </div>
        </div>
      </div>
    </div>
  );
}
