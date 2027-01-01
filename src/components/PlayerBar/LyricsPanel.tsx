import { useEffect, useMemo, useRef, useState } from 'react';
import { FileText, X } from 'lucide-react';
import type { LyricsData } from '@shared/types/music';
import { usePlayerStore } from '@/store/playerStore';
import { useUiStore } from '@/store/uiStore';
import './LyricsPanel.css';

interface LrcLine {
  timeSec: number | null;
  text: string;
}

function parseLyricsLines(raw: string): LrcLine[] {
  const lines = raw.split(/\r?\n/);
  const timeRegex = /^\[(\d{1,2}):(\d{2})(?:\.(\d{1,3}))?\](.*)$/;
  return lines.map((line) => {
    const match = timeRegex.exec(line.trim());
    if (!match) {
      return { timeSec: null, text: line };
    }
    const mins = Number(match[1]);
    const secs = Number(match[2]);
    const ms = match[3] ? Number(match[3].padEnd(3, '0')) / 1000 : 0;
    return { timeSec: mins * 60 + secs + ms, text: match[4].trim() };
  });
}

export function LyricsPanel() {
  const currentTrack = usePlayerStore((s) => s.currentTrack);
  const positionSec = usePlayerStore((s) => s.positionSec);
  const seek = usePlayerStore((s) => s.seek);
  const closeRightPanel = useUiStore((s) => s.closeRightPanel);

  const [lyrics, setLyrics] = useState<LyricsData | null>(null);
  const [loading, setLoading] = useState(false);
  const activeLineRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!currentTrack) {
      setLyrics(null);
      return;
    }
    setLoading(true);
    void window.vibeplay.library.getLyrics(currentTrack.id).then((data) => {
      setLyrics(data);
      setLoading(false);
    });
  }, [currentTrack]);

  const parsedLines = useMemo(() => {
    if (!lyrics?.text) return [];
    return parseLyricsLines(lyrics.text);
  }, [lyrics]);

  const activeLineIdx = useMemo(() => {
    let active = -1;
    for (let i = 0; i < parsedLines.length; i++) {
      const t = parsedLines[i].timeSec;
      if (t !== null && t <= positionSec) {
        active = i;
      }
    }
    return active;
  }, [parsedLines, positionSec]);

  useEffect(() => {
    activeLineRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }, [activeLineIdx]);

  return (
    <aside className="lyrics-panel">
      <div className="lyrics-header">
        <div className="lyrics-title-row">
          <FileText size={15} />
          <span>Lyrics</span>
        </div>
        <button type="button" className="lyrics-close-btn" onClick={closeRightPanel}>
          <X size={16} />
        </button>
      </div>

      {!currentTrack ? (
        <div className="lyrics-empty">Play a song to view its offline lyrics.</div>
      ) : loading ? (
        <div className="lyrics-empty">Checking embedded tags and .lrc file...</div>
      ) : !lyrics?.text ? (
        <div className="lyrics-empty">
          <p style={{ margin: 0, fontWeight: 600, color: 'var(--text-primary)' }}>No lyrics found</p>
          <p style={{ margin: '8px 0 0', fontSize: 12 }}>
            VibePlay checks embedded audio tags and matching <code>.lrc</code> files in the same
            folder.
          </p>
        </div>
      ) : (
        <div className="lyrics-body">
          <div className="lyrics-track-banner">
            <div className="lyrics-track-name">{currentTrack.title}</div>
            <div className="lyrics-track-artist">{currentTrack.artistName}</div>
          </div>
          <div className="lyrics-lines">
            {parsedLines.map((line, idx) => (
              <div
                key={idx}
                ref={idx === activeLineIdx ? activeLineRef : undefined}
                className={`lyrics-line ${idx === activeLineIdx ? 'active' : ''} ${
                  line.timeSec !== null ? 'clickable' : ''
                }`}
                onClick={() => {
                  if (line.timeSec !== null) seek(line.timeSec);
                }}
              >
                {line.text || '\u00A0'}
              </div>
            ))}
          </div>
        </div>
      )}
    </aside>
  );
}
