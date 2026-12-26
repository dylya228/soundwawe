import React, { useState } from 'react';
import {
  X,
  RefreshCw,
  LogIn,
  LogOut,
  Link2,
  CheckCircle2,
  Loader2,
  KeyRound,
  User,
  Sparkles,
} from 'lucide-react';

export default function AccountModal({
  open,
  account,
  syncing,
  onClose,
  onDesktopOAuthLogin,
  onConnectPublic,
  onConnectOAuthToken,
  onSyncNow,
  onDisconnect,
}) {
  const [profileInput, setProfileInput] = useState('');
  const [manualToken, setManualToken] = useState('');
  const [showManualToken, setShowManualToken] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  if (!open) return null;

  const isDesktopApp = Boolean(window.soundwaveDesktop?.isDesktop);

  const handleDesktopLogin = async () => {
    setBusy(true);
    setError('');
    setSuccess('');
    try {
      const res = await onDesktopOAuthLogin();
      if (res?.cancelled) {
        setBusy(false);
        return;
      }
      setSuccess(
        `Аккаунт @${res.account?.username} подключён! Синхронизированы лайки, плейлисты и история прослушиваний.`
      );
    } catch (err) {
      setError(err.message || 'Не удалось войти в SoundCloud');
    } finally {
      setBusy(false);
    }
  };

  const handlePublicSubmit = async (e) => {
    e.preventDefault();
    if (!profileInput.trim()) return;
    setBusy(true);
    setError('');
    setSuccess('');
    try {
      const res = await onConnectPublic(profileInput.trim());
      setSuccess(
        `Профиль @${res.account?.username} привязан! Добавлено лайков: ${res.stats?.likesAdded ?? 0}, плейлистов: ${res.stats?.playlistsSynced ?? 0}.`
      );
      setProfileInput('');
    } catch (err) {
      setError(err.message || 'Не удалось найти профиль SoundCloud');
    } finally {
      setBusy(false);
    }
  };

  const handleTokenSubmit = async (e) => {
    e.preventDefault();
    if (!manualToken.trim()) return;
    setBusy(true);
    setError('');
    setSuccess('');
    try {
      const res = await onConnectOAuthToken(manualToken.trim());
      setSuccess(`Аккаунт @${res.account?.username} синхронизирован с 2-сторонними лайками!`);
      setManualToken('');
      setShowManualToken(false);
    } catch (err) {
      setError(err.message || 'Неверный или устаревший OAuth-токен');
    } finally {
      setBusy(false);
    }
  };

  const handleSync = async () => {
    setError('');
    setSuccess('');
    try {
      const res = await onSyncNow();
      setSuccess(
        `Синхронизация завершена: +${res.stats?.likesAdded ?? 0} лайков, +${res.stats?.historyAdded ?? 0} из истории, плейлистов: ${res.stats?.playlistsSynced ?? 0}.`
      );
    } catch (err) {
      setError(err.message || 'Ошибка синхронизации');
    }
  };

  const formatSyncTime = (ts) => {
    if (!ts) return 'только что';
    return new Date(ts).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-md">
      <div className="relative w-full max-w-lg rounded-3xl bg-[#111119] border border-white/15 shadow-2xl overflow-hidden max-h-[90vh] flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-white/10">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-orange-500/20 text-orange-400 flex items-center justify-center">
              <Sparkles className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-base font-bold text-white">Аккаунт SoundCloud</h2>
              <p className="text-xs text-zinc-400">
                Синхронизация лайков, плейлистов и истории для «Моей волны»
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl text-zinc-400 hover:text-white hover:bg-white/10 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-5 overflow-y-auto">
          {/* Connected Account View */}
          {account && (
            <div className="rounded-2xl border border-orange-500/25 bg-gradient-to-br from-orange-500/12 to-transparent p-4 space-y-4">
              <div className="flex items-center gap-3.5">
                <div className="w-14 h-14 rounded-2xl overflow-hidden bg-zinc-800 shrink-0 border border-white/10 flex items-center justify-center">
                  {account.avatarUrl ? (
                    <img
                      src={account.avatarUrl}
                      alt={account.username}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <User className="w-6 h-6 text-zinc-500" />
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <p className="font-bold text-white truncate">{account.username}</p>
                    <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                  </div>
                  <p className="text-xs text-orange-300 mt-0.5">
                    {account.hasOAuth
                      ? 'Полная 2-сторонняя синхронизация (лайки, история, плейлисты)'
                      : 'Синхронизация профиля (лайки и плейлисты)'}
                  </p>
                  <p className="text-[11px] text-zinc-400 mt-0.5">
                    Обновлено в {formatSyncTime(account.lastSyncAt)}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={handleSync}
                  disabled={syncing || busy}
                  className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-orange-500 hover:bg-orange-400 text-white text-sm font-semibold transition-colors cursor-pointer disabled:opacity-50"
                >
                  <RefreshCw className={`w-4 h-4 ${syncing ? 'animate-spin' : ''}`} />
                  {syncing ? 'Синхронизация…' : 'Синхронизировать сейчас'}
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    await onDisconnect();
                    setSuccess('');
                  }}
                  disabled={syncing || busy}
                  className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-white/[0.06] hover:bg-rose-500/20 text-zinc-300 hover:text-rose-300 text-sm font-medium transition-colors cursor-pointer"
                >
                  <LogOut className="w-4 h-4" />
                  Выйти
                </button>
              </div>
            </div>
          )}

          {/* Sign in / Upgrade to OAuth */}
          {(!account || !account.hasOAuth) && (
            <div className="space-y-4">
              {isDesktopApp && (
                <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4 space-y-3">
                  <div>
                    <h3 className="text-sm font-semibold text-white">
                      Полный вход в аккаунт SoundCloud
                    </h3>
                    <p className="text-xs text-zinc-400 mt-1">
                      Откроется официальное окно входа SoundCloud. После входа ваши{' '}
                      <strong className="text-zinc-200">лайки, плейлисты и история прослушиваний</strong>{' '}
                      автоматически синхронизируются, а лайки в SoundWave будут ставиться и в SoundCloud.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleDesktopLogin}
                    disabled={busy}
                    className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-orange-500 hover:bg-orange-400 text-white text-sm font-bold shadow-[0_0_24px_rgba(255,85,0,0.35)] transition-colors cursor-pointer disabled:opacity-50"
                  >
                    {busy ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <LogIn className="w-4 h-4" />
                    )}
                    Войти через SoundCloud
                  </button>
                </div>
              )}

              {/* Quick connect by username / profile URL */}
              <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4 space-y-3">
                <div>
                  <h3 className="text-sm font-semibold text-white flex items-center gap-1.5">
                    <Link2 className="w-4 h-4 text-cyan-400" />
                    Быстрая привязка по нику или ссылке
                  </h3>
                  <p className="text-xs text-zinc-400 mt-1">
                    Без пароля — автоматически подтянет ваши публичные лайки и плейлисты и будет
                    обновлять их при каждом запуске приложения.
                  </p>
                </div>

                <form onSubmit={handlePublicSubmit} className="flex gap-2">
                  <input
                    type="text"
                    value={profileInput}
                    onChange={(e) => setProfileInput(e.target.value)}
                    placeholder="Ник или https://soundcloud.com/..."
                    className="flex-1 px-3.5 py-2.5 rounded-xl bg-black/50 border border-white/10 focus:border-orange-500/60 focus:outline-none text-sm text-white placeholder-zinc-500"
                  />
                  <button
                    type="submit"
                    disabled={busy || !profileInput.trim()}
                    className="px-4 py-2.5 rounded-xl bg-white text-zinc-950 hover:bg-zinc-200 text-sm font-semibold transition-colors cursor-pointer disabled:opacity-40 shrink-0"
                  >
                    {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Подключить'}
                  </button>
                </form>
              </div>

              {/* Optional manual OAuth token (useful if connecting from iPhone Safari directly) */}
              {!isDesktopApp && (
                <div className="pt-1">
                  <button
                    type="button"
                    onClick={() => setShowManualToken((v) => !v)}
                    className="text-xs text-zinc-400 hover:text-orange-300 inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <KeyRound className="w-3.5 h-3.5" />
                    {showManualToken ? 'Скрыть вход по токену' : 'Войти по OAuth-токену вручную'}
                  </button>
                  {showManualToken && (
                    <form onSubmit={handleTokenSubmit} className="mt-2.5 space-y-2">
                      <p className="text-[11px] text-zinc-400">
                        Лучше войти один раз в приложении SoundWave на Windows — синхронизация
                        сразу заработает и на iPhone. Либо вставьте значение cookie{' '}
                        <code className="text-orange-300">oauth_token</code> с сайта soundcloud.com:
                      </p>
                      <div className="flex gap-2">
                        <input
                          type="password"
                          value={manualToken}
                          onChange={(e) => setManualToken(e.target.value)}
                          placeholder="oauth_token..."
                          className="flex-1 px-3 py-2 rounded-xl bg-black/50 border border-white/10 text-xs text-white"
                        />
                        <button
                          type="submit"
                          disabled={busy || !manualToken.trim()}
                          className="px-3.5 py-2 rounded-xl bg-orange-500 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                        >
                          Войти
                        </button>
                      </div>
                    </form>
                  )}
                </div>
              )}
            </div>
          )}

          {success && (
            <div className="rounded-xl bg-emerald-500/10 border border-emerald-500/25 p-3 text-xs text-emerald-300">
              {success}
            </div>
          )}
          {error && (
            <div className="rounded-xl bg-rose-500/10 border border-rose-500/25 p-3 text-xs text-rose-300">
              {error}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
