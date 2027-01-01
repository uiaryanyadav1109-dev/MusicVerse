import { EQ_BAND_LABELS, EQ_PRESETS } from '@/audio/Equalizer';
import { usePlayerStore } from '@/store/playerStore';
import './Views.css';

export function EqualizerView() {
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

  return (
    <div className="view-container">
      <div className="view-header">
        <div>
          <h1 className="view-title">Equalizer & Audio FX</h1>
          <p className="view-subtitle">Real-time Web Audio API DSP pipeline persisted in IndexedDB</p>
        </div>
      </div>

      <div className="settings-scroll">
        <section className="settings-card">
          <div className="settings-card-header">
            <h2 className="settings-card-title">10-Band Equalizer</h2>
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

          <div className="eq-bands" style={{ padding: '8px 0' }}>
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
                  style={{ height: 130 }}
                />
                <span className="eq-freq">{label}</span>
              </div>
            ))}
          </div>
        </section>

        <section className="settings-card">
          <h2 className="settings-card-title">Audio Effects & Transitions</h2>
          <div className="fx-list">
            <div className="fx-row">
              <div className="fx-label-row">
                <span>Crossfade Duration</span>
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
                <button type="button" className="fx-reset-btn" onClick={() => setPlaybackSpeed(1)}>
                  {playbackSpeed.toFixed(2)}x (Reset)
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
                <button type="button" className="fx-reset-btn" onClick={() => setStereoBalance(0)}>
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
              <span>Volume Normalization (Dynamics Limiter)</span>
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
        </section>

        <section className="settings-card">
          <h2 className="settings-card-title">Sleep Timer</h2>
          <div className="sleep-grid">
            {[null, 15, 30, 45, 60, 90].map((mins) => (
              <button
                key={String(mins)}
                type="button"
                className={`sleep-pill ${
                  mins === null && sleepTimerEndsAt === null ? 'active' : ''
                }`}
                onClick={() => setSleepTimer(mins)}
              >
                {mins === null ? 'Off' : `${mins} min`}
              </button>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
