import { useEffect, useState } from 'react';
import { ArrowLeft, Play } from 'lucide-react';
import type { Album, Artist, Track } from '@shared/types/music';
import { TrackList } from '@/components/TrackList/TrackList';
import { usePlayerStore } from '@/store/playerStore';
import { useUiStore } from '@/store/uiStore';
import './Views.css';

export function ArtistDetailView({ artistId }: { artistId: number }) {
  const [detail, setDetail] = useState<{ artist: Artist; albums: Album[]; tracks: Track[] } | null>(null);
  const setView = useUiStore((s) => s.setView);
  const playTrack = usePlayerStore((s) => s.playTrack);

  useEffect(() => {
    void window.vibeplay.library.getArtistDetail(artistId).then(setDetail);
  }, [artistId]);

  if (!detail) {
    return (
      <div className="view-container">
        <div className="view-header">
          <button type="button" className="back-btn" onClick={() => setView('artists')}>
            <ArrowLeft size={15} /> Back to Artists
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="view-container">
      <div className="view-header">
        <div>
          <button type="button" className="back-btn" onClick={() => setView('artists')}>
            <ArrowLeft size={14} /> Artists
          </button>
          <h1 className="view-title">{detail.artist.name}</h1>
          <p className="view-subtitle">
            {detail.albums.length} albums • {detail.tracks.length} tracks
          </p>
        </div>
        {detail.tracks.length > 0 && (
          <div className="view-actions">
            <button
              type="button"
              className="primary-btn"
              onClick={() => void playTrack(detail.tracks[0], detail.tracks)}
            >
              <Play size={15} fill="currentColor" /> Play All
            </button>
          </div>
        )}
      </div>

      <TrackList tracks={detail.tracks} />
    </div>
  );
}
