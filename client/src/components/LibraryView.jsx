import React, { useMemo, useState } from 'react';
import {
  Heart,
  Clock,
  ListMusic,
  RefreshCw,
  Plus,
  Trash2,
  CheckCircle2,
  Play,
  ArrowLeft,
  UserCheck,
  LogIn,
  ArrowUpDown,
} from 'lucide-react';
import TrackRow from './TrackRow';

export default function LibraryView({
  likes,
  history,
  playlists,
  account,
  syncingAccount,
  currentTrack,
  isPlaying,
  likedSet,
  initialSubTab = 'likes',
  onPlayFromList,
  onToggleLike,
  onDislike,
  onStartRadio,
  onAddToPlaylist,
  onRemoveFromPlaylist,
  onCreatePlaylist,
  onDeletePlaylist,
  onOpenAccountModal,
  onSyncAccount,
  onClearHistory,
}) {
  const [subTab, setSubTab] = useState(initialSubTab);
  const [selectedPlaylistId, setSelectedPlaylistId] = useState(null);
  const [newPlaylistName, setNewPlaylistName] = useState('');
  const [likesOrder, setLikesOrder] = useState('newest'); // 'newest' | 'oldest'
  const [historyOrder, setHistoryOrder] = useState('newest'); // 'newest' | 'oldest'

  const orderedLikes = useMemo(() => {
    const sorted = [...likes].sort((a, b) => (Number(b.likedAt) || 0) - (Number(a.likedAt) || 0));
    return likesOrder === 'oldest' ? sorted.reverse() : sorted;
  }, [likes, likesOrder]);

  const orderedHistory = useMemo(() => {
    const sorted = [...history].sort((a, b) => (Number(b.playedAt) || 0) - (Number(a.playedAt) || 0));
    return historyOrder === 'oldest' ? sorted.reverse() : sorted;
  }, [history, historyOrder]);

  const selectedPlaylist = playlists.find((p) => p.id === selectedPlaylistId) || null;

  const handleCreatePlaylist = async (e) => {
    e.preventDefault();
    if (!newPlaylistName.trim()) return;
    await onCreatePlaylist(newPlaylistName.trim());
    setNewPlaylistName('');
  };

  return (
    <div className="space-y-6 pb-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-white">Медиатека</h1>
          <p className="text-sm text-zinc-400 mt-1">
            Лайки, плейлисты и история синхронизируются с аккаунтом SoundCloud и между Windows и iPhone.
          </p>
        </div>
      </div>

      {/* SoundCloud Account Sync Banner */}
      <section className="rounded-3xl border border-orange-500/20 bg-gradient-to-r from-orange-500/12 via-[#15131f] to-[#12121a] p-4 sm:p-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        {account ? (
          <>
            <div className="flex items-center gap-3.5 min-w-0">
              <div className="w-12 h-12 rounded-2xl overflow-hidden bg-zinc-800 shrink-0 border border-white/10 flex items-center justify-center">
                {account.avatarUrl ? (
                  <img src={account.avatarUrl} alt={account.username} className="w-full h-full object-cover" />
                ) : (
                  <UserCheck className="w-5 h-5 text-orange-400" />
                )}
              </div>
              <div className="min-w-0">
                <p className="text-sm sm:text-base font-bold text-white flex items-center gap-1.5 truncate">
                  <span>{account.username}</span>
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                </p>
                <p className="text-xs text-zinc-400 mt-0.5">
                  {account.hasOAuth
                    ? 'Полная 2-сторонняя синхронизация с SoundCloud активна'
                    : 'Профиль SoundCloud подключён — лайки и плейлисты синхронизируются'}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0 w-full sm:w-auto">
              <button
                type="button"
                onClick={onSyncAccount}
                disabled={syncingAccount}
                className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-orange-500 hover:bg-orange-400 text-white text-xs sm:text-sm font-semibold transition-colors cursor-pointer disabled:opacity-50"
              >
                <RefreshCw className={`w-4 h-4 ${syncingAccount ? 'animate-spin' : ''}`} />
                Синхронизировать
              </button>
              <button
                type="button"
                onClick={onOpenAccountModal}
                className="px-3.5 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 text-zinc-200 text-xs sm:text-sm font-medium transition-colors cursor-pointer"
              >
                Настроить
              </button>
            </div>
          </>
        ) : (
          <>
            <div>
              <h2 className="text-sm sm:text-base font-semibold text-white">
                Подключите аккаунт SoundCloud
              </h2>
              <p className="text-xs text-zinc-400 mt-0.5">
                Автоматически подтянем ваши лайки, плейлисты и историю прослушиваний — «Моя волна» сразу начнёт играть вашу музыку.
              </p>
            </div>
            <button
              type="button"
              onClick={onOpenAccountModal}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-orange-500 hover:bg-orange-400 text-white text-sm font-semibold transition-colors cursor-pointer shrink-0"
            >
              <LogIn className="w-4 h-4" />
              Войти / Синхронизировать
            </button>
          </>
        )}
      </section>

      {/* Tabs */}
      <div className="flex items-center gap-2 border-b border-white/10 pb-3 overflow-x-auto">
        <button
          type="button"
          onClick={() => {
            setSubTab('likes');
            setSelectedPlaylistId(null);
          }}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-medium transition-colors cursor-pointer shrink-0 ${
            subTab === 'likes'
              ? 'bg-orange-500 text-white'
              : 'bg-white/[0.05] text-zinc-300 hover:bg-white/10'
          }`}
        >
          <Heart className="w-4 h-4" />
          Мне нравится ({likes.length} / 200)
        </button>

        <button
          type="button"
          onClick={() => {
            setSubTab('history');
            setSelectedPlaylistId(null);
          }}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-medium transition-colors cursor-pointer shrink-0 ${
            subTab === 'history'
              ? 'bg-cyan-500 text-zinc-950 font-semibold'
              : 'bg-white/[0.05] text-zinc-300 hover:bg-white/10'
          }`}
        >
          <Clock className="w-4 h-4" />
          Недавние ({history.length} / 75)
        </button>

        <button
          type="button"
          onClick={() => setSubTab('playlists')}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-medium transition-colors cursor-pointer shrink-0 ${
            subTab === 'playlists'
              ? 'bg-white text-zinc-950 font-semibold'
              : 'bg-white/[0.05] text-zinc-300 hover:bg-white/10'
          }`}
        >
          <ListMusic className="w-4 h-4" />
          Плейлисты ({playlists.length})
        </button>
      </div>

      {/* Likes Tab */}
      {subTab === 'likes' && (
        <div className="space-y-3">
          {orderedLikes.length > 0 && (
            <div className="flex items-center justify-between px-1">
              <p className="text-xs text-zinc-400">
                Порядок: {likesOrder === 'newest' ? 'от последнего лайка к первому' : 'от первого лайка к последнему'}
              </p>
              <button
                type="button"
                onClick={() => setLikesOrder((o) => (o === 'newest' ? 'oldest' : 'newest'))}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/[0.06] hover:bg-white/10 text-xs text-zinc-200 transition-colors cursor-pointer"
              >
                <ArrowUpDown className="w-3.5 h-3.5 text-orange-400" />
                {likesOrder === 'newest' ? 'Сначала новые' : 'Сначала первые'}
              </button>
            </div>
          )}

          {orderedLikes.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-white/10 p-10 text-center text-zinc-500 text-sm">
              Пока нет лайкнутых треков. Подключите аккаунт SoundCloud выше или нажимайте сердечко на треках!
            </div>
          ) : (
            <div className="space-y-1">
              {orderedLikes.map((track, idx) => (
                <TrackRow
                  key={track.id}
                  index={idx}
                  track={track}
                  isCurrent={currentTrack?.id === track.id}
                  isPlaying={isPlaying}
                  isLiked={likedSet.has(track.id)}
                  playlists={playlists}
                  onPlay={() => onPlayFromList(orderedLikes, idx, 'Мне нравится')}
                  onToggleLike={onToggleLike}
                  onDislike={onDislike}
                  onStartRadio={onStartRadio}
                  onAddToPlaylist={onAddToPlaylist}
                />
              ))}
            </div>
          )}
        </div>
      )}

      {/* History Tab */}
      {subTab === 'history' && (
        <div className="space-y-3">
          {orderedHistory.length > 0 && (
            <div className="flex items-center justify-between gap-2 px-1 flex-wrap">
              <p className="text-xs text-zinc-400">
                Порядок: {historyOrder === 'newest' ? 'от последнего прослушанного к первому' : 'от первого к последнему'}
              </p>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setHistoryOrder((o) => (o === 'newest' ? 'oldest' : 'newest'))}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/[0.06] hover:bg-white/10 text-xs text-zinc-200 transition-colors cursor-pointer"
                >
                  <ArrowUpDown className="w-3.5 h-3.5 text-cyan-400" />
                  {historyOrder === 'newest' ? 'Сначала новые' : 'Сначала первые'}
                </button>
                <button
                  type="button"
                  onClick={onClearHistory}
                  className="text-xs text-zinc-500 hover:text-rose-400 transition-colors cursor-pointer px-2 py-1"
                >
                  Очистить
                </button>
              </div>
            </div>
          )}

          {orderedHistory.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-white/10 p-10 text-center text-zinc-500 text-sm">
              История прослушиваний пока пуста. Включите любой трек или войдите в аккаунт SoundCloud.
            </div>
          ) : (
            <div className="space-y-1">
              {orderedHistory.map((track, idx) => (
                <TrackRow
                  key={`${track.id}-${idx}`}
                  index={idx}
                  track={track}
                  isCurrent={currentTrack?.id === track.id}
                  isPlaying={isPlaying}
                  isLiked={likedSet.has(track.id)}
                  playlists={playlists}
                  onPlay={() => onPlayFromList(orderedHistory, idx, 'Недавние')}
                  onToggleLike={onToggleLike}
                  onDislike={onDislike}
                  onStartRadio={onStartRadio}
                  onAddToPlaylist={onAddToPlaylist}
                />
              ))}
            </div>
          )}
        </div>
      )}

      {/* Playlists Tab */}
      {subTab === 'playlists' && (
        <div className="space-y-4">
          {!selectedPlaylist ? (
            <>
              <form onSubmit={handleCreatePlaylist} className="flex gap-2">
                <input
                  type="text"
                  value={newPlaylistName}
                  onChange={(e) => setNewPlaylistName(e.target.value)}
                  placeholder="Название нового плейлиста…"
                  className="flex-1 px-4 py-2.5 rounded-xl bg-[#14141e] border border-white/10 focus:border-orange-500/60 focus:outline-none text-sm text-white placeholder-zinc-500"
                />
                <button
                  type="submit"
                  disabled={!newPlaylistName.trim()}
                  className="px-4 py-2.5 rounded-xl bg-white text-zinc-950 hover:bg-zinc-200 text-sm font-semibold transition-colors cursor-pointer disabled:opacity-40 inline-flex items-center gap-1.5"
                >
                  <Plus className="w-4 h-4" />
                  Создать
                </button>
              </form>

              {playlists.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-white/10 p-10 text-center text-zinc-500 text-sm">
                  Создайте свой плейлист или подключите аккаунт SoundCloud, чтобы подтянуть ваши плейлисты автоматически.
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {playlists.map((pl) => (
                    <div
                      key={pl.id}
                      onClick={() => setSelectedPlaylistId(pl.id)}
                      className="group rounded-2xl border border-white/10 bg-[#13131d] hover:bg-[#191926] p-4 flex items-center gap-3.5 cursor-pointer transition-colors"
                    >
                      <div className="w-14 h-14 rounded-xl bg-gradient-to-br from-orange-500/30 to-indigo-500/30 overflow-hidden shrink-0 flex items-center justify-center">
                        {pl.artwork || pl.tracks[0]?.artwork ? (
                          <img
                            src={pl.artwork || pl.tracks[0].artwork}
                            alt={pl.name}
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <ListMusic className="w-6 h-6 text-orange-300" />
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="font-semibold text-white truncate">{pl.name}</p>
                        <div className="flex items-center gap-2 mt-0.5">
                          <span className="text-xs text-zinc-400">
                            {pl.tracks.length} треков
                          </span>
                          {pl.syncedFromSC && (
                            <span className="text-[10px] px-1.5 py-0.5 rounded bg-orange-500/15 text-orange-300">
                              SoundCloud
                            </span>
                          )}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onDeletePlaylist(pl.id);
                        }}
                        className="p-2 rounded-lg text-zinc-500 hover:text-rose-400 hover:bg-white/10 opacity-100 sm:opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer"
                        title="Удалить плейлист"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </>
          ) : (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => setSelectedPlaylistId(null)}
                  className="inline-flex items-center gap-1.5 text-sm text-zinc-400 hover:text-white cursor-pointer"
                >
                  <ArrowLeft className="w-4 h-4" />
                  Все плейлисты
                </button>
                {selectedPlaylist.tracks.length > 0 && (
                  <button
                    type="button"
                    onClick={() =>
                      onPlayFromList(selectedPlaylist.tracks, 0, selectedPlaylist.name)
                    }
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-orange-500 hover:bg-orange-400 text-white text-xs font-semibold cursor-pointer"
                  >
                    <Play className="w-3.5 h-3.5 fill-white" />
                    Слушать всё
                  </button>
                )}
              </div>

              <h2 className="text-xl font-bold text-white">{selectedPlaylist.name}</h2>

              {selectedPlaylist.tracks.length === 0 ? (
                <p className="text-sm text-zinc-500 py-6">
                  Плейлист пуст. Нажмите кнопку «+» рядом с любым треком, чтобы добавить его сюда.
                </p>
              ) : (
                <div className="space-y-1">
                  {selectedPlaylist.tracks.map((track, idx) => (
                    <TrackRow
                      key={track.id}
                      index={idx}
                      track={track}
                      isCurrent={currentTrack?.id === track.id}
                      isPlaying={isPlaying}
                      isLiked={likedSet.has(track.id)}
                      playlists={playlists}
                      onPlay={() =>
                        onPlayFromList(selectedPlaylist.tracks, idx, selectedPlaylist.name)
                      }
                      onToggleLike={onToggleLike}
                      onStartRadio={onStartRadio}
                      onRemove={() => onRemoveFromPlaylist(selectedPlaylist.id, track.id)}
                    />
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
