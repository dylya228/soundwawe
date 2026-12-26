import fs from 'fs/promises';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
let dataDir = process.env.SOUNDWAVE_DATA_DIR || path.resolve(__dirname, '../data');
let storePath = path.join(dataDir, 'store.json');

const DEFAULT_STATE = {
  likes: [],
  history: [],
  dislikes: {},
  playlists: [],
  waveSettings: {
    source: 'balanced',     // 'balanced' | 'likes' | 'recent' | 'discovery'
    mood: 'any',            // 'any' | 'energetic' | 'chill' | 'night' | 'focus' | 'workout'
    familiarity: 'mixed',   // 'mixed' | 'familiar' | 'new'
  },
  account: null,            // { mode: 'oauth'|'public', id, username, fullName, avatarUrl, permalinkUrl, oauthToken?, autoSync, lastSyncAt, lastSyncStats }
  importedProfile: null,
  wavePlayedIds: [],        // Rolling list of up to 300 recently served/played Wave track IDs to prevent repeats
};

let state = structuredClone(DEFAULT_STATE);
let saveChain = Promise.resolve();

function sanitizeTrack(track) {
  if (!track || !track.id) return null;
  return {
    id: String(track.id),
    title: String(track.title || 'Без названия'),
    artist: String(track.artist || 'Неизвестный артист'),
    artistId: track.artistId ? String(track.artistId) : null,
    artistAvatar: track.artistAvatar || '',
    artwork: track.artwork || '',
    duration: Number(track.duration) || 0,
    genre: String(track.genre || ''),
    tagList: String(track.tagList || ''),
    permalinkUrl: String(track.permalinkUrl || ''),
    waveformUrl: String(track.waveformUrl || ''),
    playbackCount: Number(track.playbackCount) || 0,
    likesCount: Number(track.likesCount) || 0,
    snipped: Boolean(track.snipped),
  };
}

export async function initStorage(customDataDir = null) {
  if (customDataDir) {
    dataDir = customDataDir;
    storePath = path.join(dataDir, 'store.json');
  }
  await fs.mkdir(dataDir, { recursive: true });
  try {
    const raw = await fs.readFile(storePath, 'utf-8');
    const parsed = JSON.parse(raw);
    state = {
      ...structuredClone(DEFAULT_STATE),
      ...parsed,
      waveSettings: {
        ...DEFAULT_STATE.waveSettings,
        ...(parsed.waveSettings || {}),
      },
      likes: Array.isArray(parsed.likes) ? parsed.likes.slice(0, 200) : [],
      history: Array.isArray(parsed.history) ? parsed.history.slice(0, 75) : [],
      playlists: Array.isArray(parsed.playlists) ? parsed.playlists : [],
      dislikes: parsed.dislikes && typeof parsed.dislikes === 'object' ? parsed.dislikes : {},
      account: parsed.account || null,
      wavePlayedIds: Array.isArray(parsed.wavePlayedIds) ? parsed.wavePlayedIds.slice(-300) : [],
    };
  } catch (err) {
    if (err.code !== 'ENOENT') {
      console.error('[storage] Failed to read store.json, starting fresh:', err.message);
    }
    await persist();
  }
}

function persist() {
  const snapshot = JSON.stringify(state, null, 2);
  saveChain = saveChain
    .then(async () => {
      const tmp = `${storePath}.tmp`;
      await fs.writeFile(tmp, snapshot, 'utf-8');
      await fs.rename(tmp, storePath);
    })
    .catch((err) => {
      console.error('[storage] Save failed:', err.message);
    });
  return saveChain;
}

export function getState() {
  return state;
}

export function getAccountCredentials() {
  return state.account || null;
}

export function getPublicAccount() {
  if (!state.account) return null;
  const { oauthToken, ...safe } = state.account;
  return {
    ...safe,
    hasOAuth: Boolean(oauthToken),
  };
}

export function getPublicLibrary() {
  return {
    likes: state.likes,
    history: state.history,
    dislikedIds: Object.keys(state.dislikes),
    playlists: state.playlists,
    waveSettings: state.waveSettings,
    account: getPublicAccount(),
    importedProfile: state.importedProfile,
  };
}

export async function toggleLike(rawTrack) {
  const track = sanitizeTrack(rawTrack);
  if (!track) throw new Error('Invalid track');

  const idx = state.likes.findIndex((t) => t.id === track.id);
  let liked = false;

  if (idx >= 0) {
    state.likes.splice(idx, 1);
    liked = false;
  } else {
    state.likes.unshift({ ...track, likedAt: Date.now() });
    if (state.likes.length > 200) {
      state.likes = state.likes.slice(0, 200);
    }
    if (state.dislikes[track.id]) {
      delete state.dislikes[track.id];
    }
    liked = true;
  }

  await persist();
  return { liked, likes: state.likes, dislikedIds: Object.keys(state.dislikes) };
}

export async function recordPlay(rawTrack, { completed = false, skipped = false, listenedMs = 0 } = {}) {
  const track = sanitizeTrack(rawTrack);
  if (!track) throw new Error('Invalid track');

  const now = Date.now();
  const idx = state.history.findIndex((t) => t.id === track.id);

  if (idx >= 0) {
    const existing = state.history[idx];
    const updated = {
      ...existing,
      ...track,
      playedAt: now,
      playCount: (existing.playCount || 1) + (completed || skipped ? 0 : 1),
      completedCount: (existing.completedCount || 0) + (completed ? 1 : 0),
      skipCount: (existing.skipCount || 0) + (skipped ? 1 : 0),
      lastListenedMs: Math.max(listenedMs || 0, existing.lastListenedMs || 0),
    };
    state.history.splice(idx, 1);
    state.history.unshift(updated);
  } else {
    state.history.unshift({
      ...track,
      playedAt: now,
      playCount: 1,
      completedCount: completed ? 1 : 0,
      skipCount: skipped ? 1 : 0,
      lastListenedMs: listenedMs || 0,
    });
  }

  if (state.history.length > 75) {
    state.history = state.history.slice(0, 75);
  }

  await persist();
  return { history: state.history };
}

export async function dislikeTrack(rawTrack) {
  const track = sanitizeTrack(rawTrack);
  if (!track) throw new Error('Invalid track');

  state.dislikes[track.id] = {
    id: track.id,
    title: track.title,
    artist: track.artist,
    artistId: track.artistId,
    genre: track.genre,
    dislikedAt: Date.now(),
  };

  state.likes = state.likes.filter((t) => t.id !== track.id);

  await persist();
  return { dislikedIds: Object.keys(state.dislikes), likes: state.likes };
}

export async function removeDislike(trackId) {
  delete state.dislikes[String(trackId)];
  await persist();
  return { dislikedIds: Object.keys(state.dislikes) };
}

export async function updateWaveSettings(patch) {
  const allowedSource = ['balanced', 'likes', 'recent', 'discovery'];
  const allowedMood = ['any', 'energetic', 'chill', 'night', 'focus', 'workout'];
  const allowedFamiliarity = ['mixed', 'familiar', 'new'];

  if (patch.source && allowedSource.includes(patch.source)) {
    state.waveSettings.source = patch.source;
  }
  if (patch.mood && allowedMood.includes(patch.mood)) {
    state.waveSettings.mood = patch.mood;
  }
  if (patch.familiarity && allowedFamiliarity.includes(patch.familiarity)) {
    state.waveSettings.familiarity = patch.familiarity;
  }

  await persist();
  return state.waveSettings;
}

export async function mergeSoundCloudSync({
  profile,
  mode = 'public',
  oauthToken = null,
  likes = [],
  history = [],
  playlists = [],
}) {
  const now = Date.now();

  // 1. Merge Likes strictly in SoundCloud chronological order (no scrambling on re-sync!)
  const existingLikesMap = new Map(state.likes.map((t) => [t.id, t]));
  const mergedLikesMap = new Map();
  let likesAdded = 0;

  // Keep local non-synced likes first
  for (const t of state.likes) {
    if (!t.syncedFromSC) {
      mergedLikesMap.set(t.id, t);
    }
  }

  // Apply SoundCloud likes with their exact real likedAt timestamps & order
  likes.forEach((raw, idx) => {
    const t = sanitizeTrack(raw);
    if (!t || state.dislikes[t.id]) return;
    const prev = existingLikesMap.get(t.id);
    if (!prev) likesAdded++;
    const scLikedAt = Number.isFinite(raw.likedAt) ? raw.likedAt : now - idx * 1000;
    mergedLikesMap.set(t.id, {
      ...t,
      likedAt: scLikedAt,
      syncedFromSC: true,
    });
  });

  state.likes = [...mergedLikesMap.values()]
    .sort((a, b) => (Number(b.likedAt) || 0) - (Number(a.likedAt) || 0))
    .slice(0, 200);

  // 2. Merge SoundCloud Play History strictly in chronological order (newest #1 -> #100)
  const existingHistoryMap = new Map(state.history.map((t) => [t.id, t]));
  const mergedHistoryMap = new Map();
  let historyAdded = 0;

  // Preserve locally played tracks with their real playedAt timestamps
  for (const t of state.history) {
    if (!t.syncedFromSC || (t.playCount || 0) > 1 || (t.lastListenedMs || 0) > 0) {
      mergedHistoryMap.set(t.id, t);
    }
  }

  history.forEach((raw, idx) => {
    const t = sanitizeTrack(raw);
    if (!t) return;
    const prev = existingHistoryMap.get(t.id);
    if (!prev) historyAdded++;
    const scPlayedAt = Number.isFinite(raw.playedAt) ? raw.playedAt : now - idx * 1000;
    const prevLocal = mergedHistoryMap.get(t.id);
    if (prevLocal) {
      mergedHistoryMap.set(t.id, {
        ...prevLocal,
        ...t,
        playedAt: Math.max(Number(prevLocal.playedAt) || 0, scPlayedAt),
      });
    } else {
      mergedHistoryMap.set(t.id, {
        ...t,
        playedAt: scPlayedAt,
        playCount: prev?.playCount || 1,
        completedCount: prev?.completedCount || 1,
        skipCount: prev?.skipCount || 0,
        syncedFromSC: true,
      });
    }
  });

  state.history = [...mergedHistoryMap.values()]
    .sort((a, b) => (Number(b.playedAt) || 0) - (Number(a.playedAt) || 0))
    .slice(0, 75);

  // 3. Merge SoundCloud Playlists (update existing synced playlists by scPlaylistId, keep local ones intact)
  let playlistsSynced = 0;
  for (const scPl of playlists) {
    if (!scPl || !scPl.scPlaylistId) continue;
    const tracks = (scPl.tracks || []).map(sanitizeTrack).filter(Boolean);
    const existingIdx = state.playlists.findIndex((p) => p.scPlaylistId === scPl.scPlaylistId);
    const entry = {
      id: existingIdx >= 0 ? state.playlists[existingIdx].id : `scpl_${scPl.scPlaylistId}`,
      scPlaylistId: scPl.scPlaylistId,
      name: scPl.name,
      artwork: scPl.artwork || tracks[0]?.artwork || '',
      permalinkUrl: scPl.permalinkUrl || '',
      syncedFromSC: true,
      createdAt: existingIdx >= 0 ? state.playlists[existingIdx].createdAt : now,
      syncedAt: now,
      tracks,
    };
    if (existingIdx >= 0) {
      state.playlists[existingIdx] = entry;
    } else {
      state.playlists.push(entry);
    }
    playlistsSynced++;
  }

  const prevToken = state.account?.oauthToken || null;
  state.account = {
    mode: oauthToken || prevToken ? 'oauth' : mode,
    id: String(profile.id),
    username: profile.username,
    fullName: profile.fullName || profile.username,
    avatarUrl: profile.avatarUrl || '',
    permalinkUrl: profile.permalinkUrl || '',
    likesCount: profile.likesCount || cleanLikes.length,
    oauthToken: oauthToken || prevToken || null,
    autoSync: state.account?.autoSync ?? true,
    lastSyncAt: now,
    lastSyncStats: {
      likesAdded,
      totalSyncedLikes: cleanLikes.length,
      historyAdded,
      playlistsSynced,
    },
  };

  state.importedProfile = {
    ...profile,
    importedAt: now,
    importedCount: cleanLikes.length,
  };

  await persist();
  return {
    account: getPublicAccount(),
    stats: state.account.lastSyncStats,
    library: getPublicLibrary(),
  };
}

export async function disconnectAccount() {
  state.account = null;
  await persist();
  return { account: null };
}

export async function importSoundCloudLikes(rawTracks, profileInfo) {
  const res = await mergeSoundCloudSync({
    profile: profileInfo,
    mode: 'public',
    likes: rawTracks,
  });
  return {
    added: res.stats.likesAdded,
    totalLikes: state.likes.length,
    likes: state.likes,
    account: res.account,
    importedProfile: state.importedProfile,
  };
}

export async function createPlaylist(name) {
  const cleanName = String(name || '').trim();
  if (!cleanName) throw new Error('Название плейлиста не может быть пустым');

  const pl = {
    id: `pl_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    name: cleanName,
    createdAt: Date.now(),
    tracks: [],
  };
  state.playlists.unshift(pl);
  await persist();
  return { playlist: pl, playlists: state.playlists };
}

export async function deletePlaylist(playlistId) {
  state.playlists = state.playlists.filter((p) => p.id !== playlistId);
  await persist();
  return { playlists: state.playlists };
}

export async function addTrackToPlaylist(playlistId, rawTrack) {
  const pl = state.playlists.find((p) => p.id === playlistId);
  if (!pl) throw new Error('Плейлист не найден');
  const track = sanitizeTrack(rawTrack);
  if (!track) throw new Error('Некорректный трек');

  if (!pl.tracks.some((t) => t.id === track.id)) {
    pl.tracks.unshift({ ...track, addedAt: Date.now() });
    await persist();
  }
  return { playlist: pl, playlists: state.playlists };
}

export async function removeTrackFromPlaylist(playlistId, trackId) {
  const pl = state.playlists.find((p) => p.id === playlistId);
  if (!pl) throw new Error('Плейлист не найден');
  pl.tracks = pl.tracks.filter((t) => t.id !== String(trackId));
  await persist();
  return { playlist: pl, playlists: state.playlists };
}

export async function clearHistory() {
  state.history = [];
  await persist();
  return { history: [] };
}

export async function markWaveTracksSeen(trackIds = []) {
  if (!Array.isArray(trackIds) || trackIds.length === 0) return;
  const existing = state.wavePlayedIds || [];
  const next = [...existing];
  const seen = new Set(existing);
  for (const rawId of trackIds) {
    const id = String(rawId);
    if (!id) continue;
    if (seen.has(id)) {
      const idx = next.indexOf(id);
      if (idx >= 0) next.splice(idx, 1);
    }
    next.push(id);
    seen.add(id);
  }
  state.wavePlayedIds = next.slice(-300);
  await persist();
}
