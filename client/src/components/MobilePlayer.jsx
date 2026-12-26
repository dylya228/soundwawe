import React, { useState } from 'react';
import {
  Play,
  Pause,
  SkipBack,
  SkipForward,
  Heart,
  ThumbsDown,
  ChevronDown,
  Loader2,
  Radio,
  ListMusic,
  Music,
} from 'lucide-react';
import WaveformBar from './WaveformBar';
import { formatTime } from '../api';

export default function MobilePlayer({
  currentTrack,
  isPlaying,
  isBuffering,
  currentTime,
  duration,
  peaks,
  isLiked,
  queue,
  queueIndex,
  queueLabel,
  onTogglePlay,
  onPrev,
  onNext,
  onSeekRatio,
  onToggleLike,
  onDislike,
  onStartRadio,
  onSelectQueueIndex,
}) {
  const [expanded, setExpanded] = useState(false);
  const [showQueue, setShowQueue] = useState(false);

  if (!currentTrack) return null;

  const progress = duration > 0 ? Math.min(1, currentTime / duration) : 0;

  return (
    <>
      {/* Floating iOS Mini Player (above Bottom Nav) */}
      <div
        className="md:hidden fixed left-3 right-3 z-30 rounded-2xl glass-strong border border-white/15 shadow-2xl overflow-hidden"
        style={{ bottom: 'calc(70px + env(safe-area-inset-bottom, 0px))' }}
      >
        {/* Thin orange progress line on top */}
        <div className="h-[2px] w-full bg-white/10">
          <div
            className="h-full bg-gradient-to-r from-orange-500 to-amber-400 transition-all duration-150"
            style={{ width: `${progress * 100}%` }}
          />
        </div>

        <div
          onClick={() => setExpanded(true)}
          className="flex items-center gap-3 p-2.5 cursor-pointer"
        >
          <div className="w-11 h-11 rounded-xl bg-zinc-800 overflow-hidden shrink-0">
            {currentTrack.artwork ? (
              <img
                src={currentTrack.artwork}
                alt={currentTrack.title}
                className="w-full h-full object-cover"
              />
            ) : (
              <Music className="w-5 h-5 m-3 text-zinc-500" />
            )}
          </div>

          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold text-white truncate">{currentTrack.title}</p>
            <p className="text-xs text-zinc-400 truncate">{currentTrack.artist}</p>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onToggleLike(currentTrack);
              }}
              className={`p-2 rounded-xl ${isLiked ? 'text-orange-500' : 'text-zinc-300'}`}
            >
              <Heart className={`w-5 h-5 ${isLiked ? 'fill-orange-500' : ''}`} />
            </button>

            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onTogglePlay();
              }}
              className="w-10 h-10 rounded-xl bg-orange-500 text-white flex items-center justify-center"
            >
              {isBuffering ? (
                <Loader2 className="w-5 h-5 animate-spin" />
              ) : isPlaying ? (
                <Pause className="w-5 h-5 fill-white" />
              ) : (
                <Play className="w-5 h-5 fill-white ml-0.5" />
              )}
            </button>
          </div>
        </div>
      </div>

      {/* Full-Screen iOS Now Playing Sheet */}
      {expanded && (
        <div className="md:hidden fixed inset-0 z-50 bg-[#0b0b12] flex flex-col safe-top safe-bottom px-5">
          {/* Ambient Blurred Artwork Backdrop */}
          {currentTrack.artwork && (
            <div
              className="pointer-events-none absolute inset-0 opacity-25 blur-3xl scale-125 bg-center bg-cover"
              style={{ backgroundImage: `url(${currentTrack.artwork})` }}
            />
          )}

          {/* Header */}
          <div className="relative flex items-center justify-between py-3">
            <button
              type="button"
              onClick={() => {
                setExpanded(false);
                setShowQueue(false);
              }}
              className="p-2 -ml-2 rounded-full text-zinc-300 active:bg-white/10"
            >
              <ChevronDown className="w-6 h-6" />
            </button>
            <div className="text-center min-w-0 px-2">
              <p className="text-[11px] uppercase tracking-wider text-zinc-400 font-semibold">
                {queueLabel}
              </p>
              {currentTrack.waveReason && (
                <p className="text-[11px] text-orange-300 truncate">{currentTrack.waveReason}</p>
              )}
            </div>
            <button
              type="button"
              onClick={() => setShowQueue((v) => !v)}
              className={`p-2 -mr-2 rounded-full ${
                showQueue ? 'text-orange-400 bg-orange-500/15' : 'text-zinc-300'
              }`}
            >
              <ListMusic className="w-5 h-5" />
            </button>
          </div>

          {showQueue ? (
            <div className="relative flex-1 overflow-y-auto py-2 space-y-1.5">
              <p className="text-xs font-semibold text-zinc-400 mb-2">Очередь воспроизведения</p>
              {queue.map((t, idx) => (
                <button
                  key={`${t.id}-${idx}`}
                  type="button"
                  onClick={() => {
                    onSelectQueueIndex(idx);
                    setShowQueue(false);
                  }}
                  className={`w-full flex items-center gap-3 p-2.5 rounded-2xl text-left ${
                    idx === queueIndex ? 'bg-orange-500/20 text-orange-200' : 'bg-white/[0.04] text-zinc-200'
                  }`}
                >
                  <div className="w-11 h-11 rounded-xl bg-zinc-800 overflow-hidden shrink-0">
                    {t.artwork && <img src={t.artwork} alt="" className="w-full h-full object-cover" />}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium truncate">{t.title}</p>
                    <p className="text-xs text-zinc-400 truncate">{t.artist}</p>
                  </div>
                </button>
              ))}
            </div>
          ) : (
            <div className="relative flex-1 flex flex-col justify-between py-4">
              {/* Large Album Artwork */}
              <div className="w-full max-w-[320px] aspect-square mx-auto rounded-3xl overflow-hidden bg-zinc-900 shadow-[0_24px_70px_rgba(0,0,0,0.65)] border border-white/10">
                {currentTrack.artwork ? (
                  <img
                    src={currentTrack.artwork}
                    alt={currentTrack.title}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center">
                    <Music className="w-16 h-16 text-zinc-600" />
                  </div>
                )}
              </div>

              {/* Title + Actions */}
              <div className="space-y-5 mt-6">
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <h2 className="text-xl font-bold text-white truncate">{currentTrack.title}</h2>
                    <p className="text-sm text-zinc-400 truncate mt-0.5">{currentTrack.artist}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onToggleLike(currentTrack)}
                    className={`p-3 rounded-2xl ${
                      isLiked ? 'text-orange-500 bg-orange-500/15' : 'text-zinc-300 bg-white/[0.06]'
                    }`}
                  >
                    <Heart className={`w-6 h-6 ${isLiked ? 'fill-orange-500' : ''}`} />
                  </button>
                </div>

                {/* SoundCloud Interactive Waveform */}
                <div className="space-y-1">
                  <WaveformBar
                    peaks={peaks}
                    progress={progress}
                    onSeek={onSeekRatio}
                    height={52}
                    compact
                  />
                  <div className="flex justify-between text-xs text-zinc-400 tabular-nums">
                    <span>{formatTime(currentTime)}</span>
                    <span>{formatTime(duration)}</span>
                  </div>
                </div>

                {/* Transport Controls */}
                <div className="flex items-center justify-between px-2 pb-2">
                  <button
                    type="button"
                    onClick={() => onDislike(currentTrack)}
                    className="p-3 rounded-full text-zinc-400 active:text-rose-400"
                    title="Не нравится"
                  >
                    <ThumbsDown className="w-5 h-5" />
                  </button>

                  <button
                    type="button"
                    onClick={onPrev}
                    className="p-3 rounded-full text-white active:scale-90 transition-transform"
                  >
                    <SkipBack className="w-7 h-7 fill-white" />
                  </button>

                  <button
                    type="button"
                    onClick={onTogglePlay}
                    className="w-16 h-16 rounded-full bg-orange-500 text-white flex items-center justify-center shadow-[0_0_35px_rgba(255,85,0,0.5)] active:scale-95 transition-transform"
                  >
                    {isBuffering ? (
                      <Loader2 className="w-7 h-7 animate-spin" />
                    ) : isPlaying ? (
                      <Pause className="w-7 h-7 fill-white" />
                    ) : (
                      <Play className="w-7 h-7 fill-white ml-1" />
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={onNext}
                    className="p-3 rounded-full text-white active:scale-90 transition-transform"
                  >
                    <SkipForward className="w-7 h-7 fill-white" />
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      onStartRadio(currentTrack);
                      setExpanded(false);
                    }}
                    className="p-3 rounded-full text-zinc-400 active:text-orange-400"
                    title="Волна по треку"
                  >
                    <Radio className="w-5 h-5" />
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </>
  );
}
