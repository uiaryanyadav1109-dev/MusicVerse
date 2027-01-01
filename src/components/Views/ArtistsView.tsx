import { Mic2 } from 'lucide-react';
import { useLibraryStore } from '@/store/libraryStore';
import { useUiStore } from '@/store/uiStore';
import './Views.css';

export function ArtistsView() {
  const artists = useLibraryStore((s) => s.artists);
  const openArtist = useUiStore((s) => s.openArtist);

  return (
    <div className="view-container">
      <div className="view-header">
        <div>
          <h1 className="view-title">Artists</h1>
          <p className="view-subtitle">{artists.length} artists in your library</p>
        </div>
      </div>

      <div className="grid-scroll">
        {artists.length === 0 ? (
          <div style={{ color: 'var(--text-muted)', padding: '24px 0' }}>
            No artists yet. Add a music folder in Folders & Settings.
          </div>
        ) : (
          <div className="artist-list">
            {artists.map((artist) => (
              <button
                key={artist.id}
                type="button"
                className="artist-card"
                onClick={() => openArtist(artist.id)}
              >
                <div className="artist-avatar">
                  <Mic2 size={18} />
                </div>
                <div style={{ minWidth: 0 }}>
                  <div className="album-card-title">{artist.name}</div>
                  <div className="album-card-sub">
                    {artist.albumCount} albums • {artist.trackCount} tracks
                  </div>
                </div>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
