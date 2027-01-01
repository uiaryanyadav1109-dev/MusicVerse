import './Skeleton.css';

export function TrackListSkeleton({ rows = 8 }: { rows?: number }) {
  return (
    <div className="skeleton-list">
      {Array.from({ length: rows }).map((_, idx) => (
        <div key={idx} className="skeleton-track-row">
          <div className="skeleton-box skeleton-art" />
          <div className="skeleton-lines">
            <div className="skeleton-box skeleton-line-lg" />
            <div className="skeleton-box skeleton-line-sm" />
          </div>
          <div className="skeleton-box skeleton-dur" />
        </div>
      ))}
    </div>
  );
}

export function CardGridSkeleton({ cards = 8 }: { cards?: number }) {
  return (
    <div className="skeleton-grid">
      {Array.from({ length: cards }).map((_, idx) => (
        <div key={idx} className="skeleton-card">
          <div className="skeleton-box skeleton-card-art" />
          <div className="skeleton-box skeleton-line-lg" />
          <div className="skeleton-box skeleton-line-sm" />
        </div>
      ))}
    </div>
  );
}
