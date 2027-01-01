import { Artwork } from '@/components/Artwork/Artwork';
import { useLibraryStore } from '@/store/libraryStore';
import { useUiStore } from '@/store/uiStore';
import './Views.css';

export function AlbumsView() {
  const albums = useLibraryStore((s) => s.albums);
  const openAlbum = useUiStore((s) => s.openAlbum);

  return (
    <div className="view-container">
      <div className="view-header">
        <div>
          <h1 className="view-title">Albums</h1>
          <p className="view-subtitle">{albums.length} albums in your offline library</p>
        </div>
      </div>

      <div className="grid-scroll">
        {albums.length === 0 ? (
          <div style={{ color: 'var(--text-muted)', padding: '24px 0' }}>
            No albums yet. Add a music folder in Folders & Settings.
          </div>
        ) : (
          <div className="album-grid">
            {albums.map((album) => (
              <button
                key={album.id}
                type="button"
                className="album-card"
                onClick={() => openAlbum(album.id)}
              >
                <Artwork hash={album.artworkHash} size={150} radius={8} />
                <div>
                  <div className="album-card-title">{album.title}</div>
                  <div className="album-card-sub">
                    {album.artistName} • {album.trackCount} {album.trackCount === 1 ? 'track' : 'tracks'}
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
