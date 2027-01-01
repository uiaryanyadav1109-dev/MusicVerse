import { Play } from 'lucide-react';
import { Artwork } from '@/components/Artwork/Artwork';
import './MediaCard.css';

interface MediaCardProps {
  title: string;
  subtitle: string;
  artworkHash: string | null | undefined;
  onClick: () => void;
  onPlay?: () => void;
}

export function MediaCard({ title, subtitle, artworkHash, onClick, onPlay }: MediaCardProps) {
  return (
    <div className="media-card" onClick={onClick} role="button" tabIndex={0} onKeyDown={(e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        onClick();
      }
    }}>
      <div className="media-card-art-wrap">
        <Artwork hash={artworkHash} size={156} radius={10} />
        {onPlay && (
          <button
            type="button"
            className="media-card-play"
            aria-label={`Play ${title}`}
            onClick={(e) => {
              e.stopPropagation();
              onPlay();
            }}
          >
            <Play size={17} fill="currentColor" />
          </button>
        )}
      </div>
      <div className="media-card-text">
        <div className="media-card-title">{title}</div>
        <div className="media-card-sub">{subtitle}</div>
      </div>
    </div>
  );
}
