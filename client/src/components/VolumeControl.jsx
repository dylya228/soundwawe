import React, { useRef, useState } from 'react';
import { Volume, Volume1, Volume2, VolumeX } from 'lucide-react';

const PRESETS = [0.25, 0.5, 0.75, 1.0];

export default function VolumeControl({
  volume,
  muted,
  onVolumeChange,
  onToggleMute,
  fullWidth = false,
}) {
  const trackRef = useRef(null);
  const [dragging, setDragging] = useState(false);
  const [showPresets, setShowPresets] = useState(false);

  const effectiveVolume = muted ? 0 : Math.max(0, Math.min(1, volume));
  const percent = Math.round(effectiveVolume * 100);

  const updateFromClientX = (clientX) => {
    if (!trackRef.current) return;
    const rect = trackRef.current.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    onVolumeChange(Math.round(ratio * 100) / 100);
  };

  const handlePointerDown = (e) => {
    e.currentTarget.setPointerCapture?.(e.pointerId);
    setDragging(true);
    updateFromClientX(e.clientX);
  };

  const handlePointerMove = (e) => {
    if (dragging || e.buttons === 1) {
      updateFromClientX(e.clientX);
    }
  };

  const handlePointerUp = () => {
    setDragging(false);
  };

  const handleWheel = (e) => {
    e.preventDefault();
    const step = e.deltaY < 0 ? 0.05 : -0.05;
    const next = Math.max(0, Math.min(1, Math.round((effectiveVolume + step) * 100) / 100));
    onVolumeChange(next);
  };

  const VolumeIcon =
    effectiveVolume === 0
      ? VolumeX
      : effectiveVolume < 0.35
        ? Volume
        : effectiveVolume < 0.7
          ? Volume1
          : Volume2;

  return (
    <div
      onWheel={handleWheel}
      className={`relative flex items-center gap-2 select-none ${fullWidth ? 'w-full' : ''}`}
      title="Колёсико мыши или клавиши ↑ / ↓ для громкости, M — звук выкл/вкл"
    >
      {/* Mute / Unmute Button */}
      <button
        type="button"
        onClick={onToggleMute}
        className={`p-2 rounded-xl transition-colors cursor-pointer shrink-0 ${
          effectiveVolume === 0
            ? 'text-rose-400 bg-rose-500/10 hover:bg-rose-500/20'
            : 'text-zinc-300 hover:text-white hover:bg-white/10'
        }`}
        aria-label={effectiveVolume === 0 ? 'Включить звук' : 'Выключить звук'}
      >
        <VolumeIcon className="w-4 h-4" />
      </button>

      {/* Wide Comfortable Interactive Slider */}
      <div
        ref={trackRef}
        role="slider"
        aria-label="Громкость"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={percent}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        className={`group relative h-8 flex items-center cursor-pointer touch-none ${
          fullWidth ? 'flex-1' : 'w-32'
        }`}
      >
        {/* Background Rail */}
        <div className="w-full h-2 rounded-full bg-white/12 overflow-hidden">
          <div
            className="h-full rounded-full bg-gradient-to-r from-orange-500 via-orange-400 to-amber-400 transition-[width] duration-75"
            style={{ width: `${percent}%` }}
          />
        </div>

        {/* Glowing Draggable Thumb */}
        <div
          className={`absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-4 h-4 rounded-full bg-white shadow-[0_0_12px_rgba(255,100,20,0.75)] border-2 border-orange-500 transition-transform duration-100 ${
            dragging ? 'scale-125' : 'scale-95 group-hover:scale-115'
          }`}
          style={{ left: `${percent}%` }}
        />
      </div>

      {/* Percentage Readout + Quick Presets Trigger */}
      <div className="relative shrink-0">
        <button
          type="button"
          onClick={() => setShowPresets((v) => !v)}
          className="min-w-[42px] px-1.5 py-1 rounded-lg text-[11px] font-semibold tabular-nums text-zinc-300 hover:text-white hover:bg-white/10 transition-colors cursor-pointer text-right"
          title="Быстрые уровни громкости"
        >
          {percent}%
        </button>

        {showPresets && (
          <>
            <div className="fixed inset-0 z-40" onClick={() => setShowPresets(false)} />
            <div className="absolute right-0 bottom-10 z-50 rounded-2xl bg-[#14141f] border border-white/15 shadow-2xl p-1.5 flex items-center gap-1">
              {PRESETS.map((p) => {
                const active = Math.abs(effectiveVolume - p) < 0.03;
                return (
                  <button
                    key={p}
                    type="button"
                    onClick={() => {
                      onVolumeChange(p);
                      setShowPresets(false);
                    }}
                    className={`px-2.5 py-1.5 rounded-xl text-xs font-semibold tabular-nums transition-colors cursor-pointer ${
                      active
                        ? 'bg-orange-500 text-white'
                        : 'text-zinc-300 hover:bg-white/10 hover:text-white'
                    }`}
                  >
                    {Math.round(p * 100)}%
                  </button>
                );
              })}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
