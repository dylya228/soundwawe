import { Capacitor } from '@capacitor/core';

const SERVER_URL_KEY = 'sw_server_url';

export function isNativeApp() {
  try {
    return Capacitor.isNativePlatform() || window.location.protocol === 'capacitor:';
  } catch {
    return window.location.protocol === 'capacitor:';
  }
}

export function normalizeServerUrl(url) {
  const clean = String(url || '').trim().replace(/\/+$/, '');
  if (!clean) return '';
  if (!/^https?:\/\//i.test(clean)) {
    return `http://${clean}`;
  }
  return clean;
}

export function getServerBaseUrl() {
  if (!isNativeApp()) return '';
  const saved = localStorage.getItem(SERVER_URL_KEY);
  if (saved) return normalizeServerUrl(saved);
  return normalizeServerUrl(import.meta.env.VITE_DEFAULT_SERVER_URL || 'http://192.168.31.145:3845');
}

export function setServerBaseUrl(url) {
  const normalized = normalizeServerUrl(url);
  if (normalized) {
    localStorage.setItem(SERVER_URL_KEY, normalized);
  } else {
    localStorage.removeItem(SERVER_URL_KEY);
  }
  return normalized;
}

export function resolveApiUrl(path) {
  if (!path) return '';
  if (/^https?:\/\//i.test(path)) return path;
  const base = getServerBaseUrl();
  return base ? `${base}${path}` : path;
}

async function request(path, options = {}) {
  const fullUrl = resolveApiUrl(path);
  const res = await fetch(fullUrl, {
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
    ...options,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Ошибка сервера (${res.status})`);
  }
  return data;
}

export const api = {
  checkHealth: async (customBaseUrl = null) => {
    const base = customBaseUrl ? normalizeServerUrl(customBaseUrl) : getServerBaseUrl();
    const res = await fetch(`${base}/api/health`);
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.ok) {
      throw new Error(data.error || 'Сервер не отвечает');
    }
    return data;
  },
  getLibrary: () => request('/api/library'),
  getNetworkInfo: () => request('/api/network-info'),
  search: (q, limit = 24) => request(`/api/search?q=${encodeURIComponent(q)}&limit=${limit}`),
  getWaveform: (trackId, url = '') =>
    request(`/api/tracks/${encodeURIComponent(trackId)}/waveform?url=${encodeURIComponent(url || '')}`),
  getStreamInfo: (trackId) => request(`/api/tracks/${encodeURIComponent(trackId)}/stream-info`),
  generateWave: (payload = {}) =>
    request('/api/wave/generate', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  generateTrackRadio: (trackId, excludeIds = []) =>
    request(`/api/wave/radio/${encodeURIComponent(trackId)}`, {
      method: 'POST',
      body: JSON.stringify({ excludeIds }),
    }),
  updateWaveSettings: (settings) =>
    request('/api/wave/settings', {
      method: 'PUT',
      body: JSON.stringify(settings),
    }),
  toggleLike: (track) =>
    request('/api/likes/toggle', {
      method: 'POST',
      body: JSON.stringify({ track }),
    }),
  recordPlay: (track, meta = {}) =>
    request('/api/history', {
      method: 'POST',
      body: JSON.stringify({ track, ...meta }),
    }),
  clearHistory: () => request('/api/history', { method: 'DELETE' }),
  dislikeTrack: (track) =>
    request('/api/dislikes', {
      method: 'POST',
      body: JSON.stringify({ track }),
    }),

  // SoundCloud Account Sync
  connectPublicAccount: (profile) =>
    request('/api/account/connect-public', {
      method: 'POST',
      body: JSON.stringify({ profile }),
    }),
  connectOAuthAccount: (oauthToken) =>
    request('/api/account/connect-oauth', {
      method: 'POST',
      body: JSON.stringify({ oauthToken }),
    }),
  syncAccount: () =>
    request('/api/account/sync', {
      method: 'POST',
    }),
  disconnectAccount: () =>
    request('/api/account/disconnect', {
      method: 'POST',
    }),

  importSoundCloudLikes: (profile, limit = 60) =>
    request('/api/soundcloud/import-likes', {
      method: 'POST',
      body: JSON.stringify({ profile, limit }),
    }),
  createPlaylist: (name) =>
    request('/api/playlists', {
      method: 'POST',
      body: JSON.stringify({ name }),
    }),
  deletePlaylist: (id) =>
    request(`/api/playlists/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  addTrackToPlaylist: (playlistId, track) =>
    request(`/api/playlists/${encodeURIComponent(playlistId)}/tracks`, {
      method: 'POST',
      body: JSON.stringify({ track }),
    }),
  removeTrackFromPlaylist: (playlistId, trackId) =>
    request(`/api/playlists/${encodeURIComponent(playlistId)}/tracks/${encodeURIComponent(trackId)}`, {
      method: 'DELETE',
    }),
};

export function formatTime(sec) {
  if (!Number.isFinite(sec) || sec < 0) return '0:00';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${s < 10 ? '0' : ''}${s}`;
}

export function formatMs(ms) {
  return formatTime((Number(ms) || 0) / 1000);
}
