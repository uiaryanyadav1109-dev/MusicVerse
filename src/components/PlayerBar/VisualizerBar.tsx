import { useEffect, useRef } from 'react';
import { audioEngine } from '@/audio/AudioEngine';
import { usePlayerStore } from '@/store/playerStore';

export function VisualizerBar() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const isPlaying = usePlayerStore((s) => s.isPlaying);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const buffer = new Uint8Array(1024);
    let animId = 0;

    const draw = () => {
      const width = canvas.width;
      const height = canvas.height;
      ctx.clearRect(0, 0, width, height);

      const hasData = audioEngine.getFrequencyData(buffer);
      const bars = 48;
      const gap = 3;
      const barWidth = (width - gap * (bars - 1)) / bars;

      for (let i = 0; i < bars; i++) {
        const val = hasData ? buffer[Math.floor((i * 220) / bars)] / 255 : 0;
        const barH = Math.max(2, val * (height - 6));
        const x = i * (barWidth + gap);
        const y = height - barH;

        ctx.fillStyle = isPlaying ? '#8f74ff' : 'rgba(255,255,255,0.14)';
        ctx.beginPath();
        ctx.roundRect(x, y, barWidth, barH, 2);
        ctx.fill();
      }

      animId = requestAnimationFrame(draw);
    };

    animId = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(animId);
  }, [isPlaying]);

  return (
    <div className="visualizer-strip">
      <canvas ref={canvasRef} width={720} height={54} className="visualizer-canvas" />
    </div>
  );
}
