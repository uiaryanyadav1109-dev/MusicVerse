import { MediaCard } from '@/components/Cards/MediaCard';
import { useLibraryStore } from '@/store/libraryStore';
import { usePlayerStore } from '@/store/playerStore';
import { useUiStore } from '@/store/uiStore';
import './Views.css';

export function AlbumsView() {
  const albums = useLibraryStore((s) => s.albums);
  const tracks = useLibraryStore((s) => s.tracks);
  const openAlbum = useUiStore((s) => s.openAlbum);
  const playTrack = usePlayerStore((s) => s.playTrack);

  return (
    <div className="view-container view-animate">
      <div className="view-header">
        <div>
          <h1 className="view-title">Albums</h1>
          <p className="view-subtitle">{albums.length} albums in your offline library</p>
        </div>
      </div>

      <div className="grid-scroll">
        {albums.length === 0 ? (
          <div style={{ color: 'var(--text-muted)', padding: '24px 0' }}>
            No albums yet. Import a music folder in Settings or Home.
          </div>
        ) : (
          <div className="album-grid">
            {albums.map((album) => (
              <MediaCard
                key={album.id}
                title={album.title}
                subtitle={`${album.artistName} • ${album.trackCount} ${
                  album.trackCount === 1 ? 'track' : 'tracks'
                }`}
                artworkHash={album.artworkHash}
                onClick={() => openAlbum(album.id)}
                onPlay={() => {
                  const albumTracks = tracks.filter(
                    (t) => `${t.albumTitle}::${t.albumArtist ?? t.artistName}` === album.id
                  );
                  if (albumTracks.length > 0) void playTrack(albumTracks[0], albumTracks);
                }}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
