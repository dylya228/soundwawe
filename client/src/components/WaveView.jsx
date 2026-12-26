import React, { useState } from 'react';
import {
  Sparkles,
  RefreshCw,
  Heart,
  Clock,
  SlidersHorizontal,
  ChevronDown,
  ChevronUp,
  Download,
} from 'lucide-react';
import WaveOrb from './WaveOrb';
import TrackRow from './TrackRow';

const SOURCE_OPTIONS = [
  { id: 'balanced', label: 'Лайки + Недавние', desc: 'Идеальный баланс любимых и последних' },
  { id: 'likes', label: 'Больше по лайкам', desc: 'Опора на «Мне нравится»' },
  { id: 'recent', label: 'По последним', desc: 'Подстраивается под то, что слушали сейчас' },
  { id: 'discovery', label: 'Открытия', desc: 'Только новые похожие треки' },
];

const MOOD_OPTIONS = [
  { id: 'any', label: 'Любое' },
  { id: 'energetic', label: 'Бодрое' },
  { id: 'chill', label: 'Спокойное' },
  { id: 'night', label: 'Ночной вайб' },
  { id: 'focus', label: 'Фокус' },
  { id: 'workout', label: 'Тренировка' },
];

const FAMILIARITY_OPTIONS = [
  { id: 'mixed', label: 'Знакомое и новое' },
  { id: 'familiar', label: 'Больше знакомого' },
  { id: 'new', label: 'Больше нового' },
];

export default function WaveView({
  waveTracks,
  waveSeeds,
  waveSettings,
  waveStats,
  waveLoading,
  isWaveActive,
  currentTrack,
  isPlaying,
  likedSet,
  playlists,
  onStartOrToggleWave,
  onRefreshWave,
  onChangeSetting,
  onPlayTrackFromWave,
  onToggleLike,
  onDislike,
  onStartRadio,
  onAddToPlaylist,
  onOpenImport,
}) {
  const [showTuner, setShowTuner] = useState(true);

  const likesSeeds = waveSeeds.filter((s) => s.origin === 'like');
  const recentSeeds = waveSeeds.filter((s) => s.origin === 'recent');

  return (
    <div className="space-y-6 pb-8">
      {/* Hero Banner with WaveOrb */}
      <section className="relative overflow-hidden rounded-3xl border border-white/10 bg-gradient-to-br from-[#161324] via-[#111019] to-[#1a100c] p-5 sm:p-8">
        <div className="pointer-events-none absolute -top-24 -right-24 w-72 h-72 rounded-full bg-orange-500/15 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-24 -left-24 w-72 h-72 rounded-full bg-indigo-500/15 blur-3xl" />

        <div className="relative flex flex-col lg:flex-row items-center gap-6 lg:gap-10">
          <WaveOrb
            isPlaying={isWaveActive && isPlaying}
            isLoading={waveLoading}
            mood={waveSettings.mood}
            onToggle={onStartOrToggleWave}
            label={isWaveActive && isPlaying ? 'В эфире' : 'Моя волна'}
          />

          <div className="flex-1 text-center lg:text-left space-y-4 w-full">
            <div>
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-orange-500/15 border border-orange-500/25 text-orange-300 text-xs font-medium mb-3">
                <Sparkles className="w-3.5 h-3.5" />
                <span>Персональный поток SoundCloud</span>
              </div>
              <h1 className="text-2xl sm:text-4xl font-bold tracking-tight text-white">
                Моя волна
              </h1>
              <p className="text-sm text-zinc-400 mt-1.5 max-w-xl mx-auto lg:mx-0">
                Бесконечный микс, который собирается на основе ваших{' '}
                <span className="text-orange-300 font-medium">лайкнутых треков</span> и{' '}
                <span className="text-cyan-300 font-medium">последних прослушиваний</span> —
                синхронно для Windows и iPhone.
              </p>
            </div>

            {/* Active Seeds Pill Strip */}
            {waveSeeds.length > 0 ? (
              <div className="space-y-2">
                <p className="text-[11px] uppercase tracking-wider text-zinc-500 font-semibold">
                  Сейчас волна строится из ({likesSeeds.length} лайков + {recentSeeds.length} недавних):
                </p>
                <div className="flex flex-wrap justify-center lg:justify-start gap-2">
                  {likesSeeds.map((seed) => (
                    <span
                      key={`like-${seed.id}`}
                      className="inline-flex items-center gap-1.5 pl-1.5 pr-2.5 py-1 rounded-full bg-orange-500/12 border border-orange-500/25 text-xs text-orange-200 max-w-[210px]"
                    >
                      <Heart className="w-3 h-3 fill-orange-400 text-orange-400 shrink-0" />
                      <span className="truncate">{seed.title}</span>
                    </span>
                  ))}
                  {recentSeeds.map((seed) => (
                    <span
                      key={`recent-${seed.id}`}
                      className="inline-flex items-center gap-1.5 pl-1.5 pr-2.5 py-1 rounded-full bg-cyan-500/12 border border-cyan-500/25 text-xs text-cyan-200 max-w-[210px]"
                    >
                      <Clock className="w-3 h-3 text-cyan-400 shrink-0" />
                      <span className="truncate">{seed.title}</span>
                    </span>
                  ))}
                </div>
              </div>
            ) : (
              <div className="rounded-2xl bg-white/[0.04] border border-white/10 p-3.5 text-left flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
                <div className="text-xs text-zinc-300">
                  <strong className="text-white block mb-0.5">
                    Стартовый режим волны
                  </strong>
                  Лайкайте треки, слушайте через поиск или импортируйте ваши лайки с SoundCloud — волна сразу подстроится под ваш вкус!
                </div>
                <button
                  type="button"
                  onClick={onOpenImport}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-orange-500 hover:bg-orange-400 text-white text-xs font-semibold shrink-0 transition-colors cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  Импорт из SoundCloud
                </button>
              </div>
            )}

            {/* Quick actions */}
            <div className="flex flex-wrap items-center justify-center lg:justify-start gap-2.5 pt-1">
              <button
                type="button"
                onClick={onRefreshWave}
                disabled={waveLoading}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 border border-white/10 text-sm font-medium text-white transition-colors cursor-pointer disabled:opacity-50"
              >
                <RefreshCw className={`w-4 h-4 ${waveLoading ? 'animate-spin' : ''}`} />
                Обновить волну
              </button>

              <button
                type="button"
                onClick={() => setShowTuner((v) => !v)}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white/[0.05] hover:bg-white/10 border border-white/10 text-sm font-medium text-zinc-200 transition-colors cursor-pointer"
              >
                <SlidersHorizontal className="w-4 h-4 text-orange-400" />
                Настроить волну
                {showTuner ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
              </button>

              <div className="text-xs text-zinc-500 flex items-center gap-3 ml-1">
                <span className="inline-flex items-center gap-1">
                  <Heart className="w-3.5 h-3.5 text-orange-400" />
                  {waveStats?.likesCount ?? 0}
                </span>
                <span className="inline-flex items-center gap-1">
                  <Clock className="w-3.5 h-3.5 text-cyan-400" />
                  {waveStats?.recentCount ?? 0}
                </span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Wave Tuner Panel */}
      {showTuner && (
        <section className="rounded-3xl border border-white/10 bg-[#12121a]/80 p-4 sm:p-5 space-y-4">
          <div>
            <p className="text-xs font-semibold text-zinc-400 uppercase tracking-wider mb-2">
              Источник рекомендаций
            </p>
            <div className="flex flex-wrap gap-2">
              {SOURCE_OPTIONS.map((opt) => {
                const active = waveSettings.source === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onChangeSetting({ source: opt.id })}
                    title={opt.desc}
                    className={`px-3.5 py-2 rounded-xl text-xs sm:text-sm font-medium transition-all cursor-pointer ${
                      active
                        ? 'bg-orange-500 text-white shadow-[0_0_20px_rgba(255,85,0,0.35)]'
                        : 'bg-white/[0.05] text-zinc-300 hover:bg-white/10 border border-white/5'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <p className="text-xs font-semibold text-zinc-400 uppercase tracking-wider mb-2">
                Настроение
              </p>
              <div className="flex flex-wrap gap-2">
                {MOOD_OPTIONS.map((opt) => {
                  const active = waveSettings.mood === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => onChangeSetting({ mood: opt.id })}
                      className={`px-3 py-1.5 rounded-xl text-xs font-medium transition-all cursor-pointer ${
                        active
                          ? 'bg-white text-zinc-950 font-semibold'
                          : 'bg-white/[0.05] text-zinc-300 hover:bg-white/10'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <p className="text-xs font-semibold text-zinc-400 uppercase tracking-wider mb-2">
                Характер
              </p>
              <div className="flex flex-wrap gap-2">
                {FAMILIARITY_OPTIONS.map((opt) => {
                  const active = waveSettings.familiarity === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => onChangeSetting({ familiarity: opt.id })}
                      className={`px-3 py-1.5 rounded-xl text-xs font-medium transition-all cursor-pointer ${
                        active
                          ? 'bg-white text-zinc-950 font-semibold'
                          : 'bg-white/[0.05] text-zinc-300 hover:bg-white/10'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </section>
      )}

      {/* Generated Wave Tracklist */}
      <section className="space-y-3">
        <div className="flex items-center justify-between px-1">
          <h2 className="text-lg font-bold text-white">Далее в «Моей волне»</h2>
          <span className="text-xs text-zinc-500">
            {waveTracks.length > 0 ? `${waveTracks.length} треков` : ''}
          </span>
        </div>

        {waveLoading && waveTracks.length === 0 ? (
          <div className="space-y-2.5">
            {Array.from({ length: 6 }).map((_, i) => (
              <div
                key={i}
                className="h-16 rounded-2xl bg-white/[0.04] animate-pulse"
              />
            ))}
          </div>
        ) : (
          <div className="space-y-1">
            {waveTracks.map((track, idx) => (
              <TrackRow
                key={`${track.id}-${idx}`}
                index={idx}
                track={track}
                isCurrent={currentTrack?.id === track.id}
                isPlaying={isPlaying}
                isLiked={likedSet.has(track.id)}
                playlists={playlists}
                showReason
                onPlay={() => onPlayTrackFromWave(track, idx)}
                onToggleLike={onToggleLike}
                onDislike={onDislike}
                onStartRadio={onStartRadio}
                onAddToPlaylist={onAddToPlaylist}
              />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
