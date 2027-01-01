import { useEffect, useState } from 'react';
import { ArrowLeft, Play } from 'lucide-react';
import type { Track } from '@shared/types/music';
import { TrackList } from '@/components/TrackList/TrackList';
import { libraryService } from '@/services/libraryService';
import { usePlayerStore } from '@/store/playerStore';
import { useUiStore } from '@/store/uiStore';
import './Views.css';

export function GenreDetailView({ genreName }: { genreName: string }) {
  const [tracks, setTracks] = useState<Track[]>([]);
  const setView = useUiStore((s) => s.setView);
  const playTrack = usePlayerStore((s) => s.playTrack);

  useEffect(() => {
    void libraryService.getGenreDetail(genreName).then((res) => setTracks(res.tracks));
  }, [genreName]);

  return (
    <div className="view-container">
      <div className="view-header">
        <div>
          <button type="button" className="back-btn" onClick={() => setView('genres')}>
            <ArrowLeft size={14} /> Genres
          </button>
          <h1 className="view-title">{genreName}</h1>
          <p className="view-subtitle">{tracks.length} tracks</p>
        </div>
        {tracks.length > 0 && (
          <div className="view-actions">
            <button
              type="button"
              className="primary-btn"
              onClick={() => void playTrack(tracks[0], tracks)}
            >
              <Play size={15} fill="currentColor" /> Play All
            </button>
          </div>
        )}
      </div>

      <TrackList tracks={tracks} />
    </div>
  );
}
