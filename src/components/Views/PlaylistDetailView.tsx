import { useCallback, useEffect, useState } from 'react';
import { Play, Trash2 } from 'lucide-react';
import type { PlaylistDetail } from '@shared/types/music';
import { TrackList } from '@/components/TrackList/TrackList';
import { useLibraryStore } from '@/store/libraryStore';
import { usePlayerStore } from '@/store/playerStore';
import { useUiStore } from '@/store/uiStore';
import { formatTotalDuration } from '@/utils/format';
import './Views.css';

export function PlaylistDetailView({ playlistId }: { playlistId: number }) {
  const [playlist, setPlaylist] = useState<PlaylistDetail | null>(null);
  const refreshPlaylists = useLibraryStore((s) => s.refreshPlaylists);
  const setView = useUiStore((s) => s.setView);
  const playTrack = usePlayerStore((s) => s.playTrack);

  const loadPlaylist = useCallback(async () => {
    const data = await window.vibeplay.playlists.get(playlistId);
    setPlaylist(data);
  }, [playlistId]);

  useEffect(() => {
    void loadPlaylist();
  }, [loadPlaylist]);

  const handleDelete = async () => {
    await window.vibeplay.playlists.delete(playlistId);
    await refreshPlaylists();
    setView('tracks');
  };

  const handleRemoveTrack = async (trackId: number) => {
    await window.vibeplay.playlists.removeTrack(playlistId, trackId);
    await Promise.all([loadPlaylist(), refreshPlaylists()]);
  };

  if (!playlist) {
    return <div className="view-container" />;
  }

  return (
    <div className="view-container">
      <div className="view-header">
        <div>
          <h1 className="view-title">{playlist.name}</h1>
          <p className="view-subtitle">
            {playlist.tracks.length} tracks • {formatTotalDuration(playlist.totalDurationSec)}
          </p>
        </div>
        <div className="view-actions">
          {playlist.tracks.length > 0 && (
            <button
              type="button"
              className="primary-btn"
              onClick={() => void playTrack(playlist.tracks[0], playlist.tracks)}
            >
              <Play size={15} fill="currentColor" /> Play Playlist
            </button>
          )}
          <button type="button" className="danger-btn" onClick={() => void handleDelete()}>
            <Trash2 size={14} /> Delete Playlist
          </button>
        </div>
      </div>

      <TrackList
        tracks={playlist.tracks}
        emptyMessage="This playlist is empty. Add tracks using the + icon on any track."
        onRemoveFromPlaylist={(trackId) => void handleRemoveTrack(trackId)}
      />
    </div>
  );
}
