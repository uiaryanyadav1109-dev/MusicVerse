import { useEffect, useState } from 'react';
import { ArrowLeft, Play, Shuffle } from 'lucide-react';
import type { Album, Artist, Track } from '@shared/types/music';
import { Artwork } from '@/components/Artwork/Artwork';
import { TrackList } from '@/components/TrackList/TrackList';
import { libraryService } from '@/services/libraryService';
import { usePlayerStore } from '@/store/playerStore';
import { useUiStore } from '@/store/uiStore';
import './Views.css';

export function ArtistDetailView({ artistId }: { artistId: string }) {
  const [detail, setDetail] = useState<{ artist: Artist; albums: Album[]; tracks: Track[] } | null>(null);
  const setView = useUiStore((s) => s.setView);
  const openAlbum = useUiStore((s) => s.openAlbum);
  const playTrack = usePlayerStore((s) => s.playTrack);
  const playShuffled = usePlayerStore((s) => s.playShuffled);

  useEffect(() => {
    void libraryService.getArtistDetail(artistId).then(setDetail);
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
            {detail.albums.length} albums • {detail.tracks.length} songs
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
            <button
              type="button"
              className="secondary-btn"
              onClick={() => void playShuffled(detail.tracks)}
            >
              <Shuffle size={15} /> Shuffle
            </button>
          </div>
        )}
      </div>

      {detail.albums.length > 0 && (
        <div style={{ padding: '0 24px 14px', borderBottom: '1px solid var(--border-subtle)' }}>
          <h2 className="home-section-title" style={{ marginBottom: 10 }}>
            Albums
          </h2>
          <div className="home-card-row">
            {detail.albums.map((album) => (
              <button
                key={album.id}
                type="button"
                className="album-card"
                onClick={() => openAlbum(album.id)}
              >
                <Artwork hash={album.artworkHash} size={132} radius={8} />
                <div>
                  <div className="album-card-title">{album.title}</div>
                  <div className="album-card-sub">
                    {album.year ? `${album.year} • ` : ''}
                    {album.trackCount} tracks
                  </div>
                </div>
              </button>
            ))}
          </div>
        </div>
      )}

      <TrackList tracks={detail.tracks} />
    </div>
  );
}
