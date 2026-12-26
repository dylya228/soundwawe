import { getRelatedTracks, searchTracks } from './soundcloud.js';
import { getState, markWaveTracksSeen } from './storage.js';

const MOOD_PROFILES = {
  any: {
    label: 'Любое',
    keywords: [],
    fallbackQueries: ['electronic chill beats', 'indie synthwave', 'phonk drift', 'hip hop instrumentals'],
  },
  energetic: {
    label: 'Бодрое',
    keywords: ['energetic', 'upbeat', 'hyperpop', 'drum and bass', 'dnb', 'house', 'edm', 'dance', 'trap', 'phonk', 'club', 'remix', 'rave', 'fast', 'electro'],
    fallbackQueries: ['upbeat house dance', 'energetic drum and bass', 'phonk trap bangers'],
  },
  chill: {
    label: 'Спокойное',
    keywords: ['chill', 'lofi', 'lo-fi', 'ambient', 'downtempo', 'acoustic', 'soft', 'relax', 'dream', 'calm', 'indie', 'soul', 'jazz', 'slowed'],
    fallbackQueries: ['lofi chill beats', 'ambient dream pop', 'chillwave indie'],
  },
  night: {
    label: 'Ночной вайб',
    keywords: ['night', 'dark', 'wave', 'witch', 'synthwave', 'retrowave', 'vapor', 'slowed', 'reverb', 'deep', 'midnight', 'atmospheric', 'cloud', 'r&b', 'uk garage'],
    fallbackQueries: ['night drive synthwave', 'deep wave atmospheric', 'midnight r&b slowed'],
  },
  focus: {
    label: 'Фокус',
    keywords: ['instrumental', 'study', 'focus', 'beats', 'ambient', 'minimal', 'piano', 'lofi', 'electronic', 'deep house', 'techno', 'cinematic'],
    fallbackQueries: ['deep focus instrumental', 'minimal electronic study', 'lofi beats focus'],
  },
  workout: {
    label: 'Тренировка',
    keywords: ['workout', 'gym', 'hardstyle', 'phonk', 'bass', 'dubstep', 'techno', 'hip hop', 'rap', 'aggressive', 'brazilian', 'metal', 'rock', 'hard'],
    fallbackQueries: ['gym phonk workout', 'hard techno bass', 'high energy rap workout'],
  },
};

function shuffleInPlace(arr) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function getMoodScore(track, mood) {
  if (!mood || mood === 'any') return 0;
  const profile = MOOD_PROFILES[mood];
  if (!profile) return 0;

  const haystack = `${track.title} ${track.genre} ${track.tagList} ${track.artist}`.toLowerCase();
  let hits = 0;
  for (const kw of profile.keywords) {
    if (haystack.includes(kw)) hits++;
  }
  return Math.min(35, hits * 14);
}

function extractTopGenres(tracks) {
  const counts = new Map();
  for (const t of tracks) {
    const g = (t.genre || '').trim();
    if (g && g.length > 2 && g.length < 30) {
      const key = g.toLowerCase();
      counts.set(key, (counts.get(key) || 0) + 1);
    }
  }
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([g]) => g);
}

function pickSeeds(state, source) {
  const likes = state.likes || [];
  // Recent tracks that weren't skipped more than completed/played
  const recent = (state.history || []).filter(
    (t) => !state.dislikes[t.id] && (t.skipCount || 0) <= (t.completedCount || 0) + 1
  );

  // Deduplicated pool builders
  const pickFromLikes = (count, usedIds) => {
    const available = likes.filter((t) => !usedIds.has(t.id) && !state.dislikes[t.id]);
    if (!available.length) return [];
    // Bias toward newer likes while also sampling across the whole liked library
    const topSlice = available.slice(0, Math.min(25, available.length));
    const restSlice = available.slice(25);
    const chosen = [];

    shuffleInPlace([...topSlice]).forEach((t) => {
      if (chosen.length < Math.ceil(count * 0.6)) {
        chosen.push(t);
        usedIds.add(t.id);
      }
    });
    shuffleInPlace([...restSlice, ...topSlice]).forEach((t) => {
      if (chosen.length < count && !usedIds.has(t.id)) {
        chosen.push(t);
        usedIds.add(t.id);
      }
    });
    return chosen.map((t) => ({ track: t, origin: 'like', weight: 1.0 }));
  };

  const pickFromRecent = (count, usedIds) => {
    const available = recent.filter((t) => !usedIds.has(t.id));
    if (!available.length) return [];
    // Strongly prioritize latest 10 tracks, while also sampling across all 75 recent plays
    const chosen = [];
    const latest = available.slice(0, Math.min(10, available.length));
    const older = available.slice(10, 75);

    if (latest.length > 0 && chosen.length < count) {
      chosen.push({ track: latest[0], origin: 'recent', weight: 1.25 });
      usedIds.add(latest[0].id);
    }
    const restLatest = shuffleInPlace(latest.slice(1));
    const latestTarget = Math.min(count, Math.ceil(count * 0.7));
    for (const t of restLatest) {
      if (chosen.length >= latestTarget) break;
      if (!usedIds.has(t.id)) {
        chosen.push({ track: t, origin: 'recent', weight: 1.1 });
        usedIds.add(t.id);
      }
    }
    for (const t of shuffleInPlace(older)) {
      if (chosen.length >= count) break;
      if (!usedIds.has(t.id)) {
        chosen.push({ track: t, origin: 'recent', weight: 0.85 });
        usedIds.add(t.id);
      }
    }
    for (const t of restLatest) {
      if (chosen.length >= count) break;
      if (!usedIds.has(t.id)) {
        chosen.push({ track: t, origin: 'recent', weight: 1.0 });
        usedIds.add(t.id);
      }
    }
    return chosen;
  };

  const usedIds = new Set();
  const maxSeeds = 10;
  let likeQuota = 6;
  let recentQuota = 4;

  if (source === 'likes') {
    likeQuota = 8;
    recentQuota = 2;
  } else if (source === 'recent') {
    likeQuota = 3;
    recentQuota = 7;
  } else if (source === 'discovery') {
    likeQuota = 5;
    recentQuota = 5;
  } else {
    // 'balanced': 6 liked slots + 4 recent slots (10 total active seeds)
    likeQuota = 6;
    recentQuota = 4;
  }

  let seeds = [];
  if (source === 'recent') {
    seeds.push(...pickFromRecent(recentQuota, usedIds));
    seeds.push(...pickFromLikes(likeQuota, usedIds));
  } else {
    seeds.push(...pickFromLikes(likeQuota, usedIds));
    seeds.push(...pickFromRecent(recentQuota, usedIds));
  }

  // Fill remainder up to 10 slots if one side has fewer tracks
  if (seeds.length < maxSeeds) {
    seeds.push(...pickFromLikes(maxSeeds - seeds.length, usedIds));
    seeds.push(...pickFromRecent(maxSeeds - seeds.length, usedIds));
  }

  return seeds.slice(0, maxSeeds);
}

function normalizeTrackFingerprint(track) {
  const cleanTitle = String(track.title || '')
    .toLowerCase()
    .replace(/\[[^\]]*\]|\([^)]*\)/g, ' ')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
  const cleanArtist = String(track.artist || '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
  // Catch identical re-uploads by different SoundCloud users when title is long enough
  return cleanTitle.length >= 10 ? cleanTitle : `${cleanArtist}::${cleanTitle}`;
}

function enforceArtistDiversity(tracks, limit) {
  const result = [];
  const deferred = [];
  const recentArtists = [];
  const usedIds = new Set();
  const usedFingerprints = new Set();

  for (const track of tracks) {
    if (!track?.id || usedIds.has(track.id)) continue;
    const fp = normalizeTrackFingerprint(track);
    if (fp && usedFingerprints.has(fp)) continue;

    const artistKey = (track.artistId || track.artist || '').toLowerCase();
    if (recentArtists.includes(artistKey)) {
      deferred.push({ track, fp });
      continue;
    }
    usedIds.add(track.id);
    if (fp) usedFingerprints.add(fp);
    result.push(track);
    recentArtists.push(artistKey);
    if (recentArtists.length > 3) recentArtists.shift();
    if (result.length >= limit) break;
  }

  for (const { track, fp } of deferred) {
    if (result.length >= limit) break;
    if (usedIds.has(track.id) || (fp && usedFingerprints.has(fp))) continue;
    usedIds.add(track.id);
    if (fp) usedFingerprints.add(fp);
    result.push(track);
  }
  return result;
}

export async function generateMyWave({ excludeIds = [], limit = 25, overrideSettings = null } = {}) {
  const state = getState();
  const settings = {
    ...state.waveSettings,
    ...(overrideSettings || {}),
  };

  const excludeSet = new Set([
    ...excludeIds.map(String),
    ...((state.wavePlayedIds || []).slice(-250).map(String)),
  ]);
  const strictSessionExclude = new Set(excludeIds.map(String));
  const excludedFingerprints = new Set();
  const allKnownTracks = [...(state.likes || []), ...(state.history || [])];
  for (const t of allKnownTracks) {
    if (excludeSet.has(t.id)) {
      const fp = normalizeTrackFingerprint(t);
      if (fp) excludedFingerprints.add(fp);
    }
  }
  const dislikedIds = new Set(Object.keys(state.dislikes || {}));
  const dislikedArtists = new Set(
    Object.values(state.dislikes || {})
      .map((d) => (d.artistId || d.artist || '').toLowerCase())
      .filter(Boolean)
  );

  const likedIds = new Set((state.likes || []).map((t) => t.id));
  const historyMap = new Map((state.history || []).map((t, idx) => [t.id, { ...t, recencyIndex: idx }]));
  const likedArtists = new Set(
    (state.likes || []).map((t) => (t.artistId || t.artist || '').toLowerCase()).filter(Boolean)
  );
  const recentArtists = new Set(
    (state.history || []).slice(0, 40).map((t) => (t.artistId || t.artist || '').toLowerCase()).filter(Boolean)
  );

  const seeds = pickSeeds(state, settings.source);
  const seedSummary = seeds.map((s) => ({
    id: s.track.id,
    title: s.track.title,
    artist: s.track.artist,
    artwork: s.track.artwork,
    origin: s.origin, // 'like' | 'recent'
  }));

  const candidateMap = new Map(); // id -> { track, score, reasons: Set, origins: Set }

  const addCandidate = (track, scoreDelta, reason, origin) => {
    if (!track || !track.id) return;
    if (dislikedIds.has(track.id) || excludeSet.has(track.id)) return;
    const fp = normalizeTrackFingerprint(track);
    if (fp && excludedFingerprints.has(fp)) return;

    const existing = candidateMap.get(track.id);
    if (existing) {
      // Multi-seed overlap bonus! Tracks related to BOTH liked & recent get boosted!
      existing.score += scoreDelta * 0.75 + 18;
      if (reason) existing.reasons.add(reason);
      if (origin) existing.origins.add(origin);
    } else {
      const reasons = new Set();
      const origins = new Set();
      if (reason) reasons.add(reason);
      if (origin) origins.add(origin);
      candidateMap.set(track.id, { track, score: scoreDelta, reasons, origins });
    }
  };

  // 1. Fetch SoundCloud related tracks for every seed (likes + recently played)
  if (seeds.length > 0) {
    const relatedResults = await Promise.allSettled(
      seeds.map((s) => getRelatedTracks(s.track.id, 16))
    );

    relatedResults.forEach((res, idx) => {
      if (res.status !== 'fulfilled') return;
      const seed = seeds[idx];
      const tracks = res.value || [];
      tracks.forEach((t, rank) => {
        const rankScore = Math.max(10, 48 - rank * 2) * seed.weight;
        const shortTitle =
          seed.track.title.length > 26
            ? `${seed.track.title.slice(0, 25)}…`
            : seed.track.title;
        const reason =
          seed.origin === 'like'
            ? `Похоже на лайк «${shortTitle}»`
            : `На основе недавнего «${shortTitle}»`;
        addCandidate(t, rankScore, reason, seed.origin);
      });
    });

    // If mood is specified, also blend a genre+mood search from user's taste
    if (settings.mood && settings.mood !== 'any') {
      const topGenres = extractTopGenres([...(state.likes || []), ...(state.history || []).slice(0, 15)]);
      const moodProfile = MOOD_PROFILES[settings.mood];
      const moodKw = moodProfile?.keywords?.[0] || settings.mood;
      const q = topGenres.length > 0 ? `${topGenres[0]} ${moodKw}` : moodProfile.fallbackQueries[0];
      try {
        const moodTracks = await searchTracks(q, 14);
        moodTracks.forEach((t, rank) => {
          addCandidate(t, 36 - rank, `Под настроение: ${moodProfile.label}`, 'mood');
        });
      } catch {
        // ignore search fallback errors
      }
    }
  } else {
    // Cold start (no likes & no listening history yet): use mood-appropriate SoundCloud searches
    const profile = MOOD_PROFILES[settings.mood] || MOOD_PROFILES.any;
    const queries = shuffleInPlace([...profile.fallbackQueries]).slice(0, 2);
    const searchRes = await Promise.allSettled(queries.map((q) => searchTracks(q, 14)));
    searchRes.forEach((res) => {
      if (res.status !== 'fulfilled') return;
      (res.value || []).forEach((t, rank) => {
        addCandidate(t, 40 - rank, 'Стартовая подборка SoundCloud', 'cold');
      });
    });
  }

  // 2. Inject familiar tracks (liked + beloved recent tracks) according to familiarity setting
  // Never re-inject tracks played recently or already seen in the wave!
  if (settings.familiarity !== 'new' && settings.source !== 'discovery') {
    const familiarPool = [];
    const likedCopy = shuffleInPlace([...(state.likes || [])]);
    for (const t of likedCopy) {
      if (!excludeSet.has(t.id) && !dislikedIds.has(t.id)) {
        const hist = historyMap.get(t.id);
        if (hist && hist.recencyIndex < 35) continue;
        familiarPool.push({ track: t, origin: 'like', reason: 'Из ваших лайков' });
      }
    }
    const recentLoved = (state.history || [])
      .filter((t) => !likedIds.has(t.id) && !excludeSet.has(t.id) && !dislikedIds.has(t.id))
      .filter((t) => (t.skipCount || 0) === 0 && (t.completedCount || 0) >= 1);
    for (const t of shuffleInPlace(recentLoved).slice(0, 5)) {
      const hist = historyMap.get(t.id);
      if (hist && hist.recencyIndex < 35) continue;
      familiarPool.push({ track: t, origin: 'recent', reason: 'Вы недавно слушали' });
    }

    const familiarBoost = settings.familiarity === 'familiar' ? 75 : 46;
    const familiarCount = settings.familiarity === 'familiar' ? 12 : 6;

    familiarPool.slice(0, familiarCount).forEach((item) => {
      addCandidate(item.track, familiarBoost, item.reason, item.origin);
    });
  }

  // Fallback discovery search if anti-repeat filtered out too many candidates
  if (candidateMap.size < Math.min(10, limit)) {
    const topGenres = extractTopGenres([...(state.likes || []), ...(state.history || []).slice(0, 20)]);
    const fallbackQ =
      topGenres.length > 0
        ? `${topGenres[Math.floor(Math.random() * topGenres.length)]} ${Date.now() % 2 === 0 ? 'remix' : 'beats'}`
        : MOOD_PROFILES[settings.mood]?.fallbackQueries?.[0] || 'electronic indie wave';
    try {
      const extraTracks = await searchTracks(fallbackQ, 28);
      extraTracks.forEach((t, rank) => {
        if (!strictSessionExclude.has(t.id)) {
          addCandidate(t, 32 - rank * 0.5, 'Новое открытие в «Моей волне»', 'discovery');
        }
      });
    } catch {
      // ignore fallback search failure
    }
  }

  // 3. Final scoring pass: apply familiarity rules, mood match, artist affinity, dislike penalties, & slight jitter
  const scored = [];
  for (const entry of candidateMap.values()) {
    const { track, reasons, origins } = entry;
    let score = entry.score;

    const isLiked = likedIds.has(track.id);
    const hist = historyMap.get(track.id);

    // Strictly skip known tracks in 'new' or 'discovery' mode
    if ((settings.familiarity === 'new' || settings.source === 'discovery') && (isLiked || hist)) {
      continue;
    }

    // Bonus if candidate connects BOTH Liked AND Recently Played!
    if (origins.has('like') && origins.has('recent')) {
      score += 24;
    }

    // Mood boost
    score += getMoodScore(track, settings.mood);

    // Artist affinity
    const artistKey = (track.artistId || track.artist || '').toLowerCase();
    if (likedArtists.has(artistKey)) score += 10;
    if (recentArtists.has(artistKey)) score += 8;
    if (dislikedArtists.has(artistKey)) score -= 45;

    // Penalize recently played tracks so we don't repeat them right away
    if (hist) {
      if (hist.recencyIndex < 5) score -= 50;
      else if (hist.recencyIndex < 15) score -= 18;
      if ((hist.skipCount || 0) > (hist.completedCount || 0)) score -= 30;
    }

    // Strongly prefer full tracks over 30-second Go+ previews
    if (track.snipped) score -= 45;

    // Small organic randomness so refreshing wave feels fresh
    score += Math.random() * 14;

    let waveReason = [...reasons][0] || 'Рекомендация «Моей волны»';
    if (origins.has('like') && origins.has('recent')) {
      waveReason = 'Пересечение ваших лайков и недавних';
    }

    scored.push({
      ...track,
      waveReason,
      waveOrigins: [...origins],
      _score: score,
    });
  }

  scored.sort((a, b) => b._score - a._score);
  const finalTracks = enforceArtistDiversity(scored, limit).map(({ _score, ...rest }) => rest);

  // Remember served track IDs so subsequent refreshes & refills never repeat them
  if (finalTracks.length > 0) {
    markWaveTracksSeen(finalTracks.map((t) => t.id)).catch(() => {});
  }

  return {
    tracks: finalTracks,
    seeds: seedSummary,
    settings,
    stats: {
      likesCount: (state.likes || []).length,
      recentCount: (state.history || []).length,
      coldStart: seeds.length === 0,
    },
  };
}

export async function generateTrackRadio(trackId, excludeIds = []) {
  const state = getState();
  const excludeSet = new Set([String(trackId), ...excludeIds.map(String)]);
  const dislikedIds = new Set(Object.keys(state.dislikes || {}));

  const related = await getRelatedTracks(trackId, 25);
  const filtered = related
    .filter((t) => !excludeSet.has(t.id) && !dislikedIds.has(t.id))
    .sort((a, b) => Number(a.snipped) - Number(b.snipped))
    .map((t) => ({
      ...t,
      waveReason: 'Радио по треку',
      waveOrigins: ['radio'],
    }));

  return enforceArtistDiversity(filtered, 20);
}
