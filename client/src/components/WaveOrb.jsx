import React, { useEffect, useRef } from 'react';
import { Pause, Play, Loader2 } from 'lucide-react';

const MOOD_PALETTES = {
  any: ['#ff5500', '#ff8c2b', '#e11d48'],
  energetic: ['#ff4500', '#f59e0b', '#ec4899'],
  chill: ['#06b6d4', '#3b82f6', '#8b5cf6'],
  night: ['#6366f1', '#a855f7', '#ec4899'],
  focus: ['#10b981', '#06b6d4', '#3b82f6'],
  workout: ['#ef4444', '#ff5500', '#f97316'],
};

export default function WaveOrb({ isPlaying, isLoading, mood = 'any', onToggle, label }) {
  const canvasRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    let rafId;
    let t = 0;

    const palette = MOOD_PALETTES[mood] || MOOD_PALETTES.any;

    const render = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const size = canvas.clientWidth || 240;
      if (canvas.width !== size * dpr || canvas.height !== size * dpr) {
        canvas.width = size * dpr;
        canvas.height = size * dpr;
      }

      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.clearRect(0, 0, size, size);

      const cx = size / 2;
      const cy = size / 2;
      const speed = isPlaying ? 0.032 : 0.01;
      t += speed;

      // Ambient glowing radial core
      const baseR = size * (isPlaying ? 0.36 + Math.sin(t * 2.1) * 0.025 : 0.34);
      const grad = ctx.createRadialGradient(
        cx + Math.cos(t) * 14,
        cy + Math.sin(t * 1.2) * 14,
        size * 0.04,
        cx,
        cy,
        size * 0.49
      );
      grad.addColorStop(0, `${palette[0]}ee`);
      grad.addColorStop(0.55, `${palette[1]}88`);
      grad.addColorStop(0.85, `${palette[2]}28`);
      grad.addColorStop(1, 'rgba(0,0,0,0)');

      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(cx, cy, size * 0.49, 0, Math.PI * 2);
      ctx.fill();

      // Organic flowing wave rings
      for (let layer = 0; layer < 3; layer++) {
        ctx.beginPath();
        const points = 72;
        const amp = isPlaying ? 7 + layer * 4 : 3 + layer * 1.5;
        const radius = baseR + layer * 10;

        for (let i = 0; i <= points; i++) {
          const angle = (i / points) * Math.PI * 2;
          const wave =
            Math.sin(angle * (3 + layer) + t * (1.4 + layer * 0.4)) * amp +
            Math.cos(angle * (5 - layer) - t * 1.1) * (amp * 0.5);
          const r = radius + wave;
          const x = cx + Math.cos(angle) * r;
          const y = cy + Math.sin(angle) * r;
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.closePath();
        ctx.strokeStyle = `${palette[layer % palette.length]}${isPlaying ? '77' : '3d'}`;
        ctx.lineWidth = layer === 0 ? 2.4 : 1.5;
        ctx.stroke();
      }

      ctx.restore();
      rafId = requestAnimationFrame(render);
    };

    rafId = requestAnimationFrame(render);
    return () => cancelAnimationFrame(rafId);
  }, [isPlaying, mood]);

  return (
    <div className="relative flex flex-col items-center justify-center select-none">
      <div className="relative w-52 h-52 sm:w-60 sm:h-60 flex items-center justify-center">
        <canvas ref={canvasRef} className="w-full h-full pointer-events-none" />
        <button
          type="button"
          onClick={onToggle}
          disabled={isLoading}
          className="absolute inset-0 m-auto w-24 h-24 sm:w-28 sm:h-28 rounded-full bg-zinc-950/75 hover:bg-zinc-900/85 border border-white/15 backdrop-blur-xl flex flex-col items-center justify-center gap-1 shadow-[0_0_50px_rgba(255,85,0,0.35)] transition-transform duration-200 active:scale-95 hover:scale-105 cursor-pointer"
          aria-label={isPlaying ? 'Пауза' : 'Включить Мою волну'}
        >
          {isLoading ? (
            <Loader2 className="w-9 h-9 text-orange-400 animate-spin" />
          ) : isPlaying ? (
            <Pause className="w-9 h-9 text-white fill-white" />
          ) : (
            <Play className="w-9 h-9 text-white fill-white ml-1" />
          )}
          <span className="text-[11px] font-semibold tracking-wide text-zinc-200">
            {isLoading ? 'Загрузка…' : label || (isPlaying ? 'В эфире' : 'Моя волна')}
          </span>
        </button>
      </div>
    </div>
  );
}
