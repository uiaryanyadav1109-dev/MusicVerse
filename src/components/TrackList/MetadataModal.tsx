import { useState } from 'react';
import { Save, X } from 'lucide-react';
import type { Track } from '@shared/types/music';
import { libraryService } from '@/services/libraryService';
import './SongInfoModal.css';

interface MetadataModalProps {
  track: Track;
  onClose: () => void;
  onSaved: () => void;
}

export function MetadataModal({ track, onClose, onSaved }: MetadataModalProps) {
  const [title, setTitle] = useState(track.title);
  const [artistName, setArtistName] = useState(track.artistName);
  const [albumTitle, setAlbumTitle] = useState(track.albumTitle);
  const [albumArtist, setAlbumArtist] = useState(track.albumArtist ?? '');
  const [genre, setGenre] = useState(track.genre ?? '');
  const [year, setYear] = useState(track.year ? String(track.year) : '');
  const [trackNumber, setTrackNumber] = useState(track.trackNumber ? String(track.trackNumber) : '');
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    setSaving(true);
    try {
      await libraryService.updateTrackMetadata({
        trackId: track.id,
        title: title.trim(),
        artistName: artistName.trim() || 'Unknown Artist',
        albumTitle: albumTitle.trim() || 'Unknown Album',
        albumArtist: albumArtist.trim() || null,
        genre: genre.trim() || null,
        year: year ? Number(year) : null,
        trackNumber: trackNumber ? Number(trackNumber) : null
      });
      onSaved();
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <form
        className="song-info-modal"
        onClick={(e) => e.stopPropagation()}
        onSubmit={(e) => void handleSubmit(e)}
      >
        <div className="song-info-header">
          <span>Edit Library Metadata</span>
          <button type="button" className="song-info-close" onClick={onClose}>
            <X size={16} />
          </button>
        </div>

        <div className="song-info-grid">
          <label className="info-cell" style={{ gridColumn: 'span 2' }}>
            <span className="info-label">Title</span>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="sidebar-new-input"
            />
          </label>
          <label className="info-cell">
            <span className="info-label">Artist</span>
            <input
              type="text"
              value={artistName}
              onChange={(e) => setArtistName(e.target.value)}
              className="sidebar-new-input"
            />
          </label>
          <label className="info-cell">
            <span className="info-label">Album</span>
            <input
              type="text"
              value={albumTitle}
              onChange={(e) => setAlbumTitle(e.target.value)}
              className="sidebar-new-input"
            />
          </label>
          <label className="info-cell">
            <span className="info-label">Album Artist</span>
            <input
              type="text"
              value={albumArtist}
              onChange={(e) => setAlbumArtist(e.target.value)}
              className="sidebar-new-input"
            />
          </label>
          <label className="info-cell">
            <span className="info-label">Genre</span>
            <input
              type="text"
              value={genre}
              onChange={(e) => setGenre(e.target.value)}
              className="sidebar-new-input"
            />
          </label>
          <label className="info-cell">
            <span className="info-label">Year</span>
            <input
              type="number"
              min={1000}
              max={2999}
              value={year}
              onChange={(e) => setYear(e.target.value)}
              className="sidebar-new-input"
            />
          </label>
          <label className="info-cell">
            <span className="info-label">Track #</span>
            <input
              type="number"
              min={1}
              max={999}
              value={trackNumber}
              onChange={(e) => setTrackNumber(e.target.value)}
              className="sidebar-new-input"
            />
          </label>
        </div>

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
          <button type="button" className="secondary-btn" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="primary-btn" disabled={saving}>
            <Save size={14} /> {saving ? 'Saving...' : 'Save Changes'}
          </button>
        </div>
      </form>
    </div>
  );
}
