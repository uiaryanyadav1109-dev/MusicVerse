import { useMemo } from 'react';
import { Mic2, Search, X } from 'lucide-react';
import { MediaCard } from '@/components/Cards/MediaCard';
import { TrackList } from '@/components/TrackList/TrackList';
import { useLibraryStore } from '@/store/libraryStore';
import { usePlayerStore } from '@/store/playerStore';
import { useUiStore } from '@/store/uiStore';
import './Views.css';

export function SearchView() {
  const searchQuery = useLibraryStore((s) => s.searchQuery);
  const searchResults = useLibraryStore((s) => s.searchResults) ?? [];
  const albums = useLibraryStore((s) => s.albums);
  const artists = useLibraryStore((s) => s.artists);
  const playlists = useLibraryStore((s) => s.playlists);
  const setSearchQuery = useLibraryStore((s) => s.setSearchQuery);

  const openAlbum = useUiStore((s) => s.openAlbum);
  const openArtist = useUiStore((s) => s.openArtist);
  const openPlaylist = useUiStore((s) => s.openPlaylist);
  const playTrack = usePlayerStore((s) => s.playTrack);
  const tracks = useLibraryStore((s) => s.tracks);

  const q = searchQuery.trim().toLowerCase();

  const matchedAlbums = useMemo(
    () =>
      albums
        .filter(
          (a) => a.title.toLowerCase().includes(q) || a.artistName.toLowerCase().includes(q)
        )
        .slice(0, 6),
    [albums, q]
  );

  const matchedArtists = useMemo(
    () => artists.filter((a) => a.name.toLowerCase().includes(q)).slice(0, 6),
    [artists, q]
  );

  const matchedPlaylists = useMemo(
    () => playlists.filter((p) => p.name.toLowerCase().includes(q)).slice(0, 6),
    [playlists, q]
  );

  const nothingFound =
    searchResults.length === 0 &&
    matchedAlbums.length === 0 &&
    matchedArtists.length === 0 &&
    matchedPlaylists.length === 0;

  return (
    <div className="view-container view-animate">
      <div className="view-header">
        <div>
          <h1 className="view-title">Search Results</h1>
          <p className="view-subtitle">
            {searchResults.length} songs, {matchedAlbums.length} albums, {matchedArtists.length}{' '}
            artists, {matchedPlaylists.length} playlists for &ldquo;{searchQuery}&rdquo;
          </p>
        </div>
        <button type="button" className="secondary-btn" onClick={() => void setSearchQuery('')}>
          <X size={14} /> Clear Search
        </button>
      </div>

      {nothingFound ? (
        <div className="home-empty-state">
          <div className="home-empty-icon">
            <Search size={30} />
          </div>
          <h2 className="home-empty-title" style={{ fontSize: 20 }}>
            No results for &ldquo;{searchQuery}&rdquo;
          </h2>
          <p className="home-empty-desc">
            Try searching for a different song title, artist name, album, genre, or playlist.
          </p>
          <button type="button" className="primary-btn" onClick={() => void setSearchQuery('')}>
            Clear Search
          </button>
        </div>
      ) : (
        <div className="home-scroll">
          {matchedAlbums.length > 0 && (
            <section className="home-section">
              <h2 className="home-section-title">Albums</h2>
              <div className="home-card-row">
                {matchedAlbums.map((album) => (
                  <MediaCard
                    key={album.id}
                    title={album.title}
                    subtitle={album.artistName}
                    artworkHash={album.artworkHash}
                    onClick={() => {
                      void setSearchQuery('');
                      openAlbum(album.id);
                    }}
                    onPlay={() => {
                      const albumTracks = tracks.filter(
                        (t) => `${t.albumTitle}::${t.albumArtist ?? t.artistName}` === album.id
                      );
                      if (albumTracks.length > 0) void playTrack(albumTracks[0], albumTracks);
                    }}
                  />
                ))}
              </div>
            </section>
          )}

          {matchedArtists.length > 0 && (
            <section className="home-section">
              <h2 className="home-section-title">Artists</h2>
              <div className="artist-list">
                {matchedArtists.map((artist) => (
                  <button
                    key={artist.id}
                    type="button"
                    className="artist-card"
                    onClick={() => {
                      void setSearchQuery('');
                      openArtist(artist.id);
                    }}
                  >
                    <div className="artist-avatar">
                      <Mic2 size={18} />
                    </div>
                    <div style={{ minWidth: 0 }}>
                      <div className="album-card-title">{artist.name}</div>
                      <div className="album-card-sub">
                        {artist.albumCount} albums • {artist.trackCount} songs
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            </section>
          )}

          {matchedPlaylists.length > 0 && (
            <section className="home-section">
              <h2 className="home-section-title">Playlists</h2>
              <div className="home-card-row">
                {matchedPlaylists.map((pl) => (
                  <MediaCard
                    key={pl.id}
                    title={pl.name}
                    subtitle={`${pl.trackCount} songs`}
                    artworkHash={pl.artworkHash}
                    onClick={() => {
                      void setSearchQuery('');
                      openPlaylist(pl.id);
                    }}
                  />
                ))}
              </div>
            </section>
          )}

          {searchResults.length > 0 && (
            <section className="home-section" style={{ minHeight: 320 }}>
              <h2 className="home-section-title">Songs</h2>
              <TrackList tracks={searchResults} />
            </section>
          )}
        </div>
      )}
    </div>
  );
}
