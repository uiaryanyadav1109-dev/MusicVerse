import { X, Trash2 } from 'lucide-react';
import { Artwork } from '@/components/Artwork/Artwork';
import { usePlayerStore } from '@/store/playerStore';
import { useUiStore } from '@/store/uiStore';
import './QueueDrawer.css';

export function QueueDrawer() {
  const queue = usePlayerStore((s) => s.queue);
  const queueIndex = usePlayerStore((s) => s.queueIndex);
  const playQueueIndex = usePlayerStore((s) => s.playQueueIndex);
  const removeFromQueue = usePlayerStore((s) => s.removeFromQueue);
  const toggleQueue = useUiStore((s) => s.toggleQueue);

  return (
    <aside className="queue-drawer">
      <div className="queue-header">
        <span>Up Next ({queue.length})</span>
        <button type="button" className="queue-close-btn" onClick={toggleQueue}>
          <X size={16} />
        </button>
      </div>

      <div className="queue-list">
        {queue.length === 0 ? (
          <div className="queue-empty">Queue is empty</div>
        ) : (
          queue.map((track, idx) => (
            <div
              key={`${track.id}-${idx}`}
              className={`queue-item ${idx === queueIndex ? 'active' : ''}`}
              onClick={() => void playQueueIndex(idx)}
            >
              <Artwork hash={track.artworkHash} size={34} radius={4} />
              <div className="queue-item-meta">
                <div className="queue-item-title">{track.title}</div>
                <div className="queue-item-artist">{track.artistName}</div>
              </div>
              <button
                type="button"
                className="queue-remove-btn"
                title="Remove from queue"
                onClick={(e) => {
                  e.stopPropagation();
                  removeFromQueue(idx);
                }}
              >
                <Trash2 size={13} />
              </button>
            </div>
          ))
        )}
      </div>
    </aside>
  );
}
