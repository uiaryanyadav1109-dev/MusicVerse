import { useEffect, useMemo, useRef } from 'react';
import { FolderPlus, Play } from 'lucide-react';
import { MiniPlayer } from '@/components/MiniPlayer/MiniPlayer';
import { LyricsPanel } from '@/components/PlayerBar/LyricsPanel';
import { PlayerBar } from '@/components/PlayerBar/PlayerBar';
import { QueueDrawer } from '@/components/QueueDrawer/QueueDrawer';
import { Sidebar } from '@/components/Sidebar/Sidebar';
import { TitleBar } from '@/components/TitleBar/TitleBar';
import { TrackList } from '@/components/TrackList/TrackList';
import { AlbumDetailView } from '@/components/Views/AlbumDetailView';
import { AlbumsView } from '@/components/Views/AlbumsView';
import { ArtistDetailView } from '@/components/Views/ArtistDetailView';
import { ArtistsView } from '@/components/Views/ArtistsView';
import { GenreDetailView } from '@/components/Views/GenreDetailView';
import { GenresView } from '@/components/Views/GenresView';
import { HomeView } from '@/components/Views/HomeView';
import { PlaylistDetailView } from '@/components/Views/PlaylistDetailView';
import { SettingsView } from '@/components/Views/SettingsView';
import { StatsView } from '@/components/Views/StatsView';
import { useLibraryStore } from '@/store/libraryStore';
import { usePlayerStore } from '@/store/playerStore';
import { type ThemeMode, useUiStore } from '@/store/uiStore';
import '@/components/Views/Views.css';

export function App() {
  const activeView = useUiStore((s) => s.activeView);
  const selectedAlbumId = useUiStore((s) => s.selectedAlbumId);
  const selectedArtistId = useUiStore((s) => s.selectedArtistId);
  const selectedPlaylistId = useUiStore((s) => s.selectedPlaylistId);
  const selectedGenre = useUiStore((s) => s.selectedGenre);
  const rightPanel = useUiStore((s) => s.rightPanel);
  const isMiniPlayer = useUiStore((s) => s.isMiniPlayer);
  const notificationsEnabled = useUiStore((s) => s.notificationsEnabled);

  const setTheme = useUiStore((s) => s.setTheme);
  const setAccentColor = useUiStore((s) => s.setAccentColor);
  const setNotificationsEnabled = useUiStore((s) => s.setNotificationsEnabled);
  const setMinimizeToTray = useUiStore((s) => s.setMinimizeToTray);
  const setGlobalShortcutsEnabled = useUiStore((s) => s.setGlobalShortcutsEnabled);
  const toggleMiniPlayer = useUiStore((s) => s.toggleMiniPlayer);

  const tracks = useLibraryStore((s) => s.tracks);
  const searchQuery = useLibraryStore((s) => s.searchQuery);
  const searchResults = useLibraryStore((s) => s.searchResults);
  const folders = useLibraryStore((s) => s.folders);
  const loadLibrary = useLibraryStore((s) => s.loadLibrary);
  const setScanProgress = useLibraryStore((s) => s.setScanProgress);
  const addFolderViaDialog = useLibraryStore((s) => s.addFolderViaDialog);

  const hydratePlayer = usePlayerStore((s) => s.hydrate);
  const currentTrack = usePlayerStore((s) => s.currentTrack);
  const isPlaying = usePlayerStore((s) => s.isPlaying);
  const playTrack = usePlayerStore((s) => s.playTrack);
  const togglePlay = usePlayerStore((s) => s.togglePlay);
  const next = usePlayerStore((s) => s.next);
  const previous = usePlayerStore((s) => s.previous);
  const seek = usePlayerStore((s) => s.seek);
  const positionSec = usePlayerStore((s) => s.positionSec);
  const volume = usePlayerStore((s) => s.volume);
  const setVolume = usePlayerStore((s) => s.setVolume);
  const persistNow = usePlayerStore((s) => s.persistNow);

  const lastNotifiedTrackId = useRef<number | null>(null);

  useEffect(() => {
    let mounted = true;
    void window.vibeplay.settings.getAll().then((settings) => {
      if (!mounted) return;
      if (settings.theme === 'dark' || settings.theme === 'amoled' || settings.theme === 'light') {
        setTheme(settings.theme as ThemeMode);
      }
      if (typeof settings.accentColor === 'string') {
        setAccentColor(settings.accentColor, false);
      }
      if (typeof settings.notificationsEnabled === 'boolean') {
        setNotificationsEnabled(settings.notificationsEnabled, false);
      }
      if (typeof settings.minimizeToTray === 'boolean') {
        setMinimizeToTray(settings.minimizeToTray, false);
      }
      if (typeof settings.globalShortcutsEnabled === 'boolean') {
        setGlobalShortcutsEnabled(settings.globalShortcutsEnabled, false);
      }
    });

    void loadLibrary().then((loadedTracks) => {
      if (mounted) {
        void hydratePlayer(loadedTracks);
      }
    });

    const unsubProgress = window.vibeplay.library.onScanProgress((progress) => {
      setScanProgress(progress);
    });
    const unsubUpdated = window.vibeplay.library.onLibraryUpdated(() => {
      void loadLibrary();
    });
    const unsubGlobal = window.vibeplay.app.onGlobalCommand((cmd) => {
      if (cmd === 'toggle-play') void togglePlay();
      else if (cmd === 'next') void next();
      else if (cmd === 'previous') void previous();
    });

    const onBeforeUnload = () => {
      persistNow();
    };
    window.addEventListener('beforeunload', onBeforeUnload);

    return () => {
      mounted = false;
      unsubProgress();
      unsubUpdated();
      unsubGlobal();
      window.removeEventListener('beforeunload', onBeforeUnload);
    };
  }, [
    hydratePlayer,
    loadLibrary,
    next,
    persistNow,
    previous,
    setAccentColor,
    setGlobalShortcutsEnabled,
    setMinimizeToTray,
    setNotificationsEnabled,
    setScanProgress,
    setTheme,
    togglePlay
  ]);

  useEffect(() => {
    if (
      notificationsEnabled &&
      isPlaying &&
      currentTrack &&
      lastNotifiedTrackId.current !== currentTrack.id
    ) {
      lastNotifiedTrackId.current = currentTrack.id;
      void window.vibeplay.app.notifyTrack(currentTrack.title, currentTrack.artistName);
    }
  }, [currentTrack, isPlaying, notificationsEnabled]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')
      ) {
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'm') {
        e.preventDefault();
        void toggleMiniPlayer();
        return;
      }
      if (e.code === 'Space') {
        e.preventDefault();
        void togglePlay();
      } else if (e.code === 'ArrowRight') {
        seek(positionSec + 5);
      } else if (e.code === 'ArrowLeft') {
        seek(Math.max(0, positionSec - 5));
      } else if (e.code === 'ArrowUp') {
        e.preventDefault();
        setVolume(volume + 0.05);
      } else if (e.code === 'ArrowDown') {
        e.preventDefault();
        setVolume(volume - 0.05);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [positionSec, seek, setVolume, toggleMiniPlayer, togglePlay, volume]);

  const favoriteTracks = useMemo(() => tracks.filter((t) => t.isFavorite), [tracks]);
  const recentTracks = useMemo(
    () =>
      tracks
        .filter((t) => t.lastPlayedAt !== null)
        .sort((a, b) => (b.lastPlayedAt ?? 0) - (a.lastPlayedAt ?? 0)),
    [tracks]
  );

  if (isMiniPlayer) {
    return <MiniPlayer />;
  }

  const renderMainContent = () => {
    if (searchResults !== null) {
      return (
        <div className="view-container">
          <div className="view-header">
            <div>
              <h1 className="view-title">Search Results</h1>
              <p className="view-subtitle">
                {searchResults.length} matches for &ldquo;{searchQuery}&rdquo;
              </p>
            </div>
          </div>
          <TrackList tracks={searchResults} emptyMessage="No matching tracks found." />
        </div>
      );
    }

    if (activeView === 'home') return <HomeView />;
    if (activeView === 'albums') return <AlbumsView />;
    if (activeView === 'album-detail' && selectedAlbumId !== null) {
      return <AlbumDetailView albumId={selectedAlbumId} />;
    }
    if (activeView === 'artists') return <ArtistsView />;
    if (activeView === 'artist-detail' && selectedArtistId !== null) {
      return <ArtistDetailView artistId={selectedArtistId} />;
    }
    if (activeView === 'genres') return <GenresView />;
    if (activeView === 'genre-detail' && selectedGenre !== null) {
      return <GenreDetailView genreName={selectedGenre} />;
    }
    if (activeView === 'stats') return <StatsView />;
    if (activeView === 'playlist' && selectedPlaylistId !== null) {
      return <PlaylistDetailView playlistId={selectedPlaylistId} />;
    }
    if (activeView === 'settings') return <SettingsView />;

    if (activeView === 'favorites') {
      return (
        <div className="view-container">
          <div className="view-header">
            <div>
              <h1 className="view-title">Favorites</h1>
              <p className="view-subtitle">{favoriteTracks.length} liked tracks</p>
            </div>
            {favoriteTracks.length > 0 && (
              <button
                type="button"
                className="primary-btn"
                onClick={() => void playTrack(favoriteTracks[0], favoriteTracks)}
              >
                <Play size={15} fill="currentColor" /> Play All
              </button>
            )}
          </div>
          <TrackList
            tracks={favoriteTracks}
            emptyMessage="No favorites yet. Click the heart icon on any song."
          />
        </div>
      );
    }

    if (activeView === 'recent') {
      return (
        <div className="view-container">
          <div className="view-header">
            <div>
              <h1 className="view-title">Recently Played</h1>
              <p className="view-subtitle">{recentTracks.length} tracks</p>
            </div>
          </div>
          <TrackList tracks={recentTracks} emptyMessage="Play some music to see your history here." />
        </div>
      );
    }

    return (
      <div className="view-container">
        <div className="view-header">
          <div>
            <h1 className="view-title">Songs</h1>
            <p className="view-subtitle">{tracks.length} songs in your offline library</p>
          </div>
          <div className="view-actions">
            {folders.length === 0 && (
              <button type="button" className="primary-btn" onClick={() => void addFolderViaDialog()}>
                <FolderPlus size={15} /> Add Music Folder
              </button>
            )}
            {tracks.length > 0 && (
              <button
                type="button"
                className="primary-btn"
                onClick={() => void playTrack(tracks[0], tracks)}
              >
                <Play size={15} fill="currentColor" /> Play All
              </button>
            )}
          </div>
        </div>
        <TrackList
          tracks={tracks}
          emptyMessage="Your library is empty. Add a music folder to start listening offline."
        />
      </div>
    );
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100vh', overflow: 'hidden' }}>
      <TitleBar />
      <div style={{ display: 'flex', flex: 1, minHeight: 0 }}>
        <Sidebar />
        <main style={{ flex: 1, display: 'flex', minWidth: 0, minHeight: 0 }}>
          {renderMainContent()}
        </main>
        {rightPanel === 'queue' && <QueueDrawer />}
        {rightPanel === 'lyrics' && <LyricsPanel />}
      </div>
      <PlayerBar />
    </div>
  );
}
