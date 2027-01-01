import { useEffect, useState } from 'react';
import { EQ_BAND_LABELS, EQ_PRESETS } from '@/audio/Equalizer';
import { usePlayerStore } from '@/store/playerStore';

type StudioTab = 'eq' | 'fx' | 'sleep';

export function EqualizerPopover() {
  const [tab, setTab] = useState<StudioTab>('eq');
  const [now, setNow] = useState(() => Date.now());

  const eqPreset = usePlayerStore((s) => s.eqPreset);
  const eqGains = usePlayerStore((s) => s.eqGains);
  const setEqPreset = usePlayerStore((s) => s.setEqPreset);
  const setEqBand = usePlayerStore((s) => s.setEqBand);

  const crossfadeSec = usePlayerStore((s) => s.crossfadeSec);
  const gaplessEnabled = usePlayerStore((s) => s.gaplessEnabled);
  const playbackSpeed = usePlayerStore((s) => s.playbackSpeed);
  const stereoBalance = usePlayerStore((s) => s.stereoBalance);
  const normalizationEnabled = usePlayerStore((s) => s.normalizationEnabled);
  const sleepTimerEndsAt = usePlayerStore((s) => s.sleepTimerEndsAt);

  const setCrossfadeSec = usePlayerStore((s) => s.setCrossfadeSec);
  const setGaplessEnabled = usePlayerStore((s) => s.setGaplessEnabled);
  const setPlaybackSpeed = usePlayerStore((s) => s.setPlaybackSpeed);
  const setStereoBalance = usePlayerStore((s) => s.setStereoBalance);
  const setNormalizationEnabled = usePlayerStore((s) => s.setNormalizationEnabled);
  const setSleepTimer = usePlayerStore((s) => s.setSleepTimer);

  useEffect(() => {
    if (!sleepTimerEndsAt) return;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [sleepTimerEndsAt]);

  const remainingMin = sleepTimerEndsAt
    ? Math.max(0, Math.ceil((sleepTimerEndsAt - now) / 60000))
    : null;

  return (
    <div className="eq-popover" onClick={(e) => e.stopPropagation()}>
      <div className="studio-tabs">
        <button
          type="button"
          className={`studio-tab ${tab === 'eq' ? 'active' : ''}`}
          onClick={() => setTab('eq')}
        >
          Equalizer
        </button>
        <button
          type="button"
          className={`studio-tab ${tab === 'fx' ? 'active' : ''}`}
          onClick={() => setTab('fx')}
        >
          Audio FX
        </button>
        <button
          type="button"
          className={`studio-tab ${tab === 'sleep' ? 'active' : ''}`}
          onClick={() => setTab('sleep')}
        >
          Sleep {remainingMin !== null ? `(${remainingMin}m)` : ''}
        </button>
      </div>

      {tab === 'eq' && (
        <>
          <div className="eq-header">
            <span className="eq-title">10-Band Equalizer</span>
            <select
              value={eqPreset}
              onChange={(e) => setEqPreset(e.target.value)}
              className="eq-select"
            >
              {Object.entries(EQ_PRESETS).map(([key, p]) => (
                <option key={key} value={key}>
                  {p.label}
                </option>
              ))}
              {eqPreset === 'custom' && <option value="custom">Custom</option>}
            </select>
          </div>

          <div className="eq-bands">
            {EQ_BAND_LABELS.map((label, idx) => (
              <div key={label} className="eq-band">
                <span className="eq-db">
                  {eqGains[idx] > 0 ? `+${eqGains[idx]}` : eqGains[idx]}
                </span>
                <input
                  type="range"
                  min={-12}
                  max={12}
                  step={1}
                  value={eqGains[idx] ?? 0}
                  onChange={(e) => setEqBand(idx, Number(e.target.value))}
                  className="eq-slider"
                  aria-label={`${label} Hz`}
                />
                <span className="eq-freq">{label}</span>
              </div>
            ))}
          </div>
        </>
      )}

      {tab === 'fx' && (
        <div className="fx-list">
          <div className="fx-row">
            <div className="fx-label-row">
              <span>Crossfade</span>
              <span className="fx-value">{crossfadeSec === 0 ? 'Off' : `${crossfadeSec}s`}</span>
            </div>
            <input
              type="range"
              min={0}
              max={12}
              step={1}
              value={crossfadeSec}
              onChange={(e) => setCrossfadeSec(Number(e.target.value))}
              className="fx-slider"
            />
          </div>

          <div className="fx-row">
            <div className="fx-label-row">
              <span>Playback Speed</span>
              <button
                type="button"
                className="fx-reset-btn"
                onClick={() => setPlaybackSpeed(1)}
                title="Reset to 1.0x"
              >
                {playbackSpeed.toFixed(2)}x
              </button>
            </div>
            <input
              type="range"
              min={0.5}
              max={2}
              step={0.05}
              value={playbackSpeed}
              onChange={(e) => setPlaybackSpeed(Number(e.target.value))}
              className="fx-slider"
            />
          </div>

          <div className="fx-row">
            <div className="fx-label-row">
              <span>Stereo Balance</span>
              <button
                type="button"
                className="fx-reset-btn"
                onClick={() => setStereoBalance(0)}
                title="Center"
              >
                {stereoBalance === 0
                  ? 'Center'
                  : stereoBalance < 0
                    ? `L ${Math.round(Math.abs(stereoBalance) * 100)}%`
                    : `R ${Math.round(stereoBalance * 100)}%`}
              </button>
            </div>
            <input
              type="range"
              min={-1}
              max={1}
              step={0.05}
              value={stereoBalance}
              onChange={(e) => setStereoBalance(Number(e.target.value))}
              className="fx-slider"
            />
          </div>

          <label className="fx-toggle-row">
            <span>Volume Normalization (Limiter)</span>
            <input
              type="checkbox"
              checked={normalizationEnabled}
              onChange={(e) => setNormalizationEnabled(e.target.checked)}
            />
          </label>

          <label className="fx-toggle-row">
            <span>Gapless Preloading</span>
            <input
              type="checkbox"
              checked={gaplessEnabled}
              onChange={(e) => setGaplessEnabled(e.target.checked)}
            />
          </label>
        </div>
      )}

      {tab === 'sleep' && (
        <div className="sleep-panel">
          <div className="sleep-status">
            {remainingMin !== null
              ? `Playback will pause in ${remainingMin} min`
              : 'Sleep timer is off'}
          </div>
          <div className="sleep-grid">
            {[null, 15, 30, 45, 60, 90].map((mins) => (
              <button
                key={String(mins)}
                type="button"
                className={`sleep-pill ${
                  (mins === null && sleepTimerEndsAt === null) ? 'active' : ''
                }`}
                onClick={() => setSleepTimer(mins)}
              >
                {mins === null ? 'Off' : `${mins} min`}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
