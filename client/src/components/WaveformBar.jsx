import React, { useRef } from 'react';

const DEFAULT_PEAKS = Array.from({ length: 72 }, (_, i) => {
  const wave = Math.sin(i * 0.35) * 0.3 + Math.cos(i * 0.72) * 0.2 + 0.5;
  return Math.max(0.15, Math.min(0.95, wave));
});

export default function WaveformBar({
  peaks = [],
  progress = 0, // 0..1
  onSeek,
  height = 38,
  compact = false,
}) {
  const containerRef = useRef(null);
  const bars = peaks && peaks.length > 0 ? peaks : DEFAULT_PEAKS;
  const displayBars = compact ? bars.filter((_, idx) => idx % 2 === 0) : bars;

  const seekFromClientX = (clientX) => {
    if (!containerRef.current || !onSeek) return;
    const rect = containerRef.current.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    onSeek(ratio);
  };

  const handlePointerDown = (e) => {
    e.currentTarget.setPointerCapture?.(e.pointerId);
    seekFromClientX(e.clientX);
  };

  const handlePointerMove = (e) => {
    if (e.buttons === 1 || e.pointerType === 'touch') {
      seekFromClientX(e.clientX);
    }
  };

  return (
    <div
      ref={containerRef}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      role="slider"
      aria-label="Перемотка трека"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(progress * 100)}
      style={{ height }}
      className="w-full flex items-end gap-[2px] cursor-pointer touch-none select-none group py-1"
    >
      {displayBars.map((peak, idx) => {
        const barPos = idx / displayBars.length;
        const played = barPos <= progress;
        const barH = Math.max(16, Math.round(peak * 100));
        return (
          <div
            key={idx}
            className="flex-1 rounded-full transition-colors duration-75"
            style={{
              height: `${barH}%`,
              background: played
                ? 'linear-gradient(to top, #ff5500, #ff9933)'
                : 'rgba(255, 255, 255, 0.2)',
            }}
          />
        );
      })}
    </div>
  );
}
