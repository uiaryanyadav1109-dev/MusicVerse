import { useEffect, useState } from 'react';
import { BarChart3, Mic2, Play } from 'lucide-react';
import type { ListeningStats } from '@shared/types/music';
import { Artwork } from '@/components/Artwork/Artwork';
import { libraryService } from '@/services/libraryService';
import { useLibraryStore } from '@/store/libraryStore';
import { usePlayerStore } from '@/store/playerStore';
import { useUiStore } from '@/store/uiStore';
import { formatTotalDuration } from '@/utils/format';
import './Views.css';

export function StatsView() {
  const [data, setData] = useState<ListeningStats | null>(null);
  const libraryStats = useLibraryStore((s) => s.stats);
  const playTrack = usePlayerStore((s) => s.playTrack);
  const openArtist = useUiStore((s) => s.openArtist);

  useEffect(() => {
    void libraryService.getListeningStats().then(setData);
  }, []);

  return (
    <div className="view-container">
      <div className="view-header">
        <div>
          <h1 className="view-title">Listening Insights</h1>
          <p className="view-subtitle">Your local offline playback statistics and top music</p>
        </div>
      </div>

      <div className="home-scroll">
        <div className="stats-grid">
          <div className="stat-box">
            <div className="stat-value">{data?.totalPlays ?? 0}</div>
            <div className="stat-label">Total Plays</div>
          </div>
          <div className="stat-box">
            <div className="stat-value">{libraryStats?.totalTracks ?? 0}</div>
            <div className="stat-label">Indexed Songs</div>
          </div>
          <div className="stat-box">
            <div className="stat-value">{libraryStats?.totalArtists ?? 0}</div>
            <div className="stat-label">Artists</div>
          </div>
          <div className="stat-box">
            <div className="stat-value">
              {formatTotalDuration(libraryStats?.totalDurationSec ?? 0)}
            </div>
            <div className="stat-label">Library Duration</div>
          </div>
        </div>

        <section className="home-section">
          <div className="home-section-header">
            <h2 className="home-section-title">Most Played Songs</h2>
          </div>
          {!data || data.mostPlayedTracks.length === 0 ? (
            <div style={{ color: 'var(--text-muted)', fontSize: 13 }}>
              <BarChart3 size={16} style={{ verticalAlign: 'middle', marginRight: 6 }} />
              Play songs to build your listening history.
            </div>
          ) : (
            <div className="home-fav-grid">
              {data.mostPlayedTracks.map((track, idx) => (
                <button
                  key={track.id}
                  type="button"
                  className="home-fav-row"
                  onClick={() => void playTrack(track, data.mostPlayedTracks)}
                >
                  <span style={{ width: 20, fontSize: 12, color: 'var(--text-muted)' }}>
                    {idx + 1}
                  </span>
                  <Artwork hash={track.artworkHash} size={40} radius={6} />
                  <div className="home-fav-meta">
                    <div className="album-card-title">{track.title}</div>
                    <div className="album-card-sub">{track.artistName}</div>
                  </div>
                  <span className="home-fav-dur">{track.playCount} plays</span>
                </button>
              ))}
            </div>
          )}
        </section>

        <section className="home-section">
          <div className="home-section-header">
            <h2 className="home-section-title">Most Played Artists</h2>
          </div>
          {!data || data.mostPlayedArtists.length === 0 ? (
            <div style={{ color: 'var(--text-muted)', fontSize: 13 }}>No artist plays recorded yet.</div>
          ) : (
            <div className="artist-list">
              {data.mostPlayedArtists.map((artist) => (
                <button
                  key={artist.id}
                  type="button"
                  className="artist-card"
                  onClick={() => openArtist(artist.id)}
                >
                  <div className="artist-avatar">
                    <Mic2 size={18} />
                  </div>
                  <div style={{ minWidth: 0 }}>
                    <div className="album-card-title">{artist.name}</div>
                    <div className="album-card-sub">
                      {artist.playCount} plays • {artist.trackCount} songs
                    </div>
                  </div>
                </button>
              ))}
            </div>
          )}
        </section>

        <section className="home-section">
          <div className="home-section-header">
            <h2 className="home-section-title">Recently Added Music</h2>
            {data && data.recentlyAddedTracks.length > 0 && (
              <button
                type="button"
                className="home-see-all"
                onClick={() => void playTrack(data.recentlyAddedTracks[0], data.recentlyAddedTracks)}
              >
                <Play size={12} style={{ verticalAlign: 'middle', marginRight: 4 }} />
                Play Recent
              </button>
            )}
          </div>
          {!data || data.recentlyAddedTracks.length === 0 ? (
            <div style={{ color: 'var(--text-muted)', fontSize: 13 }}>No tracks imported yet.</div>
          ) : (
            <div className="home-card-row">
              {data.recentlyAddedTracks.slice(0, 8).map((track) => (
                <button
                  key={track.id}
                  type="button"
                  className="album-card"
                  onClick={() => void playTrack(track, data.recentlyAddedTracks)}
                >
                  <Artwork hash={track.artworkHash} size={142} radius={8} />
                  <div>
                    <div className="album-card-title">{track.title}</div>
                    <div className="album-card-sub">{track.artistName}</div>
                  </div>
                </button>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
