import { useEffect, useMemo } from 'react';
import { FolderPlus, Play } from 'lucide-react';
import { PlayerBar } from '@/components/PlayerBar/PlayerBar';
import { QueueDrawer } from '@/components/QueueDrawer/QueueDrawer';
import { Sidebar } from '@/components/Sidebar/Sidebar';
import { TitleBar } from '@/components/TitleBar/TitleBar';
import { TrackList } from '@/components/TrackList/TrackList';
import { AlbumDetailView } from '@/components/Views/AlbumDetailView';
import { AlbumsView } from '@/components/Views/AlbumsView';
import { ArtistDetailView } from '@/components/Views/ArtistDetailView';
import { ArtistsView } from '@/components/Views/ArtistsView';
import { PlaylistDetailView } from '@/components/Views/PlaylistDetailView';
import { SettingsView } from '@/components/Views/SettingsView';
import { useLibraryStore } from '@/store/libraryStore';
import { usePlayerStore } from '@/store/playerStore';
import { useUiStore } from '@/store/uiStore';
import '@/components/Views/Views.css';

export function App() {
  const activeView = useUiStore((s) => s.activeView);
  const selectedAlbumId = useUiStore((s) => s.selectedAlbumId);
  const selectedArtistId = useUiStore((s) => s.selectedArtistId);
  const selectedPlaylistId = useUiStore((s) => s.selectedPlaylistId);
  const isQueueOpen = useUiStore((s) => s.isQueueOpen);

  const tracks = useLibraryStore((s) => s.tracks);
  const searchQuery = useLibraryStore((s) => s.searchQuery);
  const searchResults = useLibraryStore((s) => s.searchResults);
  const folders = useLibraryStore((s) => s.folders);
  const loadLibrary = useLibraryStore((s) => s.loadLibrary);
  const setScanProgress = useLibraryStore((s) => s.setScanProgress);
  const addFolderViaDialog = useLibraryStore((s) => s.addFolderViaDialog);

  const hydratePlayer = usePlayerStore((s) => s.hydrate);
  const playTrack = usePlayerStore((s) => s.playTrack);
  const togglePlay = usePlayerStore((s) => s.togglePlay);
  const seek = usePlayerStore((s) => s.seek);
  const positionSec = usePlayerStore((s) => s.positionSec);

  useEffect(() => {
    let mounted = true;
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

    return () => {
      mounted = false;
      unsubProgress();
      unsubUpdated();
    };
  }, [hydratePlayer, loadLibrary, setScanProgress]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')) {
        return;
      }
      if (e.code === 'Space') {
        e.preventDefault();
        void togglePlay();
      } else if (e.code === 'ArrowRight') {
        seek(positionSec + 5);
      } else if (e.code === 'ArrowLeft') {
        seek(Math.max(0, positionSec - 5));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [positionSec, seek, togglePlay]);

  const favoriteTracks = useMemo(() => tracks.filter((t) => t.isFavorite), [tracks]);
  const recentTracks = useMemo(
    () =>
      tracks
        .filter((t) => t.lastPlayedAt !== null)
        .sort((a, b) => (b.lastPlayedAt ?? 0) - (a.lastPlayedAt ?? 0)),
    [tracks]
  );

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

    if (activeView === 'albums') return <AlbumsView />;
    if (activeView === 'album-detail' && selectedAlbumId !== null) {
      return <AlbumDetailView albumId={selectedAlbumId} />;
    }
    if (activeView === 'artists') return <ArtistsView />;
    if (activeView === 'artist-detail' && selectedArtistId !== null) {
      return <ArtistDetailView artistId={selectedArtistId} />;
    }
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
            emptyMessage="No favorites yet. Click the heart icon on any track."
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

    // Default: All Tracks
    return (
      <div className="view-container">
        <div className="view-header">
          <div>
            <h1 className="view-title">All Tracks</h1>
            <p className="view-subtitle">{tracks.length} tracks in your offline library</p>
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
        {isQueueOpen && <QueueDrawer />}
      </div>
      <PlayerBar />
    </div>
  );
}
