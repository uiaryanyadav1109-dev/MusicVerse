import { Tag } from 'lucide-react';
import { useLibraryStore } from '@/store/libraryStore';
import { useUiStore } from '@/store/uiStore';
import { formatTotalDuration } from '@/utils/format';
import './Views.css';

export function GenresView() {
  const genres = useLibraryStore((s) => s.genres);
  const openGenre = useUiStore((s) => s.openGenre);

  return (
    <div className="view-container">
      <div className="view-header">
        <div>
          <h1 className="view-title">Genres</h1>
          <p className="view-subtitle">{genres.length} genres in your library</p>
        </div>
      </div>

      <div className="grid-scroll">
        {genres.length === 0 ? (
          <div style={{ color: 'var(--text-muted)', padding: '24px 0' }}>
            No genres yet. Import your music folders in Settings.
          </div>
        ) : (
          <div className="genre-grid">
            {genres.map((genre) => (
              <button
                key={genre.name}
                type="button"
                className="genre-card"
                onClick={() => openGenre(genre.name)}
              >
                <div className="genre-icon">
                  <Tag size={18} />
                </div>
                <div className="genre-name">{genre.name}</div>
                <div className="genre-meta">
                  {genre.trackCount} tracks • {formatTotalDuration(genre.totalDurationSec)}
                </div>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
