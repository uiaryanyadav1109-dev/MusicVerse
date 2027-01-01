import { useCallback, useEffect, useState } from 'react';
import { Check, Download, Pencil, Play, Shuffle, Trash2 } from 'lucide-react';
import type { PlaylistDetail } from '@shared/types/music';
import { TrackList } from '@/components/TrackList/TrackList';
import { useLibraryStore } from '@/store/libraryStore';
import { usePlayerStore } from '@/store/playerStore';
import { useUiStore } from '@/store/uiStore';
import { formatTotalDuration } from '@/utils/format';
import './Views.css';

export function PlaylistDetailView({ playlistId }: { playlistId: number }) {
  const [playlist, setPlaylist] = useState<PlaylistDetail | null>(null);
  const [isRenaming, setIsRenaming] = useState(false);
  const [renameValue, setRenameValue] = useState('');

  const refreshPlaylists = useLibraryStore((s) => s.refreshPlaylists);
  const setView = useUiStore((s) => s.setView);
  const playTrack = usePlayerStore((s) => s.playTrack);
  const playShuffled = usePlayerStore((s) => s.playShuffled);

  const loadPlaylist = useCallback(async () => {
    const data = await window.vibeplay.playlists.get(playlistId);
    setPlaylist(data);
    if (data) setRenameValue(data.name);
  }, [playlistId]);

  useEffect(() => {
    setIsRenaming(false);
    void loadPlaylist();
  }, [loadPlaylist]);

  const handleRename = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = renameValue.trim();
    if (!trimmed) return;
    await window.vibeplay.playlists.rename(playlistId, trimmed);
    setIsRenaming(false);
    await Promise.all([loadPlaylist(), refreshPlaylists()]);
  };

  const handleDelete = async () => {
    if (!window.confirm(`Delete playlist "${playlist?.name ?? ''}"?`)) return;
    await window.vibeplay.playlists.delete(playlistId);
    await refreshPlaylists();
    setView('tracks');
  };

  const handleRemoveTrack = async (trackId: number) => {
    await window.vibeplay.playlists.removeTrack(playlistId, trackId);
    await Promise.all([loadPlaylist(), refreshPlaylists()]);
  };

  const handleMoveTrack = async (index: number, direction: 'up' | 'down') => {
    if (!playlist) return;
    const targetIdx = direction === 'up' ? index - 1 : index + 1;
    if (targetIdx < 0 || targetIdx >= playlist.tracks.length) return;

    const reordered = [...playlist.tracks];
    const [moved] = reordered.splice(index, 1);
    reordered.splice(targetIdx, 0, moved);

    setPlaylist({ ...playlist, tracks: reordered });
    await window.vibeplay.playlists.reorder(
      playlistId,
      reordered.map((t) => t.id)
    );
  };

  if (!playlist) {
    return <div className="view-container" />;
  }

  return (
    <div className="view-container">
      <div className="view-header">
        <div>
          {isRenaming ? (
            <form onSubmit={(e) => void handleRename(e)} style={{ display: 'flex', gap: 8 }}>
              <input
                type="text"
                autoFocus
                value={renameValue}
                onChange={(e) => setRenameValue(e.target.value)}
                className="sidebar-new-input"
                style={{ width: 260, fontSize: 16 }}
              />
              <button type="submit" className="primary-btn">
                <Check size={14} /> Save
              </button>
            </form>
          ) : (
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <h1 className="view-title">{playlist.name}</h1>
              <button
                type="button"
                className="shortcut-btn"
                title="Rename Playlist"
                onClick={() => setIsRenaming(true)}
              >
                <Pencil size={14} />
              </button>
            </div>
          )}
          <p className="view-subtitle">
            {playlist.tracks.length} songs • {formatTotalDuration(playlist.totalDurationSec)}
          </p>
        </div>

        <div className="view-actions">
          {playlist.tracks.length > 0 && (
            <>
              <button
                type="button"
                className="primary-btn"
                onClick={() => void playTrack(playlist.tracks[0], playlist.tracks)}
              >
                <Play size={15} fill="currentColor" /> Play
              </button>
              <button
                type="button"
                className="secondary-btn"
                onClick={() => void playShuffled(playlist.tracks)}
              >
                <Shuffle size={15} /> Shuffle
              </button>
              <button
                type="button"
                className="secondary-btn"
                onClick={() => void window.vibeplay.playlists.exportM3u(playlistId)}
              >
                <Download size={14} /> Export M3U
              </button>
            </>
          )}
          <button type="button" className="danger-btn" onClick={() => void handleDelete()}>
            <Trash2 size={14} /> Delete
          </button>
        </div>
      </div>

      <TrackList
        tracks={playlist.tracks}
        enableSorting={false}
        emptyMessage="This playlist is empty. Right-click any song or use the + icon to add tracks."
        onRemoveFromPlaylist={(trackId) => void handleRemoveTrack(trackId)}
        onMovePlaylistTrack={(idx, dir) => void handleMoveTrack(idx, dir)}
      />
    </div>
  );
}
