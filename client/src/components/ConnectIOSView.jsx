import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import {
  Smartphone,
  Wifi,
  Copy,
  Check,
  Share,
  PlusSquare,
  ShieldCheck,
  Server,
  Loader2,
  CheckCircle2,
  AlertCircle,
  Package,
} from 'lucide-react';
import { api, getServerBaseUrl, isNativeApp, setServerBaseUrl } from '../api';

export default function ConnectIOSView({ onServerConnected }) {
  const native = isNativeApp();

  // Native iOS (.ipa) server configuration state
  const [serverInput, setServerInput] = useState(() => getServerBaseUrl());
  const [testing, setTesting] = useState(false);
  const [statusOk, setStatusOk] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');

  // Desktop QR pairing state
  const [netInfo, setNetInfo] = useState(null);
  const [qrDataUrl, setQrDataUrl] = useState('');
  const [selectedUrl, setSelectedUrl] = useState('');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (native) {
      api
        .checkHealth()
        .then(() => {
          setStatusOk(true);
          setStatusMsg('Подключено к серверу SoundWave!');
        })
        .catch(() => {
          setStatusOk(false);
          setStatusMsg('Не удалось подключиться. Укажите адрес вашего ПК или облачного сервера.');
        });
      return;
    }

    api
      .getNetworkInfo()
      .then((info) => {
        setNetInfo(info);
        setSelectedUrl(info.primaryUrl || window.location.origin);
      })
      .catch(() => {
        setSelectedUrl(window.location.origin);
      });
  }, [native]);

  useEffect(() => {
    if (native || !selectedUrl) return;
    QRCode.toDataURL(selectedUrl, {
      width: 240,
      margin: 2,
      color: { dark: '#09090d', light: '#ffffff' },
    })
      .then(setQrDataUrl)
      .catch(() => {});
  }, [native, selectedUrl]);

  const handleCopy = async () => {
    if (!selectedUrl) return;
    try {
      await navigator.clipboard.writeText(selectedUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // ignore
    }
  };

  const handleSaveServer = async (e) => {
    e.preventDefault();
    if (!serverInput.trim()) return;
    setTesting(true);
    setStatusMsg('');
    try {
      const normalized = setServerBaseUrl(serverInput.trim());
      setServerInput(normalized);
      await api.checkHealth(normalized);
      setStatusOk(true);
      setStatusMsg('Успешно подключено! Лайки, история и «Моя волна» синхронизированы.');
      await onServerConnected?.();
    } catch (err) {
      setStatusOk(false);
      setStatusMsg(
        err.message || 'Сервер не отвечает. Проверьте, запущен ли SoundWave на ПК и открыт ли порт 3845.'
      );
    } finally {
      setTesting(false);
    }
  };

  // Native iOS (.ipa) view: Server Connection Settings
  if (native) {
    return (
      <div className="space-y-6 pb-8 max-w-2xl">
        <div>
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-orange-500/15 border border-orange-500/25 text-orange-300 text-xs font-medium mb-2">
            <Server className="w-3.5 h-3.5" />
            <span>Нативное приложение iOS</span>
          </div>
          <h1 className="text-2xl font-bold text-white">Подключение к серверу SoundWave</h1>
          <p className="text-sm text-zinc-400 mt-1">
            Укажите адрес вашего ПК с запущенным SoundWave (в домашнем Wi-Fi) или ваш облачный
            HTTPS-сервер (для прослушивания по 4G/5G вне дома).
          </p>
        </div>

        <form
          onSubmit={handleSaveServer}
          className="rounded-3xl border border-white/10 bg-[#12121a] p-5 space-y-4"
        >
          <div>
            <label className="text-xs font-semibold uppercase tracking-wider text-zinc-400 block mb-2">
              Адрес сервера
            </label>
            <input
              type="url"
              value={serverInput}
              onChange={(e) => setServerInput(e.target.value)}
              placeholder="http://192.168.31.145:3845"
              className="w-full px-4 py-3 rounded-xl bg-black/50 border border-white/10 focus:border-orange-500/60 focus:outline-none text-sm text-white font-mono"
            />
          </div>

          <button
            type="submit"
            disabled={testing || !serverInput.trim()}
            className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-orange-500 hover:bg-orange-400 text-white text-sm font-bold transition-colors cursor-pointer disabled:opacity-50"
          >
            {testing ? <Loader2 className="w-4 h-4 animate-spin" /> : <Wifi className="w-4 h-4" />}
            Проверить и сохранить
          </button>

          {statusMsg && (
            <div
              className={`rounded-2xl p-3.5 flex items-start gap-2.5 text-xs ${
                statusOk
                  ? 'bg-emerald-500/10 border border-emerald-500/25 text-emerald-300'
                  : 'bg-rose-500/10 border border-rose-500/25 text-rose-300'
              }`}
            >
              {statusOk ? (
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              ) : (
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              )}
              <span>{statusMsg}</span>
            </div>
          )}
        </form>
      </div>
    );
  }

  // Desktop / Web view: QR Code + Native IPA guide
  return (
    <div className="space-y-6 pb-8 max-w-3xl">
      <div>
        <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-cyan-500/15 border border-cyan-500/25 text-cyan-300 text-xs font-medium mb-2">
          <Smartphone className="w-3.5 h-3.5" />
          <span>iPhone & iPad (iOS)</span>
        </div>
        <h1 className="text-2xl sm:text-3xl font-bold text-white">
          SoundWave на вашем iPhone
        </h1>
        <p className="text-sm text-zinc-400 mt-1">
          Работает в двух форматах: как нативное iOS-приложение (<code>SoundWave-iOS.ipa</code> через
          Sideloadly / AltStore) или мгновенно через Safari PWA. Оба полностью синхронизированы с ПК.
        </p>
      </div>

      {/* QR Card */}
      <section className="rounded-3xl border border-white/10 bg-[#12121a] p-5 sm:p-7 flex flex-col sm:flex-row items-center gap-6">
        <div className="p-3.5 rounded-2xl bg-white shadow-xl shrink-0">
          {qrDataUrl ? (
            <img src={qrDataUrl} alt="QR-код для iPhone" className="w-44 h-44 sm:w-48 sm:h-48" />
          ) : (
            <div className="w-44 h-44 sm:w-48 sm:h-48 bg-zinc-200 animate-pulse rounded-xl" />
          )}
        </div>

        <div className="flex-1 space-y-4 w-full text-center sm:text-left">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-zinc-400 flex items-center justify-center sm:justify-start gap-1.5">
              <Wifi className="w-3.5 h-3.5 text-emerald-400" />
              Адрес сервера в вашей Wi-Fi сети
            </p>
            <div className="mt-2 flex items-center gap-2">
              <code className="flex-1 px-3.5 py-2.5 rounded-xl bg-black/50 border border-white/10 text-orange-300 text-sm font-mono truncate">
                {selectedUrl || 'Загрузка...'}
              </code>
              <button
                type="button"
                onClick={handleCopy}
                className="p-2.5 rounded-xl bg-white/10 hover:bg-white/15 text-white transition-colors cursor-pointer shrink-0"
                title="Скопировать адрес"
              >
                {copied ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {netInfo?.interfaces?.length > 1 && (
            <div>
              <p className="text-xs text-zinc-500 mb-1.5">Другие сетевые интерфейсы ПК:</p>
              <div className="flex flex-wrap gap-1.5 justify-center sm:justify-start">
                {netInfo.interfaces.map((iface) => (
                  <button
                    key={iface.address}
                    type="button"
                    onClick={() => setSelectedUrl(iface.url)}
                    className={`px-2.5 py-1 rounded-lg text-xs cursor-pointer transition-colors ${
                      selectedUrl === iface.url
                        ? 'bg-orange-500 text-white'
                        : 'bg-white/[0.06] text-zinc-300 hover:bg-white/10'
                    }`}
                  >
                    {iface.name}: {iface.address}
                  </button>
                ))}
              </div>
            </div>
          )}

          <p className="text-xs text-zinc-400">
            Этот адрес используется и для нативного <code>.ipa</code>, и для быстрого открытия в Safari.
          </p>
        </div>
      </section>

      {/* Native IPA section */}
      <section className="rounded-3xl border border-orange-500/20 bg-gradient-to-br from-orange-500/10 to-[#12121a] p-5 sm:p-6 space-y-3">
        <h2 className="text-base font-bold text-white flex items-center gap-2">
          <Package className="w-5 h-5 text-orange-400" />
          Нативный .ipa для iPhone (Sideloadly / AltStore)
        </h2>
        <ol className="space-y-2 text-sm text-zinc-300 list-decimal list-inside">
          <li>Загрузите папку проекта <code>SoundWave</code> в любой репозиторий на <strong>GitHub</strong>.</li>
          <li>
            Откройте вкладку <strong>Actions → Build SoundWave iOS (.ipa) → Run workflow</strong> (macOS-сборка бесплатна).
          </li>
          <li>
            Скачайте готовый артефакт <code>SoundWave-iOS.ipa</code> и установите на iPhone через{' '}
            <strong>Sideloadly</strong> или <strong>AltStore</strong> (с поддержкой фонового звука и экрана блокировки).
          </li>
        </ol>
      </section>

      {/* Quick Safari PWA Install */}
      <section className="rounded-3xl border border-white/10 bg-[#12121a] p-5 sm:p-6 space-y-4">
        <h2 className="text-base font-bold text-white">
          Или мгновенная установка без сборки (через Safari):
        </h2>

        <ol className="space-y-3 text-sm text-zinc-300">
          <li className="flex items-start gap-3">
            <span className="w-6 h-6 rounded-full bg-orange-500/20 text-orange-300 font-bold text-xs flex items-center justify-center shrink-0 mt-0.5">
              1
            </span>
            <span>Наведите камеру iPhone на QR-код выше и откройте ссылку в <strong>Safari</strong>.</span>
          </li>
          <li className="flex items-start gap-3">
            <span className="w-6 h-6 rounded-full bg-orange-500/20 text-orange-300 font-bold text-xs flex items-center justify-center shrink-0 mt-0.5">
              2
            </span>
            <span className="flex items-center flex-wrap gap-1.5">
              Нажмите <strong>«Поделиться»</strong> <Share className="w-4 h-4 text-cyan-400 inline" /> →{' '}
              <strong>«На экран «Домой»»</strong> <PlusSquare className="w-4 h-4 text-orange-400 inline" />.
            </span>
          </li>
        </ol>

        <div className="rounded-2xl bg-white/[0.04] border border-white/10 p-3.5 flex items-start gap-3 text-xs text-zinc-400">
          <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
          <div>
            <strong className="text-zinc-200 block mb-0.5">Если iPhone не подключается по Wi-Fi:</strong>
            Запустите от имени администратора{' '}
            <code className="text-orange-300">Открыть доступ для iPhone (Firewall).bat</code> из папки{' '}
            <code>SoundWave</code> — он откроет порт <code>3845</code> для вашей домашней Wi-Fi сети.
          </div>
        </div>
      </section>
    </div>
  );
}
