import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Hls from 'hls.js';
import {
  Sparkles,
  Search,
  Library,
  Smartphone,
  Heart,
  Clock,
  ListMusic,
  Waves,
  User,
  RefreshCw,
  LogIn,
} from 'lucide-react';
import { api, resolveApiUrl } from './api';
import WaveView from './components/WaveView';
import SearchView from './components/SearchView';
import LibraryView from './components/LibraryView';
import ConnectIOSView from './components/ConnectIOSView';
import PlayerBar from './components/PlayerBar';
import MobilePlayer from './components/MobilePlayer';
import AccountModal from './components/AccountModal';

export default function App() {
  const [tab, setTab] = useState('wave');
  const [librarySubTab, setLibrarySubTab] = useState('likes');
  const [accountModalOpen, setAccountModalOpen] = useState(false);
  const [syncingAccount, setSyncingAccount] = useState(false);

  // Persisted library synced with server (Windows <-> iPhone <-> SoundCloud)
  const [likes, setLikes] = useState([]);
  const [history, setHistory] = useState([]);
  const [playlists, setPlaylists] = useState([]);
  const [account, setAccount] = useState(null);
  const [waveSettings, setWaveSettings] = useState({
    source: 'balanced',
    mood: 'any',
    familiarity: 'mixed',
  });

  // My Wave state
  const [waveTracks, setWaveTracks] = useState([]);
  const [waveSeeds, setWaveSeeds] = useState([]);
  const [waveStats, setWaveStats] = useState({ likesCount: 0, recentCount: 0, coldStart: true });
  const [waveLoading, setWaveLoading] = useState(false);

  // Playback Queue state
  const [queue, setQueue] = useState([]);
  const [queueIndex, setQueueIndex] = useState(-1);
  const [queueMode, setQueueMode] = useState('wave');
  const [queueLabel, setQueueLabel] = useState('Моя волна');
  const [queueOpen, setQueueOpen] = useState(false);

  // Audio player state
  const [isPlaying, setIsPlaying] = useState(false);
  const [isBuffering, setIsBuffering] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [peaks, setPeaks] = useState([]);
  const [volume, setVolume] = useState(() => {
    const saved = Number(localStorage.getItem('sw_volume'));
    return Number.isFinite(saved) && saved >= 0 && saved <= 1 ? saved : 0.85;
  });
  const [muted, setMuted] = useState(false);
  const [toast, setToast] = useState('');

  const audioRef = useRef(null);
  const hlsRef = useRef(null);
  const recordedStartForTrackRef = useRef(null);
  const recordedCompleteForTrackRef = useRef(null);
  const refillingWaveRef = useRef(false);
  const shouldAutoPlayRef = useRef(false);
  const waveSeenIdsRef = useRef(new Set());

  const currentTrack = queueIndex >= 0 ? queue[queueIndex] || null : null;
  const likedSet = useMemo(() => new Set(likes.map((t) => t.id)), [likes]);

  const showToast = useCallback((msg) => {
    setToast(msg);
    setTimeout(() => {
      setToast((prev) => (prev === msg ? '' : prev));
    }, 3400);
  }, []);

  const applyLibraryPayload = useCallback((lib) => {
    if (!lib) return;
    setLikes(lib.likes || []);
    setHistory(lib.history || []);
    setPlaylists(lib.playlists || []);
    setAccount(lib.account || null);
    if (lib.waveSettings) setWaveSettings(lib.waveSettings);
  }, []);

  const syncLibrary = useCallback(async () => {
    try {
      const lib = await api.getLibrary();
      applyLibraryPayload(lib);
      return lib;
    } catch {
      return null;
    }
  }, [applyLibraryPayload]);

  const fetchWave = useCallback(
    async ({ append = false, overrideSettings = null, autoPlayFirst = false } = {}) => {
      if (append && refillingWaveRef.current) return;
      if (append) refillingWaveRef.current = true;
      else setWaveLoading(true);

      try {
        const excludeSet = new Set(waveSeenIdsRef.current);
        queue.forEach((t) => excludeSet.add(t.id));
        if (currentTrack?.id) excludeSet.add(currentTrack.id);
        const excludeIds = [...excludeSet].slice(-300);

        const data = await api.generateWave({
          excludeIds,
          limit: 25,
          settings: overrideSettings,
        });

        // Client-side ironclad dedupe so no duplicate track ever enters the queue
        const rawFresh = data.tracks || [];
        const batchSeen = new Set();
        const fresh = rawFresh.filter((t) => {
          if (!t?.id || batchSeen.has(t.id)) return false;
          if (append && (excludeSet.has(t.id) || waveSeenIdsRef.current.has(t.id))) return false;
          batchSeen.add(t.id);
          return true;
        });

        fresh.forEach((t) => waveSeenIdsRef.current.add(t.id));
        if (waveSeenIdsRef.current.size > 400) {
          waveSeenIdsRef.current = new Set([...waveSeenIdsRef.current].slice(-300));
        }

        setWaveSeeds(data.seeds || []);
        setWaveStats(data.stats || {});

        if (append) {
          setWaveTracks((prev) => {
            const existing = new Set(prev.map((x) => x.id));
            return [...prev, ...fresh.filter((x) => !existing.has(x.id))];
          });
          setQueue((prev) => {
            const existing = new Set(prev.map((x) => x.id));
            return [...prev, ...fresh.filter((x) => !existing.has(x.id))];
          });
        } else {
          setWaveTracks(fresh);
          if (autoPlayFirst && fresh.length > 0) {
            shouldAutoPlayRef.current = true;
            setQueue(fresh);
            setQueueMode('wave');
            setQueueLabel('Моя волна');
            setQueueIndex(0);
          }
        }
      } catch (err) {
        showToast(err.message || 'Не удалось загрузить Мою волну');
      } finally {
        setWaveLoading(false);
        refillingWaveRef.current = false;
      }
    },
    [queue, currentTrack, showToast]
  );

  // Initial load + cross-device focus sync
  useEffect(() => {
    (async () => {
      await syncLibrary();
      await fetchWave({ append: false });
    })();

    const onFocus = () => {
      syncLibrary();
    };
    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') syncLibrary();
    };
    window.addEventListener('focus', onFocus);
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      window.removeEventListener('focus', onFocus);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Load audio stream & waveform whenever currentTrack changes
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio || !currentTrack) return;

    let cancelled = false;
    recordedStartForTrackRef.current = null;
    recordedCompleteForTrackRef.current = null;
    setCurrentTime(0);
    setDuration((currentTrack.duration || 0) / 1000);
    setIsBuffering(true);

    if (hlsRef.current) {
      hlsRef.current.destroy();
      hlsRef.current = null;
    }
    audio.pause();
    audio.removeAttribute('src');
    audio.load();

    api
      .getWaveform(currentTrack.id, currentTrack.waveformUrl)
      .then((res) => {
        if (!cancelled) setPeaks(res.peaks || []);
      })
      .catch(() => {
        if (!cancelled) setPeaks([]);
      });

    (async () => {
      try {
        const info = await api.getStreamInfo(currentTrack.id);
        if (cancelled) return;
        const streamUrl = resolveApiUrl(info.url);

        const attemptPlay = async () => {
          if (!shouldAutoPlayRef.current) return;
          try {
            await audio.play();
          } catch {
            setIsPlaying(false);
          }
        };

        if (info.type === 'hls') {
          if (audio.canPlayType('application/vnd.apple.mpegurl')) {
            audio.src = streamUrl;
            audio.load();
            await attemptPlay();
          } else if (Hls.isSupported()) {
            const hls = new Hls({
              enableWorker: true,
              lowLatencyMode: false,
              maxBufferLength: 30,
            });
            hlsRef.current = hls;
            hls.loadSource(streamUrl);
            hls.attachMedia(audio);
            hls.on(Hls.Events.MANIFEST_PARSED, () => {
              if (!cancelled) attemptPlay();
            });
            hls.on(Hls.Events.ERROR, (_evt, data) => {
              if (data.fatal && !cancelled) {
                hls.destroy();
                hlsRef.current = null;
                setIsBuffering(false);
                showToast(`Не удалось воспроизвести «${currentTrack.title}», переключаю дальше`);
                setTimeout(() => {
                  setQueueIndex((idx) => (idx + 1 < queue.length ? idx + 1 : idx));
                }, 700);
              }
            });
          } else {
            audio.src = streamUrl;
            await attemptPlay();
          }
        } else {
          audio.src = streamUrl;
          audio.load();
          await attemptPlay();
        }
      } catch (err) {
        if (!cancelled) {
          setIsBuffering(false);
          showToast(err.message || 'Ошибка загрузки трека');
        }
      }
    })();

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentTrack?.id]);

  // Sync volume
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.volume = muted ? 0 : volume;
    localStorage.setItem('sw_volume', String(volume));
  }, [volume, muted]);

  // Auto-refill infinite "Моя волна"
  useEffect(() => {
    if (queueMode === 'wave' && queueIndex >= 0 && queue.length - queueIndex <= 5) {
      fetchWave({ append: true });
    }
  }, [queueMode, queueIndex, queue.length, fetchWave]);

  const handleNext = useCallback(
    (fromEnded = false) => {
      if (queue.length === 0) return;

      if (!fromEnded && currentTrack && currentTime > 1 && currentTime < 15) {
        api
          .recordPlay(currentTrack, {
            skipped: true,
            listenedMs: Math.round(currentTime * 1000),
          })
          .then((res) => setHistory(res.history || []))
          .catch(() => {});
      }

      if (queueIndex + 1 < queue.length) {
        shouldAutoPlayRef.current = true;
        setQueueIndex((i) => i + 1);
      } else if (queueMode === 'wave') {
        fetchWave({ append: true }).then(() => {
          shouldAutoPlayRef.current = true;
          setQueueIndex((i) => i + 1);
        });
      }
    },
    [queue.length, queueIndex, queueMode, currentTrack, currentTime, fetchWave]
  );

  const handlePrev = useCallback(() => {
    const audio = audioRef.current;
    if (audio && audio.currentTime > 4) {
      audio.currentTime = 0;
      return;
    }
    if (queueIndex > 0) {
      shouldAutoPlayRef.current = true;
      setQueueIndex((i) => i - 1);
    }
  }, [queueIndex]);

  const handleTogglePlay = useCallback(() => {
    const audio = audioRef.current;
    if (!audio) return;
    if (!currentTrack) {
      if (waveTracks.length > 0) {
        shouldAutoPlayRef.current = true;
        setQueue(waveTracks);
        setQueueMode('wave');
        setQueueLabel('Моя волна');
        setQueueIndex(0);
      } else {
        fetchWave({ autoPlayFirst: true });
      }
      return;
    }

    if (audio.paused) {
      shouldAutoPlayRef.current = true;
      audio.play().catch(() => {});
    } else {
      audio.pause();
    }
  }, [currentTrack, waveTracks, fetchWave]);

  const handleSeekRatio = useCallback(
    (ratio) => {
      const audio = audioRef.current;
      if (!audio) return;
      const targetDur = Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : duration;
      if (targetDur > 0) {
        audio.currentTime = ratio * targetDur;
        setCurrentTime(audio.currentTime);
      }
    },
    [duration]
  );

  // Media Session API
  useEffect(() => {
    if (!('mediaSession' in navigator) || !currentTrack) return;
    try {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: currentTrack.title,
        artist: currentTrack.artist,
        album: queueLabel || 'SoundWave • Моя волна',
        artwork: currentTrack.artwork
          ? [{ src: currentTrack.artwork, sizes: '500x500', type: 'image/jpeg' }]
          : [{ src: '/icon-512.png', sizes: '512x512', type: 'image/png' }],
      });
      navigator.mediaSession.setActionHandler('play', () => audioRef.current?.play());
      navigator.mediaSession.setActionHandler('pause', () => audioRef.current?.pause());
      navigator.mediaSession.setActionHandler('previoustrack', handlePrev);
      navigator.mediaSession.setActionHandler('nexttrack', () => handleNext(false));
      navigator.mediaSession.setActionHandler('seekto', (details) => {
        if (audioRef.current && Number.isFinite(details.seekTime)) {
          audioRef.current.currentTime = details.seekTime;
        }
      });
    } catch {
      // ignore
    }
  }, [currentTrack, queueLabel, handlePrev, handleNext]);

  // Keyboard shortcuts (Space, L for Like, ArrowUp/Down for Volume, M for Mute)
  useEffect(() => {
    const onKeyDown = (e) => {
      const tag = e.target?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea') return;
      if (e.code === 'Space') {
        e.preventDefault();
        handleTogglePlay();
      } else if (e.key === 'l' || e.key === 'L' || e.key === 'д' || e.key === 'Д') {
        if (currentTrack) handleToggleLike(currentTrack);
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setMuted(false);
        setVolume((v) => Math.min(1, Math.round((v + 0.05) * 100) / 100));
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        setVolume((v) => Math.max(0, Math.round((v - 0.05) * 100) / 100));
      } else if (e.key === 'm' || e.key === 'M' || e.key === 'ь' || e.key === 'Ь') {
        setMuted((m) => !m);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [handleTogglePlay, currentTrack]);

  // Account Sync Handlers
  const handleDesktopOAuthLogin = async () => {
    const desktopRes = await window.soundwaveDesktop.openSoundCloudLogin();
    if (!desktopRes || desktopRes.cancelled) return { cancelled: true };
    if (!desktopRes.oauthToken) {
      throw new Error(desktopRes.error || 'Не удалось получить сессию входа SoundCloud');
    }
    const synced = await api.connectOAuthAccount(desktopRes.oauthToken);
    applyLibraryPayload(synced.library);
    await fetchWave({ append: false });
    showToast(`Синхронизирован аккаунт @${synced.account?.username}`);
    return synced;
  };

  const handleConnectPublicAccount = async (profile) => {
    const synced = await api.connectPublicAccount(profile);
    applyLibraryPayload(synced.library);
    await fetchWave({ append: false });
    showToast(`Профиль @${synced.account?.username} синхронизирован!`);
    return synced;
  };

  const handleConnectOAuthToken = async (token) => {
    const synced = await api.connectOAuthAccount(token);
    applyLibraryPayload(synced.library);
    await fetchWave({ append: false });
    showToast(`Аккаунт @${synced.account?.username} синхронизирован!`);
    return synced;
  };

  const handleSyncAccountNow = async () => {
    setSyncingAccount(true);
    try {
      const synced = await api.syncAccount();
      applyLibraryPayload(synced.library);
      await fetchWave({ append: false });
      showToast(
        `SoundCloud обновлён: +${synced.stats?.likesAdded ?? 0} лайков, плейлистов: ${synced.stats?.playlistsSynced ?? 0}`
      );
      return synced;
    } catch (err) {
      showToast(err.message || 'Ошибка синхронизации SoundCloud');
      throw err;
    } finally {
      setSyncingAccount(false);
    }
  };

  const handleDisconnectAccount = async () => {
    await api.disconnectAccount();
    await window.soundwaveDesktop?.clearSoundCloudSession?.();
    setAccount(null);
    showToast('Аккаунт SoundCloud отключён');
  };

  // Playback & Library Actions
  const handleStartOrToggleWave = () => {
    if (queueMode === 'wave' && currentTrack) {
      handleTogglePlay();
      return;
    }
    if (waveTracks.length > 0) {
      shouldAutoPlayRef.current = true;
      setQueue(waveTracks);
      setQueueMode('wave');
      setQueueLabel('Моя волна');
      setQueueIndex(0);
    } else {
      fetchWave({ autoPlayFirst: true });
    }
  };

  const handlePlayTrackFromWave = (_track, idx) => {
    if (queueMode === 'wave' && queue[idx]?.id === waveTracks[idx]?.id && queueIndex === idx) {
      handleTogglePlay();
      return;
    }
    shouldAutoPlayRef.current = true;
    setQueue(waveTracks);
    setQueueMode('wave');
    setQueueLabel('Моя волна');
    setQueueIndex(idx);
  };

  const handlePlayFromList = (list, idx, label) => {
    if (currentTrack?.id === list[idx]?.id) {
      handleTogglePlay();
      return;
    }
    shouldAutoPlayRef.current = true;
    setQueue(list);
    setQueueMode('list');
    setQueueLabel(label);
    setQueueIndex(idx);
  };

  const handleToggleLike = async (track) => {
    try {
      const res = await api.toggleLike(track);
      setLikes(res.likes || []);
      setWaveStats((s) => ({ ...s, likesCount: (res.likes || []).length }));
      if (res.liked) {
        showToast(
          res.syncedToSoundCloud
            ? 'Лайк сохранён и отправлен в ваш SoundCloud!'
            : 'Добавлено в «Мне нравится» — учтём в Моей волне!'
        );
      } else {
        showToast(res.syncedToSoundCloud ? 'Лайк убран и в SoundCloud' : 'Убрано из лайков');
      }
    } catch (err) {
      showToast(err.message);
    }
  };

  const handleDislike = async (track) => {
    try {
      const res = await api.dislikeTrack(track);
      setLikes(res.likes || []);
      setWaveTracks((prev) => prev.filter((t) => t.id !== track.id));
      showToast('Трек скрыт — Моя волна учтёт это');

      if (currentTrack?.id === track.id) {
        handleNext(true);
      } else {
        setQueue((prev) => prev.filter((t) => t.id !== track.id));
      }
    } catch (err) {
      showToast(err.message);
    }
  };

  const handleChangeWaveSetting = async (patch) => {
    const next = { ...waveSettings, ...patch };
    setWaveSettings(next);
    try {
      await api.updateWaveSettings(next);
      await fetchWave({
        append: false,
        overrideSettings: next,
        autoPlayFirst: queueMode === 'wave' && isPlaying,
      });
    } catch (err) {
      showToast(err.message);
    }
  };

  const handleStartRadio = async (track) => {
    showToast(`Запускаю волну по «${track.title}»…`);
    try {
      const res = await api.generateTrackRadio(track.id);
      const radioList = [track, ...(res.tracks || [])];
      shouldAutoPlayRef.current = true;
      setQueue(radioList);
      setQueueMode('radio');
      setQueueLabel(`Волна по: ${track.title}`);
      setQueueIndex(0);
    } catch (err) {
      showToast(err.message || 'Не удалось запустить радио по треку');
    }
  };

  const handleCreatePlaylist = async (name) => {
    const res = await api.createPlaylist(name);
    setPlaylists(res.playlists || []);
    showToast(`Плейлист «${name}» создан`);
  };

  const handleDeletePlaylist = async (id) => {
    const res = await api.deletePlaylist(id);
    setPlaylists(res.playlists || []);
  };

  const handleAddToPlaylist = async (playlistId, track) => {
    const res = await api.addTrackToPlaylist(playlistId, track);
    setPlaylists(res.playlists || []);
    showToast(`Добавлено в «${res.playlist?.name || 'плейлист'}»`);
  };

  const handleRemoveFromPlaylist = async (playlistId, trackId) => {
    const res = await api.removeTrackFromPlaylist(playlistId, trackId);
    setPlaylists(res.playlists || []);
  };

  const handleClearHistory = async () => {
    await api.clearHistory();
    setHistory([]);
    showToast('История прослушиваний очищена');
  };

  const handleAudioTimeUpdate = () => {
    const audio = audioRef.current;
    if (!audio || !currentTrack) return;
    const t = audio.currentTime;
    const d = Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : duration;
    setCurrentTime(t);
    if (d > 0 && d !== duration) setDuration(d);

    if (t >= 3 && recordedStartForTrackRef.current !== currentTrack.id) {
      recordedStartForTrackRef.current = currentTrack.id;
      api
        .recordPlay(currentTrack, { listenedMs: Math.round(t * 1000) })
        .then((res) => {
          setHistory(res.history || []);
          setWaveStats((s) => ({ ...s, recentCount: (res.history || []).length }));
        })
        .catch(() => {});
    }

    if (d > 20 && t / d > 0.65 && recordedCompleteForTrackRef.current !== currentTrack.id) {
      recordedCompleteForTrackRef.current = currentTrack.id;
      api
        .recordPlay(currentTrack, { completed: true, listenedMs: Math.round(t * 1000) })
        .then((res) => setHistory(res.history || []))
        .catch(() => {});
    }
  };

  const navItems = [
    { id: 'wave', label: 'Моя волна', shortLabel: 'Волна', icon: Sparkles },
    { id: 'search', label: 'Поиск', shortLabel: 'Поиск', icon: Search },
    { id: 'library', label: 'Медиатека', shortLabel: 'Медиатека', icon: Library },
    { id: 'ios', label: 'iPhone / iOS', shortLabel: 'iPhone', icon: Smartphone },
  ];

  return (
    <div className="min-h-full flex bg-[#09090d] text-zinc-100">
      <audio
        ref={audioRef}
        playsInline
        preload="auto"
        onPlay={() => {
          setIsPlaying(true);
          setIsBuffering(false);
        }}
        onPause={() => setIsPlaying(false)}
        onWaiting={() => setIsBuffering(true)}
        onCanPlay={() => setIsBuffering(false)}
        onTimeUpdate={handleAudioTimeUpdate}
        onEnded={() => handleNext(true)}
      />

      {/* Desktop Left Sidebar */}
      <aside className="hidden md:flex flex-col w-64 shrink-0 border-r border-white/[0.08] bg-[#0c0c12] p-4 fixed top-0 bottom-0 left-0 z-20">
        <div className="flex items-center gap-2.5 px-2.5 py-2 mb-5">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-orange-500 to-rose-600 flex items-center justify-center shadow-[0_0_24px_rgba(255,85,0,0.4)]">
            <Waves className="w-5 h-5 text-white" />
          </div>
          <div>
            <p className="font-bold text-base tracking-tight text-white leading-none">
              SoundWave
            </p>
            <p className="text-[11px] text-zinc-500 mt-0.5">SoundCloud • Моя волна</p>
          </div>
        </div>

        {/* SoundCloud Account Widget in Sidebar */}
        <div className="mb-5">
          {account ? (
            <div className="rounded-2xl bg-white/[0.04] border border-white/10 p-2.5 flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => setAccountModalOpen(true)}
                className="flex items-center gap-2.5 min-w-0 flex-1 text-left cursor-pointer"
              >
                <div className="w-9 h-9 rounded-xl overflow-hidden bg-zinc-800 shrink-0 flex items-center justify-center">
                  {account.avatarUrl ? (
                    <img src={account.avatarUrl} alt="" className="w-full h-full object-cover" />
                  ) : (
                    <User className="w-4 h-4 text-zinc-400" />
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-semibold text-white truncate">{account.username}</p>
                  <p className="text-[10px] text-emerald-400 truncate">
                    {account.hasOAuth ? '2-стор. синхр.' : 'SoundCloud синхр.'}
                  </p>
                </div>
              </button>
              <button
                type="button"
                onClick={handleSyncAccountNow}
                disabled={syncingAccount}
                title="Синхронизировать с SoundCloud"
                className="p-2 rounded-xl text-zinc-400 hover:text-orange-400 hover:bg-white/10 transition-colors cursor-pointer shrink-0"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${syncingAccount ? 'animate-spin text-orange-400' : ''}`} />
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setAccountModalOpen(true)}
              className="w-full flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-2xl bg-gradient-to-r from-orange-500 to-amber-500 hover:from-orange-400 hover:to-amber-400 text-white text-xs font-bold shadow-[0_0_20px_rgba(255,85,0,0.28)] transition-all cursor-pointer"
            >
              <LogIn className="w-4 h-4" />
              Войти в SoundCloud
            </button>
          )}
        </div>

        <nav className="space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-all cursor-pointer ${
                  active
                    ? 'bg-orange-500/15 text-orange-300 border border-orange-500/25'
                    : 'text-zinc-400 hover:text-white hover:bg-white/[0.05] border border-transparent'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Quick stats & playlists */}
        <div className="mt-6 pt-5 border-t border-white/[0.07] space-y-2 overflow-y-auto flex-1 pb-24">
          <p className="px-3 text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
            Коллекция
          </p>
          <button
            type="button"
            onClick={() => {
              setLibrarySubTab('likes');
              setTab('library');
            }}
            className="w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs text-zinc-300 hover:bg-white/[0.05] cursor-pointer"
          >
            <span className="flex items-center gap-2">
              <Heart className="w-3.5 h-3.5 text-orange-400" />
              Мне нравится
            </span>
            <span className="text-zinc-500">{likes.length}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setLibrarySubTab('history');
              setTab('library');
            }}
            className="w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs text-zinc-300 hover:bg-white/[0.05] cursor-pointer"
          >
            <span className="flex items-center gap-2">
              <Clock className="w-3.5 h-3.5 text-cyan-400" />
              Недавние
            </span>
            <span className="text-zinc-500">{history.length}</span>
          </button>

          {playlists.length > 0 && (
            <div className="pt-3 space-y-1">
              <p className="px-3 text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                Плейлисты
              </p>
              {playlists.slice(0, 7).map((pl) => (
                <button
                  key={pl.id}
                  type="button"
                  onClick={() => {
                    setLibrarySubTab('playlists');
                    setTab('library');
                  }}
                  className="w-full flex items-center gap-2 px-3 py-1.5 rounded-xl text-xs text-zinc-400 hover:text-white hover:bg-white/[0.05] truncate cursor-pointer"
                >
                  <ListMusic className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">{pl.name}</span>
                </button>
              ))}
            </div>
          )}
        </div>
      </aside>

      {/* Main Content Area */}
      <main
        className={`flex-1 md:ml-64 px-4 sm:px-8 pt-4 sm:pt-7 safe-top ${
          currentTrack ? 'pb-44 md:pb-32' : 'pb-24 md:pb-12'
        }`}
      >
        {/* Mobile Top Brand Header */}
        <header className="md:hidden flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-orange-500 to-rose-600 flex items-center justify-center">
              <Waves className="w-4 h-4 text-white" />
            </div>
            <span className="font-bold text-base text-white">SoundWave</span>
          </div>
          <button
            type="button"
            onClick={() => setAccountModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/[0.07] border border-white/10 text-xs text-zinc-200"
          >
            {account?.avatarUrl ? (
              <img src={account.avatarUrl} alt="" className="w-4 h-4 rounded-full object-cover" />
            ) : (
              <User className="w-3.5 h-3.5 text-orange-400" />
            )}
            <span className="max-w-[110px] truncate">
              {account ? account.username : 'Войти в SC'}
            </span>
          </button>
        </header>

        <div className="max-w-5xl mx-auto">
          {tab === 'wave' && (
            <WaveView
              waveTracks={waveTracks}
              waveSeeds={waveSeeds}
              waveSettings={waveSettings}
              waveStats={waveStats}
              waveLoading={waveLoading}
              isWaveActive={queueMode === 'wave' && Boolean(currentTrack)}
              currentTrack={currentTrack}
              isPlaying={isPlaying}
              likedSet={likedSet}
              playlists={playlists}
              onStartOrToggleWave={handleStartOrToggleWave}
              onRefreshWave={() =>
                fetchWave({ append: false, autoPlayFirst: queueMode === 'wave' && isPlaying })
              }
              onChangeSetting={handleChangeWaveSetting}
              onPlayTrackFromWave={handlePlayTrackFromWave}
              onToggleLike={handleToggleLike}
              onDislike={handleDislike}
              onStartRadio={handleStartRadio}
              onAddToPlaylist={handleAddToPlaylist}
              onOpenImport={() => setAccountModalOpen(true)}
            />
          )}

          {tab === 'search' && (
            <SearchView
              currentTrack={currentTrack}
              isPlaying={isPlaying}
              likedSet={likedSet}
              playlists={playlists}
              onPlayFromList={handlePlayFromList}
              onToggleLike={handleToggleLike}
              onDislike={handleDislike}
              onStartRadio={handleStartRadio}
              onAddToPlaylist={handleAddToPlaylist}
            />
          )}

          {tab === 'library' && (
            <LibraryView
              key={librarySubTab}
              initialSubTab={librarySubTab}
              likes={likes}
              history={history}
              playlists={playlists}
              account={account}
              syncingAccount={syncingAccount}
              currentTrack={currentTrack}
              isPlaying={isPlaying}
              likedSet={likedSet}
              onPlayFromList={handlePlayFromList}
              onToggleLike={handleToggleLike}
              onDislike={handleDislike}
              onStartRadio={handleStartRadio}
              onAddToPlaylist={handleAddToPlaylist}
              onRemoveFromPlaylist={handleRemoveFromPlaylist}
              onCreatePlaylist={handleCreatePlaylist}
              onDeletePlaylist={handleDeletePlaylist}
              onOpenAccountModal={() => setAccountModalOpen(true)}
              onSyncAccount={handleSyncAccountNow}
              onClearHistory={handleClearHistory}
            />
          )}

          {tab === 'ios' && (
            <ConnectIOSView
              onServerConnected={async () => {
                await syncLibrary();
                await fetchWave({ append: false });
              }}
            />
          )}
        </div>
      </main>

      {/* Desktop Player */}
      <PlayerBar
        currentTrack={currentTrack}
        isPlaying={isPlaying}
        isBuffering={isBuffering}
        currentTime={currentTime}
        duration={duration}
        peaks={peaks}
        volume={volume}
        muted={muted}
        isLiked={currentTrack ? likedSet.has(currentTrack.id) : false}
        queueOpen={queueOpen}
        queue={queue}
        queueIndex={queueIndex}
        queueLabel={queueLabel}
        onTogglePlay={handleTogglePlay}
        onPrev={handlePrev}
        onNext={() => handleNext(false)}
        onSeekRatio={handleSeekRatio}
        onVolumeChange={(v) => {
          setVolume(v);
          if (muted && v > 0) setMuted(false);
        }}
        onToggleMute={() => {
          if (muted || volume === 0) {
            setMuted(false);
            if (volume === 0) setVolume(0.5);
          } else {
            setMuted(true);
          }
        }}
        onToggleLike={handleToggleLike}
        onDislike={handleDislike}
        onStartRadio={handleStartRadio}
        onToggleQueue={() => setQueueOpen((v) => !v)}
        onSelectQueueIndex={(idx) => {
          shouldAutoPlayRef.current = true;
          setQueueIndex(idx);
        }}
      />

      {/* iOS / Mobile Mini + Fullscreen Player */}
      <MobilePlayer
        currentTrack={currentTrack}
        isPlaying={isPlaying}
        isBuffering={isBuffering}
        currentTime={currentTime}
        duration={duration}
        peaks={peaks}
        isLiked={currentTrack ? likedSet.has(currentTrack.id) : false}
        queue={queue}
        queueIndex={queueIndex}
        queueLabel={queueLabel}
        onTogglePlay={handleTogglePlay}
        onPrev={handlePrev}
        onNext={() => handleNext(false)}
        onSeekRatio={handleSeekRatio}
        onToggleLike={handleToggleLike}
        onDislike={handleDislike}
        onStartRadio={handleStartRadio}
        onSelectQueueIndex={(idx) => {
          shouldAutoPlayRef.current = true;
          setQueueIndex(idx);
        }}
      />

      {/* iOS / Mobile Bottom Tab Bar */}
      <nav className="md:hidden fixed bottom-0 left-0 right-0 z-30 glass-strong border-t border-white/10 safe-bottom">
        <div className="grid grid-cols-4 px-2 pt-2">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`flex flex-col items-center justify-center gap-1 py-1 rounded-xl transition-colors ${
                  active ? 'text-orange-400' : 'text-zinc-500'
                }`}
              >
                <Icon className="w-5 h-5" />
                <span className="text-[10px] font-medium">{item.shortLabel}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* SoundCloud Account Modal */}
      <AccountModal
        open={accountModalOpen}
        account={account}
        syncing={syncingAccount}
        onClose={() => setAccountModalOpen(false)}
        onDesktopOAuthLogin={handleDesktopOAuthLogin}
        onConnectPublic={handleConnectPublicAccount}
        onConnectOAuthToken={handleConnectOAuthToken}
        onSyncNow={handleSyncAccountNow}
        onDisconnect={handleDisconnectAccount}
      />

      {/* Toast Notification */}
      {toast && (
        <div className="fixed top-5 right-5 z-50 max-w-xs px-4 py-2.5 rounded-2xl bg-zinc-900/95 border border-orange-500/30 text-xs sm:text-sm text-zinc-100 shadow-2xl backdrop-blur-xl">
          {toast}
        </div>
      )}
    </div>
  );
}
