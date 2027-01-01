import { useMemo, useRef } from 'react';
import { FolderPlus, Heart, Mic2, Music, Play, Settings, Shuffle } from 'lucide-react';
import { Artwork } from '@/components/Artwork/Artwork';
import { useLibraryStore } from '@/store/libraryStore';
import { usePlayerStore } from '@/store/playerStore';
import { useUiStore } from '@/store/uiStore';
import { formatDuration } from '@/utils/format';
import './Views.css';

function getGreeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 18) return 'Good afternoon';
  return 'Good evening';
}

export function HomeView() {
  const tracks = useLibraryStore((s) => s.tracks);
  const albums = useLibraryStore((s) => s.albums);
  const artists = useLibraryStore((s) => s.artists);
  const addFolderViaDialog = useLibraryStore((s) => s.addFolderViaDialog);
  const importFilesFallback = useLibraryStore((s) => s.importFilesFallback);
  const folderFallbackRef = useRef<HTMLInputElement>(null);

  const handleImport = async () => {
    if (window.showDirectoryPicker) {
      try {
        await addFolderViaDialog();
      } catch {
        // User cancelled
      }
    } else {
      folderFallbackRef.current?.click();
    }
  };

  const playTrack = usePlayerStore((s) => s.playTrack);
  const setView = useUiStore((s) => s.setView);
  const openAlbum = useUiStore((s) => s.openAlbum);
  const openArtist = useUiStore((s) => s.openArtist);

  const recentlyPlayed = useMemo(
    () =>
      tracks
        .filter((t) => t.lastPlayedAt !== null)
        .sort((a, b) => (b.lastPlayedAt ?? 0) - (a.lastPlayedAt ?? 0))
        .slice(0, 8),
    [tracks]
  );

  const recentlyAdded = useMemo(
    () => [...tracks].sort((a, b) => b.dateAdded - a.dateAdded).slice(0, 8),
    [tracks]
  );

  const favoriteSongs = useMemo(
    () => tracks.filter((t) => t.isFavorite).slice(0, 6),
    [tracks]
  );

  const featuredAlbums = useMemo(() => albums.slice(0, 6), [albums]);
  const featuredArtists = useMemo(() => artists.slice(0, 6), [artists]);

  const handleShufflePlayAll = () => {
    if (tracks.length === 0) return;
    const randomTrack = tracks[Math.floor(Math.random() * tracks.length)];
    void playTrack(randomTrack, tracks);
  };

  if (tracks.length === 0) {
    return (
      <div className="view-container">
        <div className="home-empty-state">
          <div className="home-empty-icon">
            <Music size={36} />
          </div>
          <h1 className="home-empty-title">Welcome to VibePlay</h1>
          <p className="home-empty-desc">
            Your private, 100% offline desktop music player. Import a local folder of MP3, FLAC, WAV,
            OGG, or M4A files to build your library.
          </p>
          <div className="home-empty-actions">
            <button type="button" className="primary-btn" onClick={() => void handleImport()}>
              <FolderPlus size={16} /> Import Music Folder
            </button>
            <button type="button" className="secondary-btn" onClick={() => setView('settings')}>
              <Settings size={15} /> Open Settings
            </button>
          </div>
          <input
            ref={folderFallbackRef}
            type="file"
            style={{ display: 'none' }}
            multiple
            // @ts-expect-error webkitdirectory is supported in Chromium/Edge
            webkitdirectory=""
            onChange={(e) => {
              if (e.target.files && e.target.files.length > 0) {
                void importFilesFallback(e.target.files);
                e.target.value = '';
              }
            }}
          />
        </div>
      </div>
    );
  }

  return (
    <div className="view-container">
      <div className="home-scroll">
        <section className="home-hero">
          <div>
            <h1 className="home-hero-title">{getGreeting()}</h1>
            <p className="home-hero-subtitle">
              {tracks.length} songs • {albums.length} albums • {artists.length} artists ready offline
            </p>
          </div>
          <div className="view-actions">
            <button
              type="button"
              className="primary-btn"
              onClick={() => void playTrack(tracks[0], tracks)}
            >
              <Play size={15} fill="currentColor" /> Play Library
            </button>
            <button type="button" className="secondary-btn" onClick={handleShufflePlayAll}>
              <Shuffle size={15} /> Surprise Me
            </button>
          </div>
        </section>

        {recentlyPlayed.length > 0 && (
          <section className="home-section">
            <div className="home-section-header">
              <h2 className="home-section-title">Recently Played</h2>
              <button type="button" className="home-see-all" onClick={() => setView('recent')}>
                See all
              </button>
            </div>
            <div className="home-card-row">
              {recentlyPlayed.map((track) => (
                <button
                  key={track.id}
                  type="button"
                  className="album-card"
                  onClick={() => void playTrack(track, recentlyPlayed)}
                >
                  <Artwork hash={track.artworkHash} size={142} radius={8} />
                  <div>
                    <div className="album-card-title">{track.title}</div>
                    <div className="album-card-sub">{track.artistName}</div>
                  </div>
                </button>
              ))}
            </div>
          </section>
        )}

        <section className="home-section">
          <div className="home-section-header">
            <h2 className="home-section-title">Recently Added</h2>
            <button type="button" className="home-see-all" onClick={() => setView('tracks')}>
              See all songs
            </button>
          </div>
          <div className="home-card-row">
            {recentlyAdded.map((track) => (
              <button
                key={track.id}
                type="button"
                className="album-card"
                onClick={() => void playTrack(track, recentlyAdded)}
              >
                <Artwork hash={track.artworkHash} size={142} radius={8} />
                <div>
                  <div className="album-card-title">{track.title}</div>
                  <div className="album-card-sub">{track.artistName}</div>
                </div>
              </button>
            ))}
          </div>
        </section>

        {favoriteSongs.length > 0 && (
          <section className="home-section">
            <div className="home-section-header">
              <h2 className="home-section-title">Favorite Songs</h2>
              <button type="button" className="home-see-all" onClick={() => setView('favorites')}>
                See all
              </button>
            </div>
            <div className="home-fav-grid">
              {favoriteSongs.map((track) => (
                <button
                  key={track.id}
                  type="button"
                  className="home-fav-row"
                  onClick={() => void playTrack(track, favoriteSongs)}
                >
                  <Artwork hash={track.artworkHash} size={42} radius={6} />
                  <div className="home-fav-meta">
                    <div className="album-card-title">{track.title}</div>
                    <div className="album-card-sub">{track.artistName}</div>
                  </div>
                  <Heart size={14} className="home-fav-heart" fill="currentColor" />
                  <span className="home-fav-dur">{formatDuration(track.durationSec)}</span>
                </button>
              ))}
            </div>
          </section>
        )}

        {featuredAlbums.length > 0 && (
          <section className="home-section">
            <div className="home-section-header">
              <h2 className="home-section-title">Albums</h2>
              <button type="button" className="home-see-all" onClick={() => setView('albums')}>
                See all
              </button>
            </div>
            <div className="home-card-row">
              {featuredAlbums.map((album) => (
                <button
                  key={album.id}
                  type="button"
                  className="album-card"
                  onClick={() => openAlbum(album.id)}
                >
                  <Artwork hash={album.artworkHash} size={142} radius={8} />
                  <div>
                    <div className="album-card-title">{album.title}</div>
                    <div className="album-card-sub">{album.artistName}</div>
                  </div>
                </button>
              ))}
            </div>
          </section>
        )}

        {featuredArtists.length > 0 && (
          <section className="home-section">
            <div className="home-section-header">
              <h2 className="home-section-title">Artists</h2>
              <button type="button" className="home-see-all" onClick={() => setView('artists')}>
                See all
              </button>
            </div>
            <div className="artist-list">
              {featuredArtists.map((artist) => (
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
          </section>
        )}
      </div>
    </div>
  );
}
