import React, { useState } from 'react';
import {
  Heart,
  Play,
  Pause,
  Radio,
  ThumbsDown,
  ListPlus,
  Check,
  Music,
  Trash2,
} from 'lucide-react';
import { formatMs } from '../api';

export default function TrackRow({
  track,
  isCurrent,
  isPlaying,
  isLiked,
  playlists = [],
  onPlay,
  onToggleLike,
  onDislike,
  onStartRadio,
  onAddToPlaylist,
  onRemove,
  showReason = false,
  index,
}) {
  const [menuOpen, setMenuOpen] = useState(false);

  return (
    <div
      className={`group relative flex items-center gap-3 p-2.5 rounded-2xl transition-colors ${
        isCurrent
          ? 'bg-orange-500/15 border border-orange-500/30'
          : 'hover:bg-white/[0.06] border border-transparent'
      }`}
    >
      {/* Artwork + Play Overlay */}
      <button
        type="button"
        onClick={() => onPlay(track)}
        className="relative w-12 h-12 rounded-xl overflow-hidden shrink-0 bg-zinc-800 flex items-center justify-center cursor-pointer"
      >
        {track.artwork ? (
          <img
            src={track.artwork}
            alt={track.title}
            loading="lazy"
            className="w-full h-full object-cover"
          />
        ) : (
          <Music className="w-5 h-5 text-zinc-500" />
        )}
        <div
          className={`absolute inset-0 flex items-center justify-center bg-black/45 transition-opacity ${
            isCurrent ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'
          }`}
        >
          {isCurrent && isPlaying ? (
            <div className="flex items-end gap-[3px] h-4">
              <span className="w-[3px] h-full bg-orange-400 rounded-full eq-bar-1 origin-bottom" />
              <span className="w-[3px] h-full bg-orange-400 rounded-full eq-bar-2 origin-bottom" />
              <span className="w-[3px] h-full bg-orange-400 rounded-full eq-bar-3 origin-bottom" />
            </div>
          ) : isCurrent ? (
            <Pause className="w-5 h-5 text-white fill-white" />
          ) : (
            <Play className="w-5 h-5 text-white fill-white ml-0.5" />
          )}
        </div>
      </button>

      {/* Title, Artist & Reason */}
      <div
        onClick={() => onPlay(track)}
        className="min-w-0 flex-1 cursor-pointer"
      >
        <div className="flex items-center gap-1.5">
          {typeof index === 'number' && (
            <span className="text-xs text-zinc-500 tabular-nums min-w-[22px] text-right pr-1 shrink-0">
              {index + 1}
            </span>
          )}
          <p
            className={`text-sm font-medium truncate ${
              isCurrent ? 'text-orange-300' : 'text-zinc-100'
            }`}
          >
            {track.title}
          </p>
          {track.snipped && (
            <span className="text-[10px] px-1.5 py-0.5 rounded bg-zinc-800 text-zinc-400 shrink-0">
              30с
            </span>
          )}
        </div>
        <div className="flex items-center gap-2 mt-0.5">
          <p className="text-xs text-zinc-400 truncate">{track.artist}</p>
          {showReason && track.waveReason && (
            <span className="hidden sm:inline-flex items-center text-[11px] px-2 py-0.5 rounded-full bg-white/[0.06] text-zinc-300 truncate max-w-[230px]">
              {track.waveReason}
            </span>
          )}
        </div>
        {showReason && track.waveReason && (
          <p className="sm:hidden text-[11px] text-orange-300/80 truncate mt-0.5">
            {track.waveReason}
          </p>
        )}
      </div>

      {/* Actions */}
      <div className="flex items-center gap-1 shrink-0">
        <span className="text-xs text-zinc-500 tabular-nums mr-1 hidden sm:inline">
          {formatMs(track.duration)}
        </span>

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onToggleLike(track);
          }}
          title={isLiked ? 'Убрать из «Мне нравится»' : 'Нравится (улучшит Мою волну)'}
          className={`p-2 rounded-xl transition-colors cursor-pointer ${
            isLiked
              ? 'text-orange-500 bg-orange-500/10'
              : 'text-zinc-400 hover:text-white hover:bg-white/10'
          }`}
        >
          <Heart className={`w-4 h-4 ${isLiked ? 'fill-orange-500' : ''}`} />
        </button>

        {onStartRadio && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onStartRadio(track);
            }}
            title="Запустить волну по этому треку"
            className="p-2 rounded-xl text-zinc-400 hover:text-orange-400 hover:bg-white/10 transition-colors cursor-pointer hidden sm:flex"
          >
            <Radio className="w-4 h-4" />
          </button>
        )}

        {onDislike && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onDislike(track);
            }}
            title="Не нравится (убрать из волны)"
            className="p-2 rounded-xl text-zinc-500 hover:text-rose-400 hover:bg-white/10 transition-colors cursor-pointer hidden sm:flex"
          >
            <ThumbsDown className="w-4 h-4" />
          </button>
        )}

        {onAddToPlaylist && playlists.length > 0 && (
          <div className="relative">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setMenuOpen((v) => !v);
              }}
              title="Добавить в плейлист"
              className="p-2 rounded-xl text-zinc-400 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
            >
              <ListPlus className="w-4 h-4" />
            </button>
            {menuOpen && (
              <>
                <div
                  className="fixed inset-0 z-30"
                  onClick={() => setMenuOpen(false)}
                />
                <div className="absolute right-0 top-10 z-40 w-48 rounded-xl bg-zinc-900 border border-white/10 shadow-2xl p-1.5">
                  <p className="px-2.5 py-1 text-[11px] font-medium text-zinc-400">
                    В плейлист:
                  </p>
                  {playlists.map((pl) => {
                    const exists = pl.tracks.some((t) => t.id === track.id);
                    return (
                      <button
                        key={pl.id}
                        type="button"
                        onClick={() => {
                          onAddToPlaylist(pl.id, track);
                          setMenuOpen(false);
                        }}
                        className="w-full flex items-center justify-between px-2.5 py-1.5 text-xs text-zinc-200 hover:bg-white/10 rounded-lg text-left cursor-pointer"
                      >
                        <span className="truncate">{pl.name}</span>
                        {exists && <Check className="w-3.5 h-3.5 text-orange-400 shrink-0" />}
                      </button>
                    );
                  })}
                </div>
              </>
            )}
          </div>
        )}

        {onRemove && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onRemove(track);
            }}
            title="Удалить из плейлиста"
            className="p-2 rounded-xl text-zinc-500 hover:text-rose-400 hover:bg-white/10 transition-colors cursor-pointer"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        )}
      </div>
    </div>
  );
}
