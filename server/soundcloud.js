import { Readable } from 'stream';

const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

const ALLOWED_PROXY_HOSTS = [
  '.sndcdn.com',
  '.soundcloud.cloud',
  '.soundcloud.com',
  '.akamaized.net',
  '.cloudfront.net',
];

let cachedClientId = null;
let clientIdFetchedAt = 0;
let clientIdPromise = null;

const trackMetaCache = new Map();
const waveformCache = new Map();
const relatedCache = new Map();

function upgradeArtwork(url) {
  if (!url) return '';
  return url.replace('-large.', '-t500x500.');
}

export function normalizeTrack(t) {
  if (!t || !t.id || t.kind !== 'track') return null;
  if (t.policy === 'BLOCK' || t.streamable === false) return null;
  const transcodings = t.media?.transcodings || [];
  if (transcodings.length === 0) return null;

  const hasFull = transcodings.some((tr) => !tr.snipped);

  return {
    id: String(t.id),
    title: t.title || 'Без названия',
    artist: t.user?.username || 'Unknown Artist',
    artistId: t.user?.id ? String(t.user.id) : null,
    artistAvatar: upgradeArtwork(t.user?.avatar_url),
    artwork: upgradeArtwork(t.artwork_url || t.user?.avatar_url),
    duration: t.duration || 0,
    genre: t.genre || '',
    tagList: t.tag_list || '',
    permalinkUrl: t.permalink_url || '',
    waveformUrl: t.waveform_url || '',
    playbackCount: t.playback_count || 0,
    likesCount: t.likes_count || 0,
    createdAt: t.created_at || '',
    snipped: !hasFull || t.policy === 'SNIP',
  };
}

function normalizeUser(user) {
  return {
    id: String(user.id),
    username: user.username,
    fullName: user.full_name || user.username,
    permalinkUrl: user.permalink_url || `https://soundcloud.com/${user.permalink || ''}`,
    avatarUrl: upgradeArtwork(user.avatar_url),
    likesCount: user.likes_count || 0,
    followersCount: user.followers_count || 0,
  };
}

export async function getClientId(forceRefresh = false) {
  const now = Date.now();
  if (!forceRefresh && cachedClientId && now - clientIdFetchedAt < 1000 * 60 * 60 * 6) {
    return cachedClientId;
  }
  if (clientIdPromise && !forceRefresh) return clientIdPromise;

  clientIdPromise = (async () => {
    const res = await fetch('https://soundcloud.com', {
      headers: { 'User-Agent': USER_AGENT },
    });
    if (!res.ok) throw new Error(`SoundCloud homepage returned ${res.status}`);
    const html = await res.text();
    const scripts = [...html.matchAll(/https:\/\/a-v2\.sndcdn\.com\/assets\/[^"]+\.js/g)].map(
      (m) => m[0]
    );

    for (const scriptUrl of scripts.reverse()) {
      try {
        const jsRes = await fetch(scriptUrl, { headers: { 'User-Agent': USER_AGENT } });
        if (!jsRes.ok) continue;
        const js = await jsRes.text();
        const match =
          js.match(/client_id:"([a-zA-Z0-9]{20,40})"/) ||
          js.match(/client_id=([a-zA-Z0-9]{20,40})/);
        if (match && match[1]) {
          cachedClientId = match[1];
          clientIdFetchedAt = Date.now();
          console.log(`[soundcloud] Discovered client_id: ${cachedClientId.slice(0, 6)}...`);
          return cachedClientId;
        }
      } catch {
        // continue
      }
    }
    throw new Error('Не удалось получить SoundCloud client_id');
  })();

  try {
    return await clientIdPromise;
  } finally {
    clientIdPromise = null;
  }
}

async function scApiFetch(pathOrUrl, params = {}, options = {}, retried = false) {
  const { oauthToken = null, method = 'GET', expectEmpty = false } = options;
  const clientId = await getClientId(retried);
  const url = pathOrUrl.startsWith('http')
    ? new URL(pathOrUrl)
    : new URL(`https://api-v2.soundcloud.com${pathOrUrl}`);

  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null && v !== '') {
      url.searchParams.set(k, String(v));
    }
  }
  url.searchParams.set('client_id', clientId);

  const headers = {
    'User-Agent': USER_AGENT,
    Accept: 'application/json',
  };
  if (oauthToken) {
    headers.Authorization = `OAuth ${oauthToken}`;
  }

  const res = await fetch(url.toString(), { method, headers });

  if ((res.status === 401 || res.status === 403) && !retried && !oauthToken) {
    return scApiFetch(pathOrUrl, params, options, true);
  }
  if (!res.ok) {
    throw new Error(`SoundCloud API error ${res.status} on ${url.pathname}`);
  }
  if (expectEmpty || res.status === 204) return { ok: true };
  const text = await res.text();
  return text ? JSON.parse(text) : { ok: true };
}

export async function searchTracks(query, limit = 24, offset = 0) {
  const data = await scApiFetch('/search/tracks', { q: query, limit, offset });
  const raw = Array.isArray(data.collection) ? data.collection : [];
  const tracks = [];
  for (const item of raw) {
    const norm = normalizeTrack(item);
    if (norm) {
      trackMetaCache.set(norm.id, { raw: item, track: norm, fetchedAt: Date.now() });
      tracks.push(norm);
    }
  }
  tracks.sort((a, b) => Number(a.snipped) - Number(b.snipped));
  return tracks;
}

export async function getRawTrack(trackId, oauthToken = null) {
  const id = String(trackId);
  const cached = trackMetaCache.get(id);
  if (cached && Date.now() - cached.fetchedAt < 1000 * 60 * 10) {
    return cached.raw;
  }

  const data = await scApiFetch('/tracks', { ids: id }, { oauthToken });
  const raw = Array.isArray(data) ? data[0] : data?.collection?.[0] || data;
  if (!raw || !raw.id) throw new Error('Трек не найден на SoundCloud');

  const norm = normalizeTrack(raw);
  trackMetaCache.set(id, { raw, track: norm, fetchedAt: Date.now() });
  return raw;
}

export async function getTracksByIds(ids = [], oauthToken = null) {
  const unique = [...new Set(ids.map(String))].filter(Boolean);
  if (!unique.length) return [];

  const result = [];
  for (let i = 0; i < unique.length; i += 40) {
    const chunk = unique.slice(i, i + 40);
    try {
      const data = await scApiFetch('/tracks', { ids: chunk.join(',') }, { oauthToken });
      const list = Array.isArray(data) ? data : data?.collection || [];
      for (const item of list) {
        const norm = normalizeTrack(item);
        if (norm) {
          trackMetaCache.set(norm.id, { raw: item, track: norm, fetchedAt: Date.now() });
          result.push(norm);
        }
      }
    } catch {
      // skip failing batch
    }
  }
  return result;
}

export async function getRelatedTracks(trackId, limit = 20) {
  const id = String(trackId);
  const cached = relatedCache.get(id);
  if (cached && Date.now() - cached.fetchedAt < 1000 * 60 * 20) {
    return cached.tracks;
  }

  const data = await scApiFetch(`/tracks/${id}/related`, { limit });
  const raw = Array.isArray(data.collection) ? data.collection : [];
  const tracks = [];
  for (const item of raw) {
    const norm = normalizeTrack(item);
    if (norm) {
      trackMetaCache.set(norm.id, { raw: item, track: norm, fetchedAt: Date.now() });
      tracks.push(norm);
    }
  }

  relatedCache.set(id, { tracks, fetchedAt: Date.now() });
  return tracks;
}

export async function resolvePublicUser(input) {
  let clean = String(input || '').trim();
  if (!clean) throw new Error('Укажите ссылку на профиль или ник SoundCloud');

  clean = clean.replace(/^@/, '');
  let profileUrl = clean;
  if (!clean.startsWith('http://') && !clean.startsWith('https://')) {
    clean = clean.replace(/^soundcloud\.com\//i, '').replace(/\/.*$/, '');
    profileUrl = `https://soundcloud.com/${clean}`;
  } else {
    const u = new URL(clean);
    const parts = u.pathname.split('/').filter(Boolean);
    if (parts.length > 0) {
      profileUrl = `https://soundcloud.com/${parts[0]}`;
    }
  }

  const user = await scApiFetch('/resolve', { url: profileUrl });
  if (!user || user.kind !== 'user' || !user.id) {
    throw new Error('Профиль SoundCloud не найден. Проверьте ник или ссылку.');
  }
  return normalizeUser(user);
}

export async function fetchAuthenticatedUser(oauthToken) {
  if (!oauthToken) throw new Error('Отсутствует OAuth-токен SoundCloud');
  const user = await scApiFetch('/me', {}, { oauthToken });
  if (!user || !user.id) {
    throw new Error('Токен SoundCloud недействителен или устарел. Войдите снова.');
  }
  return normalizeUser(user);
}

export async function fetchAllUserLikes(userId, { oauthToken = null, maxItems = 200 } = {}) {
  const tracks = [];
  const seen = new Set();
  let nextUrl = `/users/${userId}/track_likes`;
  let params = { limit: 80 };
  let pages = 0;
  const baseNow = Date.now();

  while (nextUrl && tracks.length < maxItems && pages < 5) {
    const data = await scApiFetch(nextUrl, params, { oauthToken });
    const collection = Array.isArray(data.collection) ? data.collection : [];
    for (const entry of collection) {
      const raw = entry.track || entry;
      const norm = normalizeTrack(raw);
      if (norm && !seen.has(norm.id)) {
        seen.add(norm.id);
        const parsedTs = entry.created_at ? Date.parse(entry.created_at) : NaN;
        const likedAt = Number.isFinite(parsedTs) ? parsedTs : baseNow - tracks.length * 1000;
        trackMetaCache.set(norm.id, { raw, track: norm, fetchedAt: Date.now() });
        tracks.push({ ...norm, likedAt });
      }
    }
    nextUrl = data.next_href || null;
    params = {}; // next_href already contains query params
    pages++;
  }

  return tracks.slice(0, maxItems);
}

export async function fetchUserPlaylists(userId, { oauthToken = null, limit = 20 } = {}) {
  try {
    const data = await scApiFetch(
      `/users/${userId}/playlists_without_albums`,
      { limit },
      { oauthToken }
    );
    const collection = Array.isArray(data.collection) ? data.collection : [];
    const playlists = [];

    for (const pl of collection) {
      if (!pl || !pl.id) continue;
      const rawTracks = Array.isArray(pl.tracks) ? pl.tracks : [];
      const fullTracks = [];
      const stubIds = [];

      for (const item of rawTracks) {
        if (item.title && item.media?.transcodings) {
          const norm = normalizeTrack(item);
          if (norm) fullTracks.push(norm);
        } else if (item.id) {
          stubIds.push(String(item.id));
        }
      }

      if (stubIds.length > 0) {
        const hydrated = await getTracksByIds(stubIds.slice(0, 60), oauthToken);
        fullTracks.push(...hydrated);
      }

      playlists.push({
        scPlaylistId: String(pl.id),
        name: pl.title || 'Плейлист SoundCloud',
        artwork: upgradeArtwork(pl.artwork_url || fullTracks[0]?.artwork),
        permalinkUrl: pl.permalink_url || '',
        tracks: fullTracks,
      });
    }

    return playlists;
  } catch (err) {
    console.warn('[soundcloud] Playlists sync skipped:', err.message);
    return [];
  }
}

export async function fetchPlayHistory(oauthToken, maxItems = 75) {
  if (!oauthToken) return [];
  try {
    const tracks = [];
    const seen = new Set();
    let nextUrl = '/me/play-history/tracks';
    let params = { limit: 50 };
    let pages = 0;
    const baseNow = Date.now();

    while (nextUrl && tracks.length < maxItems && pages < 4) {
      const data = await scApiFetch(nextUrl, params, { oauthToken });
      const collection = Array.isArray(data.collection) ? data.collection : [];
      for (const entry of collection) {
        const raw = entry.track || entry;
        const norm = normalizeTrack(raw);
        if (norm && !seen.has(norm.id)) {
          seen.add(norm.id);
          const rawPlayed = entry.played_at;
          const parsedPlayed =
            typeof rawPlayed === 'number'
              ? rawPlayed
              : rawPlayed
                ? Date.parse(rawPlayed)
                : NaN;
          const playedAt = Number.isFinite(parsedPlayed)
            ? parsedPlayed
            : baseNow - tracks.length * 1000;
          trackMetaCache.set(norm.id, { raw, track: norm, fetchedAt: Date.now() });
          tracks.push({ ...norm, playedAt });
        }
      }
      nextUrl = data.next_href || null;
      params = {};
      pages++;
    }
    return tracks.slice(0, maxItems);
  } catch (err) {
    console.warn('[soundcloud] Play history sync skipped:', err.message);
    return [];
  }
}

export async function syncFullSoundCloudAccount({ profileInput = null, userId = null, oauthToken = null }) {
  let profile;
  if (oauthToken) {
    profile = await fetchAuthenticatedUser(oauthToken);
  } else if (profileInput) {
    profile = await resolvePublicUser(profileInput);
  } else if (userId) {
    const rawUser = await scApiFetch(`/users/${userId}`);
    profile = normalizeUser(rawUser);
  } else {
    throw new Error('Не указан аккаунт SoundCloud для синхронизации');
  }

  const [likes, playlists, history] = await Promise.all([
    fetchAllUserLikes(profile.id, { oauthToken, maxItems: 200 }),
    fetchUserPlaylists(profile.id, { oauthToken, limit: 30 }),
    oauthToken ? fetchPlayHistory(oauthToken, 75) : Promise.resolve([]),
  ]);

  return { profile, likes, playlists, history };
}

export async function pushLikeToSoundCloud(userId, trackId, liked, oauthToken) {
  if (!userId || !trackId || !oauthToken) return false;
  try {
    await scApiFetch(
      `/users/${userId}/track_likes/${trackId}`,
      {},
      {
        oauthToken,
        method: liked ? 'PUT' : 'DELETE',
        expectEmpty: true,
      }
    );
    return true;
  } catch (err) {
    console.warn('[soundcloud] Failed to push like to SoundCloud:', err.message);
    return false;
  }
}

export async function resolveUserLikes(input, limit = 60) {
  const profile = await resolvePublicUser(input);
  const tracks = await fetchAllUserLikes(profile.id, { maxItems: limit });
  return { profile, tracks };
}

export async function getWaveformPeaks(trackId, waveformUrl = '') {
  const id = String(trackId);
  const cached = waveformCache.get(id);
  if (cached && Date.now() - cached.fetchedAt < 1000 * 60 * 60 * 12) {
    return cached.peaks;
  }

  let wfUrl = waveformUrl;
  if (!wfUrl) {
    const raw = await getRawTrack(id);
    wfUrl = raw?.waveform_url || '';
  }
  if (!wfUrl) return generateFallbackPeaks(id);

  try {
    const res = await fetch(wfUrl, { headers: { 'User-Agent': USER_AGENT } });
    if (!res.ok) return generateFallbackPeaks(id);
    const json = await res.json();
    const samples = Array.isArray(json.samples) ? json.samples : [];
    const height = json.height || 140;
    if (!samples.length) return generateFallbackPeaks(id);

    const targetBars = 96;
    const step = samples.length / targetBars;
    const peaks = [];
    for (let i = 0; i < targetBars; i++) {
      const start = Math.floor(i * step);
      const end = Math.max(start + 1, Math.floor((i + 1) * step));
      let sum = 0;
      for (let j = start; j < end && j < samples.length; j++) {
        sum += samples[j];
      }
      const avg = sum / (end - start);
      peaks.push(Math.max(0.08, Math.min(1, Number((avg / height).toFixed(3)))));
    }

    waveformCache.set(id, { peaks, fetchedAt: Date.now() });
    return peaks;
  } catch {
    return generateFallbackPeaks(id);
  }
}

function generateFallbackPeaks(seedStr) {
  let h = 2166136261;
  for (let i = 0; i < seedStr.length; i++) {
    h ^= seedStr.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  const peaks = [];
  for (let i = 0; i < 96; i++) {
    h = Math.imul(h ^ (h >>> 15), 2246822507);
    const r = ((h >>> 0) % 1000) / 1000;
    const envelope = Math.sin((i / 96) * Math.PI) * 0.45 + 0.55;
    peaks.push(Number(Math.max(0.12, Math.min(0.98, r * envelope)).toFixed(3)));
  }
  return peaks;
}

function pickBestTranscoding(transcodings) {
  if (!Array.isArray(transcodings) || !transcodings.length) return null;

  const full = transcodings.filter((t) => !t.snipped);
  const pool = full.length > 0 ? full : transcodings;

  const progMp3 = pool.find(
    (t) => t.format?.protocol === 'progressive' && t.format?.mime_type?.includes('mpeg')
  );
  if (progMp3) return progMp3;

  const progAny = pool.find((t) => t.format?.protocol === 'progressive');
  if (progAny) return progAny;

  const hlsAac = pool.find(
    (t) => t.format?.protocol === 'hls' && t.format?.mime_type?.includes('mp4')
  );
  if (hlsAac) return hlsAac;

  const hlsMp3 = pool.find(
    (t) => t.format?.protocol === 'hls' && t.format?.mime_type?.includes('mpeg')
  );
  if (hlsMp3) return hlsMp3;

  return pool[0];
}

export async function resolveTrackStream(trackId, oauthToken = null) {
  const raw = await getRawTrack(trackId, oauthToken);
  const transcoding = pickBestTranscoding(raw.media?.transcodings);
  if (!transcoding) throw new Error('У трека нет доступного аудиопотока');

  const params = {};
  if (raw.track_authorization) {
    params.track_authorization = raw.track_authorization;
  }

  const resolved = await scApiFetch(transcoding.url, params, { oauthToken });
  if (!resolved?.url) throw new Error('Не удалось получить ссылку на поток SoundCloud');

  return {
    protocol: transcoding.format?.protocol || 'hls',
    mimeType: transcoding.format?.mime_type || 'audio/mpeg',
    url: resolved.url,
    snipped: Boolean(transcoding.snipped),
    duration: raw.duration || 0,
  };
}

export function isAllowedProxyUrl(targetUrl) {
  try {
    const parsed = new URL(targetUrl);
    if (parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    return ALLOWED_PROXY_HOSTS.some((suffix) => host === suffix.slice(1) || host.endsWith(suffix));
  } catch {
    return false;
  }
}

export async function buildProxiedHlsPlaylist(trackId, oauthToken = null) {
  const stream = await resolveTrackStream(trackId, oauthToken);
  if (stream.protocol !== 'hls') {
    throw new Error('Track is not HLS');
  }

  const res = await fetch(stream.url, { headers: { 'User-Agent': USER_AGENT } });
  if (!res.ok) throw new Error(`HLS playlist fetch failed: ${res.status}`);
  const playlistText = await res.text();
  const baseUrl = stream.url;

  const rewriteUri = (uri) => {
    const absolute = new URL(uri, baseUrl).toString();
    return `/api/media-proxy?u=${encodeURIComponent(absolute)}`;
  };

  return playlistText
    .split('\n')
    .map((line) => {
      const trimmed = line.trim();
      if (!trimmed) return line;
      if (trimmed.startsWith('#')) {
        return line.replace(/URI="([^"]+)"/g, (_, uri) => `URI="${rewriteUri(uri)}"`);
      }
      return rewriteUri(trimmed);
    })
    .join('\n');
}

export async function pipeRemoteMedia(targetUrl, req, res) {
  if (!isAllowedProxyUrl(targetUrl)) {
    res.status(403).json({ error: 'Blocked media host' });
    return;
  }

  const headers = { 'User-Agent': USER_AGENT };
  if (req.headers.range) {
    headers.Range = req.headers.range;
  }

  const upstream = await fetch(targetUrl, { headers });
  if (!upstream.ok && upstream.status !== 206) {
    res.status(upstream.status).end();
    return;
  }

  res.status(upstream.status);
  const passHeaders = [
    'content-type',
    'content-length',
    'content-range',
    'accept-ranges',
    'cache-control',
  ];
  for (const h of passHeaders) {
    const val = upstream.headers.get(h);
    if (val) res.setHeader(h, val);
  }
  if (!upstream.headers.get('accept-ranges')) {
    res.setHeader('Accept-Ranges', 'bytes');
  }

  if (!upstream.body) {
    res.end();
    return;
  }

  const nodeStream = Readable.fromWeb(upstream.body);
  nodeStream.on('error', () => {
    if (!res.headersSent) res.status(502);
    res.end();
  });
  req.on('close', () => {
    nodeStream.destroy();
  });
  nodeStream.pipe(res);
}
