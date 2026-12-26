import React from 'react';
import {
  Play,
  Pause,
  SkipBack,
  SkipForward,
  Heart,
  ThumbsDown,
  ListMusic,
  Loader2,
  Radio,
  Music,
  X,
} from 'lucide-react';
import WaveformBar from './WaveformBar';
import VolumeControl from './VolumeControl';
import { formatTime } from '../api';

export default function PlayerBar({
  currentTrack,
  isPlaying,
  isBuffering,
  currentTime,
  duration,
  peaks,
  volume,
  muted,
  isLiked,
  queueOpen,
  queue,
  queueIndex,
  queueLabel,
  onTogglePlay,
  onPrev,
  onNext,
  onSeekRatio,
  onVolumeChange,
  onToggleMute,
  onToggleLike,
  onDislike,
  onStartRadio,
  onToggleQueue,
  onSelectQueueIndex,
}) {
  if (!currentTrack) return null;

  const progress = duration > 0 ? Math.min(1, currentTime / duration) : 0;

  return (
    <>
      {/* Desktop Queue Drawer */}
      {queueOpen && (
        <aside className="hidden md:flex flex-col fixed right-4 bottom-28 z-40 w-88 max-h-[65vh] rounded-3xl glass-strong border border-white/10 shadow-2xl overflow-hidden">
          <div className="flex items-center justify-between px-4 py-3 border-b border-white/10">
            <div className="min-w-0">
              <p className="text-sm font-bold text-white truncate">Очередь</p>
              <p className="text-xs text-zinc-400 truncate">{queueLabel}</p>
            </div>
            <button
              type="button"
              onClick={onToggleQueue}
              className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-white/10 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="overflow-y-auto p-2 space-y-1">
            {queue.map((t, idx) => {
              const active = idx === queueIndex;
              return (
                <button
                  key={`${t.id}-${idx}`}
                  type="button"
                  onClick={() => onSelectQueueIndex(idx)}
                  className={`w-full flex items-center gap-2.5 p-2 rounded-xl text-left transition-colors cursor-pointer ${
                    active ? 'bg-orange-500/20 text-orange-200' : 'hover:bg-white/[0.06] text-zinc-200'
                  }`}
                >
                  <div className="w-9 h-9 rounded-lg bg-zinc-800 overflow-hidden shrink-0">
                    {t.artwork ? (
                      <img src={t.artwork} alt="" className="w-full h-full object-cover" />
                    ) : (
                      <Music className="w-4 h-4 m-2.5 text-zinc-500" />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-medium truncate">{t.title}</p>
                    <p className="text-[11px] text-zinc-400 truncate">{t.artist}</p>
                  </div>
                </button>
              );
            })}
          </div>
        </aside>
      )}

      {/* Desktop Bottom Player Bar */}
      <footer className="hidden md:flex items-center gap-5 fixed bottom-0 left-0 right-0 z-30 h-24 px-5 glass-strong border-t border-white/10">
        {/* Track Info */}
        <div className="flex items-center gap-3 w-72 shrink-0 min-w-0">
          <div className="w-14 h-14 rounded-xl bg-zinc-800 overflow-hidden shrink-0 shadow-lg">
            {currentTrack.artwork ? (
              <img
                src={currentTrack.artwork}
                alt={currentTrack.title}
                className="w-full h-full object-cover"
              />
            ) : (
              <div className="w-full h-full flex items-center justify-center">
                <Music className="w-6 h-6 text-zinc-500" />
              </div>
            )}
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold text-white truncate">{currentTrack.title}</p>
            <p className="text-xs text-zinc-400 truncate">{currentTrack.artist}</p>
            {currentTrack.waveReason && (
              <p className="text-[10px] text-orange-300/90 truncate mt-0.5">
                {currentTrack.waveReason}
              </p>
            )}
          </div>
        </div>

        {/* Center Controls + SoundCloud Waveform */}
        <div className="flex-1 flex flex-col items-center gap-1 max-w-2xl mx-auto">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => onDislike(currentTrack)}
              title="Не нравится — пропустить и убрать из волны"
              className="p-2 rounded-full text-zinc-400 hover:text-rose-400 hover:bg-white/10 transition-colors cursor-pointer"
            >
              <ThumbsDown className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={onPrev}
              title="Предыдущий трек"
              className="p-2 rounded-full text-zinc-200 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
            >
              <SkipBack className="w-5 h-5 fill-current" />
            </button>

            <button
              type="button"
              onClick={onTogglePlay}
              className="w-10 h-10 rounded-full bg-orange-500 hover:bg-orange-400 text-white flex items-center justify-center shadow-[0_0_24px_rgba(255,85,0,0.45)] transition-transform active:scale-95 cursor-pointer"
              title={isPlaying ? 'Пауза (Space)' : 'Воспроизвести (Space)'}
            >
              {isBuffering ? (
                <Loader2 className="w-5 h-5 animate-spin" />
              ) : isPlaying ? (
                <Pause className="w-5 h-5 fill-white" />
              ) : (
                <Play className="w-5 h-5 fill-white ml-0.5" />
              )}
            </button>

            <button
              type="button"
              onClick={onNext}
              title="Следующий трек"
              className="p-2 rounded-full text-zinc-200 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
            >
              <SkipForward className="w-5 h-5 fill-current" />
            </button>

            <button
              type="button"
              onClick={() => onToggleLike(currentTrack)}
              title={isLiked ? 'Убрать лайк' : 'Нравится (L)'}
              className={`p-2 rounded-full transition-colors cursor-pointer ${
                isLiked
                  ? 'text-orange-500 bg-orange-500/15'
                  : 'text-zinc-400 hover:text-white hover:bg-white/10'
              }`}
            >
              <Heart className={`w-4 h-4 ${isLiked ? 'fill-orange-500' : ''}`} />
            </button>
          </div>

          <div className="w-full flex items-center gap-2.5">
            <span className="text-[11px] text-zinc-400 tabular-nums w-9 text-right">
              {formatTime(currentTime)}
            </span>
            <WaveformBar peaks={peaks} progress={progress} onSeek={onSeekRatio} height={32} />
            <span className="text-[11px] text-zinc-400 tabular-nums w-9">
              {formatTime(duration)}
            </span>
          </div>
        </div>

        {/* Right Utilities + Comfortable Volume Mixer */}
        <div className="flex items-center justify-end gap-2 w-80 shrink-0">
          <button
            type="button"
            onClick={() => onStartRadio(currentTrack)}
            title="Волна по этому треку"
            className="p-2 rounded-xl text-zinc-400 hover:text-orange-400 hover:bg-white/10 transition-colors cursor-pointer"
          >
            <Radio className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={onToggleQueue}
            title="Очередь воспроизведения"
            className={`p-2 rounded-xl transition-colors cursor-pointer ${
              queueOpen
                ? 'text-orange-400 bg-orange-500/15'
                : 'text-zinc-400 hover:text-white hover:bg-white/10'
            }`}
          >
            <ListMusic className="w-4 h-4" />
          </button>

          <div className="h-5 w-px bg-white/10 mx-0.5" />

          <VolumeControl
            volume={volume}
            muted={muted}
            onVolumeChange={onVolumeChange}
            onToggleMute={onToggleMute}
          />
        </div>
      </footer>
    </>
  );
}
