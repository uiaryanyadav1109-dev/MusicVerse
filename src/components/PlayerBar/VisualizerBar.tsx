import { useEffect, useRef, useState } from 'react';
import { audioEngine } from '@/audio/AudioEngine';
import { usePlayerStore } from '@/store/playerStore';

type VisualizerMode = 'spectrum' | 'waveform' | 'circular';

export function VisualizerBar() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const isPlaying = usePlayerStore((s) => s.isPlaying);
  const [mode, setMode] = useState<VisualizerMode>('spectrum');

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const freqBuffer = new Uint8Array(1024);
    const timeBuffer = new Uint8Array(2048);
    let animId = 0;

    const draw = () => {
      const width = canvas.width;
      const height = canvas.height;
      ctx.clearRect(0, 0, width, height);

      if (mode === 'spectrum') {
        const hasData = audioEngine.getFrequencyData(freqBuffer);
        const bars = 56;
        const gap = 3;
        const barWidth = (width - gap * (bars - 1)) / bars;

        for (let i = 0; i < bars; i++) {
          const val = hasData ? freqBuffer[Math.floor((i * 220) / bars)] / 255 : 0;
          const barH = Math.max(2, val * (height - 8));
          const x = i * (barWidth + gap);
          const y = height - barH;
          ctx.fillStyle = isPlaying ? '#a78bfa' : 'rgba(255,255,255,0.14)';
          ctx.beginPath();
          ctx.roundRect(x, y, barWidth, barH, 2);
          ctx.fill();
        }
      } else if (mode === 'waveform') {
        const hasData = audioEngine.getTimeDomainData(timeBuffer);
        ctx.lineWidth = 2;
        ctx.strokeStyle = isPlaying ? '#a78bfa' : 'rgba(255,255,255,0.22)';
        ctx.beginPath();

        const sliceWidth = width / timeBuffer.length;
        let x = 0;
        for (let i = 0; i < timeBuffer.length; i++) {
          const v = hasData ? timeBuffer[i] / 128.0 : 1;
          const y = (v * height) / 2;
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
          x += sliceWidth;
        }
        ctx.stroke();
      } else if (mode === 'circular') {
        const hasData = audioEngine.getFrequencyData(freqBuffer);
        const cx = width / 2;
        const cy = height / 2;
        const baseRadius = Math.min(width, height) * 0.25;
        const bars = 64;

        ctx.strokeStyle = 'rgba(139, 92, 246, 0.28)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(cx, cy, baseRadius, 0, Math.PI * 2);
        ctx.stroke();

        for (let i = 0; i < bars; i++) {
          const angle = (i / bars) * Math.PI * 2 - Math.PI / 2;
          const val = hasData ? freqBuffer[Math.floor((i * 180) / bars)] / 255 : 0;
          const len = 3 + val * (Math.min(width, height) * 0.22);
          const x1 = cx + Math.cos(angle) * baseRadius;
          const y1 = cy + Math.sin(angle) * baseRadius;
          const x2 = cx + Math.cos(angle) * (baseRadius + len);
          const y2 = cy + Math.sin(angle) * (baseRadius + len);

          ctx.strokeStyle = isPlaying ? '#a78bfa' : 'rgba(255,255,255,0.18)';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(x1, y1);
          ctx.lineTo(x2, y2);
          ctx.stroke();
        }
      }

      animId = requestAnimationFrame(draw);
    };

    animId = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(animId);
  }, [isPlaying, mode]);

  return (
    <div className="visualizer-strip">
      <canvas
        ref={canvasRef}
        width={680}
        height={mode === 'circular' ? 110 : 62}
        className="visualizer-canvas"
        style={{ height: mode === 'circular' ? 110 : 62 }}
      />
      <div className="visualizer-modes">
        {(['spectrum', 'waveform', 'circular'] as const).map((m) => (
          <button
            key={m}
            type="button"
            className={`vis-mode-btn ${mode === m ? 'active' : ''}`}
            onClick={() => setMode(m)}
          >
            {m === 'spectrum' ? 'Spectrum' : m === 'waveform' ? 'Waveform' : 'Circular'}
          </button>
        ))}
      </div>
    </div>
  );
}
