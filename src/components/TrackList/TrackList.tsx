import { useEffect, useMemo, useRef, useState } from 'react';
import { useVirtualizer } from '@tanstack/react-virtual';
import {
  ArrowDown,
  ArrowUp,
  ChevronDown,
  ChevronUp,
  Heart,
  Info,
  ListPlus,
  ListStart,
  Pause,
  Pencil,
  Play,
  PlusCircle,
  Trash2
} from 'lucide-react';
import type { Track } from '@shared/types/music';
import { Artwork } from '@/components/Artwork/Artwork';
import { libraryService } from '@/services/libraryService';
import { useLibraryStore } from '@/store/libraryStore';
import { usePlayerStore } from '@/store/playerStore';
import { useToastStore } from '@/store/toastStore';
import { formatDuration } from '@/utils/format';
import { MetadataModal } from './MetadataModal';
import { SongInfoModal } from './SongInfoModal';
import './TrackList.css';

type SortKey = 'title' | 'artist' | 'album' | 'genre' | 'duration';

interface TrackListProps {
  tracks: Track[];
  emptyMessage?: string;
  enableSorting?: boolean;
  onRemoveFromPlaylist?: (trackId: number) => void;
  onMovePlaylistTrack?: (index: number, direction: 'up' | 'down') => void;
}

export function TrackList({
  tracks,
  emptyMessage = 'No tracks found.',
  enableSorting = true,
  onRemoveFromPlaylist,
  onMovePlaylistTrack
}: TrackListProps) {
  const parentRef = useRef<HTMLDivElement>(null);
  const [sortBy, setSortBy] = useState<SortKey | null>(null);
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');
  const [playlistMenuTrackId, setPlaylistMenuTrackId] = useState<number | null>(null);
  const [contextMenu, setContextMenu] = useState<{ track: Track; x: number; y: number } | null>(null);
  const [infoTrack, setInfoTrack] = useState<Track | null>(null);
  const [editTrack, setEditTrack] = useState<Track | null>(null);

  const currentTrack = usePlayerStore((s) => s.currentTrack);
  const isPlaying = usePlayerStore((s) => s.isPlaying);
  const playTrack = usePlayerStore((s) => s.playTrack);
  const togglePlay = usePlayerStore((s) => s.togglePlay);
  const addToQueue = usePlayerStore((s) => s.addToQueue);
  const playNext = usePlayerStore((s) => s.playNext);

  const playlists = useLibraryStore((s) => s.playlists);
  const toggleFavorite = useLibraryStore((s) => s.toggleFavorite);
  const refreshPlaylists = useLibraryStore((s) => s.refreshPlaylists);
  const loadLibrary = useLibraryStore((s) => s.loadLibrary);
  const showToast = useToastStore((s) => s.showToast);

  useEffect(() => {
    const closeMenus = () => {
      setContextMenu(null);
      setPlaylistMenuTrackId(null);
    };
    window.addEventListener('click', closeMenus);
    return () => window.removeEventListener('click', closeMenus);
  }, []);

  const sortedTracks = useMemo(() => {
    if (!enableSorting || !sortBy) return tracks;
    const copy = [...tracks];
    const factor = sortDir === 'asc' ? 1 : -1;
    copy.sort((a, b) => {
      if (sortBy === 'duration') {
        return (a.durationSec - b.durationSec) * factor;
      }
      const getVal = (t: Track) => {
        if (sortBy === 'artist') return t.artistName;
        if (sortBy === 'album') return t.albumTitle;
        if (sortBy === 'genre') return t.genre ?? '';
        return t.title;
      };
      return getVal(a).localeCompare(getVal(b), undefined, { sensitivity: 'base' }) * factor;
    });
    return copy;
  }, [enableSorting, sortBy, sortDir, tracks]);

  const rowVirtualizer = useVirtualizer({
    count: sortedTracks.length,
    getScrollElement: () => parentRef.current,
    estimateSize: () => 56,
    overscan: 10
  });

  if (tracks.length === 0) {
    return <div className="tracklist-empty">{emptyMessage}</div>;
  }

  const toggleSort = (key: SortKey) => {
    if (!enableSorting) return;
    if (sortBy === key) {
      if (sortDir === 'asc') {
        setSortDir('desc');
      } else {
        setSortBy(null);
      }
    } else {
      setSortBy(key);
      setSortDir('asc');
    }
  };

  const renderSortIcon = (key: SortKey) => {
    if (!enableSorting || sortBy !== key) return null;
    return sortDir === 'asc' ? <ChevronUp size={12} /> : <ChevronDown size={12} />;
  };

  const handleRowClick = (track: Track) => {
    if (currentTrack?.id === track.id) {
      void togglePlay();
    } else {
      void playTrack(track, sortedTracks);
    }
  };

  const handleAddToPlaylist = async (playlistId: number, trackId: number) => {
    await libraryService.addTrackToPlaylist(playlistId, trackId);
    await refreshPlaylists();
    showToast('Added to playlist', 'success');
    setPlaylistMenuTrackId(null);
    setContextMenu(null);
  };

  const handleContextMenu = (e: React.MouseEvent, track: Track) => {
    e.preventDefault();
    e.stopPropagation();
    const menuW = 220;
    const menuH = 270;
    const x = Math.min(e.clientX, window.innerWidth - menuW - 12);
    const y = Math.min(e.clientY, window.innerHeight - menuH - 12);
    setContextMenu({ track, x, y });
  };

  return (
    <div className="tracklist-wrapper">
      <div className="tracklist-header">
        <span className="col-num">#</span>
        <button type="button" className="col-sort-btn" onClick={() => toggleSort('title')}>
          <span>Title</span>
          {renderSortIcon('title')}
        </button>
        <button type="button" className="col-sort-btn" onClick={() => toggleSort('album')}>
          <span>Album</span>
          {renderSortIcon('album')}
        </button>
        <button type="button" className="col-sort-btn" onClick={() => toggleSort('genre')}>
          <span>Genre</span>
          {renderSortIcon('genre')}
        </button>
        <span className="col-actions" />
        <button
          type="button"
          className="col-sort-btn col-sort-right"
          onClick={() => toggleSort('duration')}
        >
          <span>Duration</span>
          {renderSortIcon('duration')}
        </button>
      </div>

      <div ref={parentRef} className="tracklist-scroll">
        <div style={{ height: `${rowVirtualizer.getTotalSize()}px`, position: 'relative', width: '100%' }}>
          {rowVirtualizer.getVirtualItems().map((virtualRow) => {
            const track = sortedTracks[virtualRow.index];
            const isCurrent = currentTrack?.id === track.id;
            const isActivePlaying = isCurrent && isPlaying;

            return (
              <div
                key={`${track.id}-${virtualRow.index}`}
                className={`track-row ${isCurrent ? 'is-current' : ''}`}
                style={{
                  transform: `translateY(${virtualRow.start}px)`,
                  height: `${virtualRow.size}px`
                }}
                onDoubleClick={() => handleRowClick(track)}
                onContextMenu={(e) => handleContextMenu(e, track)}
              >
                <div className="col-num">
                  <button
                    type="button"
                    className="track-play-btn"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleRowClick(track);
                    }}
                    aria-label={isActivePlaying ? 'Pause' : 'Play'}
                  >
                    {isActivePlaying ? (
                      <Pause size={14} className="playing-icon" />
                    ) : (
                      <>
                        <span className="track-index">{virtualRow.index + 1}</span>
                        <Play size={14} className="hover-play-icon" />
                      </>
                    )}
                  </button>
                </div>

                <div className="col-title">
                  <Artwork hash={track.artworkHash} size={38} radius={5} />
                  <div className="track-meta">
                    <div className="track-name">{track.title}</div>
                    <div className="track-artist">{track.artistName}</div>
                  </div>
                </div>

                <div className="col-album">{track.albumTitle}</div>

                <div className="col-genre">{track.genre ?? '—'}</div>

                <div className="col-actions" onClick={(e) => e.stopPropagation()}>
                  {onMovePlaylistTrack && (
                    <>
                      <button
                        type="button"
                        className="row-action-btn"
                        title="Move Up"
                        disabled={virtualRow.index === 0}
                        onClick={() => onMovePlaylistTrack(virtualRow.index, 'up')}
                      >
                        <ArrowUp size={13} />
                      </button>
                      <button
                        type="button"
                        className="row-action-btn"
                        title="Move Down"
                        disabled={virtualRow.index === sortedTracks.length - 1}
                        onClick={() => onMovePlaylistTrack(virtualRow.index, 'down')}
                      >
                        <ArrowDown size={13} />
                      </button>
                    </>
                  )}

                  <button
                    type="button"
                    className={`row-action-btn ${track.isFavorite ? 'is-fav' : ''}`}
                    title={track.isFavorite ? 'Remove from Favorites' : 'Add to Favorites'}
                    onClick={() => void toggleFavorite(track.id)}
                  >
                    <Heart size={14} fill={track.isFavorite ? 'currentColor' : 'none'} />
                  </button>

                  <button
                    type="button"
                    className="row-action-btn"
                    title="Play Next"
                    onClick={() => {
                      playNext(track);
                      showToast(`Playing "${track.title}" next`, 'info');
                    }}
                  >
                    <ListStart size={14} />
                  </button>

                  <button
                    type="button"
                    className="row-action-btn"
                    title="Add to Queue"
                    onClick={() => {
                      addToQueue(track);
                      showToast(`Added "${track.title}" to queue`, 'info');
                    }}
                  >
                    <PlusCircle size={14} />
                  </button>

                  <div className="playlist-picker-wrap">
                    <button
                      type="button"
                      className="row-action-btn"
                      title="Add to Playlist"
                      onClick={() =>
                        setPlaylistMenuTrackId((prev) => (prev === track.id ? null : track.id))
                      }
                    >
                      <ListPlus size={14} />
                    </button>

                    {playlistMenuTrackId === track.id && (
                      <div className="playlist-dropdown">
                        <div className="playlist-dropdown-title">Add to playlist</div>
                        {playlists.length === 0 ? (
                          <div className="playlist-dropdown-empty">Create a playlist first</div>
                        ) : (
                          playlists.map((pl) => (
                            <button
                              key={pl.id}
                              type="button"
                              className="playlist-dropdown-item"
                              onClick={() => void handleAddToPlaylist(pl.id, track.id)}
                            >
                              {pl.name}
                            </button>
                          ))
                        )}
                      </div>
                    )}
                  </div>

                  {onRemoveFromPlaylist && (
                    <button
                      type="button"
                      className="row-action-btn"
                      title="Remove from Playlist"
                      onClick={() => onRemoveFromPlaylist(track.id)}
                    >
                      <Trash2 size={14} />
                    </button>
                  )}
                </div>

                <div className="col-duration">{formatDuration(track.durationSec)}</div>
              </div>
            );
          })}
        </div>
      </div>

      {contextMenu && (
        <div
          className="track-context-menu"
          style={{ left: contextMenu.x, top: contextMenu.y }}
          onClick={(e) => e.stopPropagation()}
        >
          <button
            type="button"
            className="context-item"
            onClick={() => {
              void playTrack(contextMenu.track, sortedTracks);
              setContextMenu(null);
            }}
          >
            <Play size={14} /> Play
          </button>
          <button
            type="button"
            className="context-item"
            onClick={() => {
              playNext(contextMenu.track);
              setContextMenu(null);
            }}
          >
            <ListStart size={14} /> Play Next
          </button>
          <button
            type="button"
            className="context-item"
            onClick={() => {
              addToQueue(contextMenu.track);
              setContextMenu(null);
            }}
          >
            <PlusCircle size={14} /> Add to Queue
          </button>
          <button
            type="button"
            className="context-item"
            onClick={() => {
              void toggleFavorite(contextMenu.track.id);
              setContextMenu(null);
            }}
          >
            <Heart size={14} />
            {contextMenu.track.isFavorite ? 'Remove from Favorites' : 'Add to Favorites'}
          </button>

          <div className="context-divider" />
          <div className="context-section-label">Add to Playlist</div>
          {playlists.length === 0 ? (
            <div className="context-empty-note">No playlists yet</div>
          ) : (
            playlists.map((pl) => (
              <button
                key={pl.id}
                type="button"
                className="context-item"
                onClick={() => void handleAddToPlaylist(pl.id, contextMenu.track.id)}
              >
                <ListPlus size={14} /> {pl.name}
              </button>
            ))
          )}

          <div className="context-divider" />
          <button
            type="button"
            className="context-item"
            onClick={() => {
              setInfoTrack(contextMenu.track);
              setContextMenu(null);
            }}
          >
            <Info size={14} /> View Song Information
          </button>
          <button
            type="button"
            className="context-item"
            onClick={() => {
              setEditTrack(contextMenu.track);
              setContextMenu(null);
            }}
          >
            <Pencil size={14} /> Edit Metadata
          </button>
        </div>
      )}

      {infoTrack && <SongInfoModal track={infoTrack} onClose={() => setInfoTrack(null)} />}
      {editTrack && (
        <MetadataModal
          track={editTrack}
          onClose={() => setEditTrack(null)}
          onSaved={() => void loadLibrary()}
        />
      )}
    </div>
  );
}
