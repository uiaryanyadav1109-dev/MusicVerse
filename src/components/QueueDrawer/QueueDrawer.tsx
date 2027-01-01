import { useState } from 'react';
import { ArrowDown, ArrowUp, GripVertical, Trash2, X } from 'lucide-react';
import { Artwork } from '@/components/Artwork/Artwork';
import { usePlayerStore } from '@/store/playerStore';
import { useUiStore } from '@/store/uiStore';
import './QueueDrawer.css';

export function QueueDrawer() {
  const queue = usePlayerStore((s) => s.queue);
  const queueIndex = usePlayerStore((s) => s.queueIndex);
  const currentTrack = usePlayerStore((s) => s.currentTrack);
  const playQueueIndex = usePlayerStore((s) => s.playQueueIndex);
  const removeFromQueue = usePlayerStore((s) => s.removeFromQueue);
  const reorderQueue = usePlayerStore((s) => s.reorderQueue);
  const clearQueue = usePlayerStore((s) => s.clearQueue);
  const closeRightPanel = useUiStore((s) => s.closeRightPanel);

  const [dragIndex, setDragIndex] = useState<number | null>(null);

  const upcomingCount = Math.max(0, queue.length - Math.max(0, queueIndex + 1));

  return (
    <aside className="queue-drawer">
      <div className="queue-header">
        <span>Play Queue</span>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          {queue.length > 0 && (
            <button type="button" className="queue-clear-btn" onClick={clearQueue}>
              Clear
            </button>
          )}
          <button type="button" className="queue-close-btn" onClick={closeRightPanel}>
            <X size={16} />
          </button>
        </div>
      </div>

      {currentTrack && (
        <div className="queue-section">
          <div className="queue-section-label">Now Playing</div>
          <div className="queue-item active">
            <Artwork hash={currentTrack.artworkHash} size={36} radius={5} />
            <div className="queue-item-meta">
              <div className="queue-item-title">{currentTrack.title}</div>
              <div className="queue-item-artist">{currentTrack.artistName}</div>
            </div>
          </div>
        </div>
      )}

      <div className="queue-section-label" style={{ padding: '10px 14px 4px' }}>
        Upcoming Songs ({upcomingCount})
      </div>

      <div className="queue-list">
        {queue.length === 0 ? (
          <div className="queue-empty">Queue is empty</div>
        ) : (
          queue.map((track, idx) => {
            const isCurrent = idx === queueIndex;
            return (
              <div
                key={`${track.id}-${idx}`}
                draggable
                onDragStart={() => setDragIndex(idx)}
                onDragOver={(e) => e.preventDefault()}
                onDrop={() => {
                  if (dragIndex !== null && dragIndex !== idx) {
                    reorderQueue(dragIndex, idx);
                  }
                  setDragIndex(null);
                }}
                onDragEnd={() => setDragIndex(null)}
                className={`queue-item ${isCurrent ? 'active' : ''}`}
                onClick={() => void playQueueIndex(idx)}
              >
                <GripVertical size={13} className="queue-drag-handle" />
                <Artwork hash={track.artworkHash} size={34} radius={4} />
                <div className="queue-item-meta">
                  <div className="queue-item-title">{track.title}</div>
                  <div className="queue-item-artist">{track.artistName}</div>
                </div>
                <div className="queue-item-actions" onClick={(e) => e.stopPropagation()}>
                  <button
                    type="button"
                    className="queue-action-btn"
                    title="Move Up"
                    disabled={idx === 0}
                    onClick={() => reorderQueue(idx, idx - 1)}
                  >
                    <ArrowUp size={12} />
                  </button>
                  <button
                    type="button"
                    className="queue-action-btn"
                    title="Move Down"
                    disabled={idx === queue.length - 1}
                    onClick={() => reorderQueue(idx, idx + 1)}
                  >
                    <ArrowDown size={12} />
                  </button>
                  <button
                    type="button"
                    className="queue-action-btn danger"
                    title="Remove from queue"
                    onClick={() => removeFromQueue(idx)}
                  >
                    <Trash2 size={12} />
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>
    </aside>
  );
}
