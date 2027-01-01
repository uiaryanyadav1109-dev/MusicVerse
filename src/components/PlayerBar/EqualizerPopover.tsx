import { EQ_BAND_LABELS, EQ_PRESETS } from '@/audio/Equalizer';
import { usePlayerStore } from '@/store/playerStore';

export function EqualizerPopover() {
  const eqPreset = usePlayerStore((s) => s.eqPreset);
  const eqGains = usePlayerStore((s) => s.eqGains);
  const setEqPreset = usePlayerStore((s) => s.setEqPreset);
  const setEqBand = usePlayerStore((s) => s.setEqBand);

  return (
    <div className="eq-popover" onClick={(e) => e.stopPropagation()}>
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
            <span className="eq-db">{eqGains[idx] > 0 ? `+${eqGains[idx]}` : eqGains[idx]}</span>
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
    </div>
  );
}
