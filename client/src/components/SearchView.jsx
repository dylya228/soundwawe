import React, { useState } from 'react';
import { Search, Loader2, Sparkles, X } from 'lucide-react';
import { api } from '../api';
import TrackRow from './TrackRow';

const QUICK_VIBES = [
  'Phonk',
  'Lo-Fi Chill',
  'Synthwave',
  'UK Garage',
  'Hyperpop',
  'Russian Rap',
  'Deep House',
  'Drum and Bass',
  'Slowed Reverb',
  'Indie Dream Pop',
];

export default function SearchView({
  currentTrack,
  isPlaying,
  likedSet,
  playlists,
  onPlayFromList,
  onToggleLike,
  onDislike,
  onStartRadio,
  onAddToPlaylist,
}) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [searchedQuery, setSearchedQuery] = useState('');

  const runSearch = async (q) => {
    const clean = String(q || '').trim();
    if (!clean) return;
    setQuery(clean);
    setLoading(true);
    setError('');
    try {
      const data = await api.search(clean, 28);
      setResults(data.tracks || []);
      setSearchedQuery(clean);
    } catch (err) {
      setError(err.message || 'Ошибка поиска SoundCloud');
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    runSearch(query);
  };

  return (
    <div className="space-y-6 pb-8">
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold text-white">Поиск SoundCloud</h1>
        <p className="text-sm text-zinc-400 mt-1">
          Любые треки, ремиксы и артисты. Всё, что вы послушаете или лайкнете, сразу усилит «Мою волну».
        </p>
      </div>

      {/* Search Bar */}
      <form onSubmit={handleSubmit} className="relative">
        <Search className="w-5 h-5 text-zinc-400 absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Исполнитель, трек, ремикс или жанр…"
          className="w-full pl-12 pr-24 py-3.5 rounded-2xl bg-[#14141e] border border-white/10 focus:border-orange-500/60 focus:outline-none text-white placeholder-zinc-500 text-sm sm:text-base transition-colors"
        />
        {query && (
          <button
            type="button"
            onClick={() => setQuery('')}
            className="absolute right-20 top-1/2 -translate-y-1/2 p-1.5 text-zinc-400 hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        )}
        <button
          type="submit"
          disabled={loading}
          className="absolute right-2 top-1/2 -translate-y-1/2 px-4 py-2 rounded-xl bg-orange-500 hover:bg-orange-400 text-white text-xs sm:text-sm font-semibold transition-colors cursor-pointer disabled:opacity-50"
        >
          {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Найти'}
        </button>
      </form>

      {/* Quick Vibe Chips */}
      <div className="space-y-2">
        <div className="flex items-center gap-1.5 text-xs font-semibold text-zinc-400 uppercase tracking-wider">
          <Sparkles className="w-3.5 h-3.5 text-orange-400" />
          <span>Популярные вайбы SoundCloud</span>
        </div>
        <div className="flex flex-wrap gap-2">
          {QUICK_VIBES.map((vibe) => (
            <button
              key={vibe}
              type="button"
              onClick={() => runSearch(vibe)}
              className="px-3.5 py-2 rounded-xl bg-white/[0.05] hover:bg-orange-500/20 hover:text-orange-200 border border-white/5 hover:border-orange-500/30 text-xs sm:text-sm text-zinc-300 transition-colors cursor-pointer"
            >
              {vibe}
            </button>
          ))}
        </div>
      </div>

      {error && (
        <div className="rounded-2xl bg-rose-500/10 border border-rose-500/30 p-4 text-sm text-rose-300">
          {error}
        </div>
      )}

      {/* Results */}
      {loading ? (
        <div className="space-y-2.5">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="h-16 rounded-2xl bg-white/[0.04] animate-pulse" />
          ))}
        </div>
      ) : results.length > 0 ? (
        <div className="space-y-2">
          <p className="text-xs text-zinc-400 px-1">
            Результаты по запросу «{searchedQuery}»: {results.length}
          </p>
          <div className="space-y-1">
            {results.map((track, idx) => (
              <TrackRow
                key={track.id}
                index={idx}
                track={track}
                isCurrent={currentTrack?.id === track.id}
                isPlaying={isPlaying}
                isLiked={likedSet.has(track.id)}
                playlists={playlists}
                onPlay={() => onPlayFromList(results, idx, `Поиск: ${searchedQuery}`)}
                onToggleLike={onToggleLike}
                onDislike={onDislike}
                onStartRadio={onStartRadio}
                onAddToPlaylist={onAddToPlaylist}
              />
            ))}
          </div>
        </div>
      ) : searchedQuery ? (
        <div className="text-center py-12 text-zinc-500 text-sm">
          По запросу «{searchedQuery}» ничего не найдено. Попробуйте другой запрос.
        </div>
      ) : null}
    </div>
  );
}
