import { useEffect, useState } from 'react';
import { ArrowLeft, Play, Shuffle } from 'lucide-react';
import type { Album, Track } from '@shared/types/music';
import { Artwork } from '@/components/Artwork/Artwork';
import { TrackList } from '@/components/TrackList/TrackList';
import { libraryService } from '@/services/libraryService';
import { usePlayerStore } from '@/store/playerStore';
import { useUiStore } from '@/store/uiStore';
import { formatTotalDuration } from '@/utils/format';
import './Views.css';

export function AlbumDetailView({ albumId }: { albumId: string }) {
  const [detail, setDetail] = useState<{ album: Album; tracks: Track[] } | null>(null);
  const setView = useUiStore((s) => s.setView);
  const playTrack = usePlayerStore((s) => s.playTrack);
  const playShuffled = usePlayerStore((s) => s.playShuffled);

  useEffect(() => {
    void libraryService.getAlbumDetail(albumId).then(setDetail);
  }, [albumId]);

  if (!detail) {
    return (
      <div className="view-container">
        <div className="view-header">
          <button type="button" className="back-btn" onClick={() => setView('albums')}>
            <ArrowLeft size={15} /> Back to Albums
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="view-container">
      <div className="detail-hero">
        <Artwork hash={detail.album.artworkHash} size={136} radius={10} />
        <div className="detail-meta">
          <button type="button" className="back-btn" onClick={() => setView('albums')}>
            <ArrowLeft size={14} /> Albums
          </button>
          <h1 className="view-title">{detail.album.title}</h1>
          <p className="view-subtitle">
            {detail.album.artistName}
            {detail.album.year ? ` • ${detail.album.year}` : ''} • {detail.tracks.length} tracks •{' '}
            {formatTotalDuration(detail.album.totalDurationSec)}
          </p>
          {detail.tracks.length > 0 && (
            <div className="view-actions" style={{ marginTop: 6 }}>
              <button
                type="button"
                className="primary-btn"
                onClick={() => void playTrack(detail.tracks[0], detail.tracks)}
              >
                <Play size={15} fill="currentColor" /> Play Album
              </button>
              <button
                type="button"
                className="secondary-btn"
                onClick={() => void playShuffled(detail.tracks)}
              >
                <Shuffle size={15} /> Shuffle Album
              </button>
            </div>
          )}
        </div>
      </div>

      <TrackList tracks={detail.tracks} />
    </div>
  );
}
