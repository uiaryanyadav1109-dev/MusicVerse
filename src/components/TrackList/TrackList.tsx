import { useRef, useState } from 'react';
import { useVirtualizer } from '@tanstack/react-virtual';
import { Heart, ListPlus, ListStart, Pause, Play, PlusCircle, Trash2 } from 'lucide-react';
import type { Track } from '@shared/types/music';
import { Artwork } from '@/components/Artwork/Artwork';
import { useLibraryStore } from '@/store/libraryStore';
import { usePlayerStore } from '@/store/playerStore';
import { formatDuration } from '@/utils/format';
import './TrackList.css';

interface TrackListProps {
  tracks: Track[];
  emptyMessage?: string;
  onRemoveFromPlaylist?: (trackId: number) => void;
}

export function TrackList({
  tracks,
  emptyMessage = 'No tracks found.',
  onRemoveFromPlaylist
}: TrackListProps) {
  const parentRef = useRef<HTMLDivElement>(null);
  const [playlistMenuTrackId, setPlaylistMenuTrackId] = useState<number | null>(null);

  const currentTrack = usePlayerStore((s) => s.currentTrack);
  const isPlaying = usePlayerStore((s) => s.isPlaying);
  const playTrack = usePlayerStore((s) => s.playTrack);
  const togglePlay = usePlayerStore((s) => s.togglePlay);
  const addToQueue = usePlayerStore((s) => s.addToQueue);
  const playNext = usePlayerStore((s) => s.playNext);

  const playlists = useLibraryStore((s) => s.playlists);
  const toggleFavorite = useLibraryStore((s) => s.toggleFavorite);
  const refreshPlaylists = useLibraryStore((s) => s.refreshPlaylists);

  const rowVirtualizer = useVirtualizer({
    count: tracks.length,
    getScrollElement: () => parentRef.current,
    estimateSize: () => 56,
    overscan: 10
  });

  if (tracks.length === 0) {
    return <div className="tracklist-empty">{emptyMessage}</div>;
  }

  const handleRowClick = (track: Track) => {
    if (currentTrack?.id === track.id) {
      void togglePlay();
    } else {
      void playTrack(track, tracks);
    }
  };

  const handleAddToPlaylist = async (playlistId: number, trackId: number) => {
    await window.vibeplay.playlists.addTrack(playlistId, trackId);
    await refreshPlaylists();
    setPlaylistMenuTrackId(null);
  };

  return (
    <div className="tracklist-wrapper">
      <div className="tracklist-header">
        <span className="col-num">#</span>
        <span className="col-title">Title</span>
        <span className="col-album">Album</span>
        <span className="col-format">Format</span>
        <span className="col-actions" />
        <span className="col-duration">Duration</span>
      </div>

      <div ref={parentRef} className="tracklist-scroll" onClick={() => setPlaylistMenuTrackId(null)}>
        <div style={{ height: `${rowVirtualizer.getTotalSize()}px`, position: 'relative', width: '100%' }}>
          {rowVirtualizer.getVirtualItems().map((virtualRow) => {
            const track = tracks[virtualRow.index];
            const isCurrent = currentTrack?.id === track.id;
            const isActivePlaying = isCurrent && isPlaying;

            return (
              <div
                key={track.id}
                className={`track-row ${isCurrent ? 'is-current' : ''}`}
                style={{
                  transform: `translateY(${virtualRow.start}px)`,
                  height: `${virtualRow.size}px`
                }}
                onDoubleClick={() => handleRowClick(track)}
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

                <div className="col-format">
                  {track.codec && (
                    <span className={`format-badge ${track.lossless ? 'lossless' : ''}`}>
                      {track.codec}
                    </span>
                  )}
                </div>

                <div className="col-actions" onClick={(e) => e.stopPropagation()}>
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
                    onClick={() => playNext(track)}
                  >
                    <ListStart size={14} />
                  </button>

                  <button
                    type="button"
                    className="row-action-btn"
                    title="Add to Queue"
                    onClick={() => addToQueue(track)}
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
    </div>
  );
}
