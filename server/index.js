import express from 'express';
import cors from 'cors';
import os from 'os';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import {
  initStorage,
  getPublicLibrary,
  getAccountCredentials,
  toggleLike,
  recordPlay,
  dislikeTrack,
  removeDislike,
  updateWaveSettings,
  importSoundCloudLikes,
  mergeSoundCloudSync,
  disconnectAccount,
  createPlaylist,
  deletePlaylist,
  addTrackToPlaylist,
  removeTrackFromPlaylist,
  clearHistory,
} from './storage.js';
import {
  getClientId,
  searchTracks,
  getRelatedTracks,
  resolveUserLikes,
  syncFullSoundCloudAccount,
  pushLikeToSoundCloud,
  getWaveformPeaks,
  resolveTrackStream,
  buildProxiedHlsPlaylist,
  pipeRemoteMedia,
} from './soundcloud.js';
import { generateMyWave, generateTrackRadio } from './waveEngine.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_DIST_DIR = path.resolve(__dirname, '../dist');
const DEFAULT_PORT = Number(process.env.PORT) || 3845;

function getLocalNetworkUrls(port) {
  const nets = os.networkInterfaces();
  const urls = [];
  for (const [name, list] of Object.entries(nets)) {
    if (!list) continue;
    for (const net of list) {
      if (net.family === 'IPv4' && !net.internal) {
        const lower = name.toLowerCase();
        const isVirtual =
          lower.includes('vethernet') ||
          lower.includes('virtual') ||
          lower.includes('wsl') ||
          lower.includes('vmware') ||
          lower.includes('vbox') ||
          lower.includes('docker');
        urls.push({
          name,
          address: net.address,
          url: `http://${net.address}:${port}`,
          priority: isVirtual
            ? 2
            : lower.includes('wi-fi') || lower.includes('wifi') || lower.includes('wlan')
              ? 0
              : 1,
        });
      }
    }
  }
  urls.sort((a, b) => a.priority - b.priority);
  return urls;
}

export function createApp({ distDir = DEFAULT_DIST_DIR, port = DEFAULT_PORT } = {}) {
  const app = express();
  app.use(cors());
  app.use(express.json({ limit: '2mb' }));

  app.get('/api/health', async (_req, res) => {
    try {
      await getClientId();
      res.json({ ok: true, soundcloud: 'connected', port });
    } catch (err) {
      res.status(500).json({ ok: false, error: err.message });
    }
  });

  app.get('/api/network-info', (_req, res) => {
    const interfaces = getLocalNetworkUrls(port);
    res.json({
      port,
      localhost: `http://localhost:${port}`,
      primaryUrl: interfaces[0]?.url || `http://localhost:${port}`,
      interfaces,
    });
  });

  // Library & State
  app.get('/api/library', (_req, res) => {
    res.json(getPublicLibrary());
  });

  // SoundCloud Account Sync endpoints
  app.post('/api/account/connect-public', async (req, res) => {
    try {
      const { profile } = req.body || {};
      const synced = await syncFullSoundCloudAccount({ profileInput: profile });
      const result = await mergeSoundCloudSync({
        ...synced,
        mode: 'public',
      });
      res.json(result);
    } catch (err) {
      res.status(400).json({ error: err.message });
    }
  });

  app.post('/api/account/connect-oauth', async (req, res) => {
    try {
      const rawToken = String(req.body?.oauthToken || '').trim().replace(/^OAuth\s+/i, '');
      if (!rawToken) throw new Error('Токен авторизации SoundCloud не получен');
      const synced = await syncFullSoundCloudAccount({ oauthToken: rawToken });
      const result = await mergeSoundCloudSync({
        ...synced,
        mode: 'oauth',
        oauthToken: rawToken,
      });
      res.json(result);
    } catch (err) {
      res.status(400).json({ error: err.message });
    }
  });

  app.post('/api/account/sync', async (_req, res) => {
    try {
      const creds = getAccountCredentials();
      if (!creds) throw new Error('Аккаунт SoundCloud не подключён');
      const synced = await syncFullSoundCloudAccount({
        userId: creds.id,
        oauthToken: creds.oauthToken || null,
      });
      const result = await mergeSoundCloudSync({
        ...synced,
        mode: creds.oauthToken ? 'oauth' : 'public',
        oauthToken: creds.oauthToken || null,
      });
      res.json(result);
    } catch (err) {
      res.status(400).json({ error: err.message });
    }
  });

  app.post('/api/account/disconnect', async (_req, res) => {
    const result = await disconnectAccount();
    res.json(result);
  });

  // Likes (with real-time 2-way sync back to SoundCloud when OAuth connected!)
  app.post('/api/likes/toggle', async (req, res) => {
    try {
      const track = req.body.track;
      const result = await toggleLike(track);
      const creds = getAccountCredentials();
      let syncedToSoundCloud = false;
      if (creds?.oauthToken && creds?.id && track?.id) {
        syncedToSoundCloud = await pushLikeToSoundCloud(
          creds.id,
          track.id,
          result.liked,
          creds.oauthToken
        );
      }
      res.json({ ...result, syncedToSoundCloud });
    } catch (err) {
      res.status(400).json({ error: err.message });
    }
  });

  app.post('/api/history', async (req, res) => {
    try {
      const { track, completed, skipped, listenedMs } = req.body;
      const result = await recordPlay(track, { completed, skipped, listenedMs });
      res.json(result);
    } catch (err) {
      res.status(400).json({ error: err.message });
    }
  });

  app.delete('/api/history', async (_req, res) => {
    const result = await clearHistory();
    res.json(result);
  });

  app.post('/api/dislikes', async (req, res) => {
    try {
      const result = await dislikeTrack(req.body.track);
      res.json(result);
    } catch (err) {
      res.status(400).json({ error: err.message });
    }
  });

  app.delete('/api/dislikes/:id', async (req, res) => {
    const result = await removeDislike(req.params.id);
    res.json(result);
  });

  app.put('/api/wave/settings', async (req, res) => {
    const settings = await updateWaveSettings(req.body || {});
    res.json({ waveSettings: settings });
  });

  // Playlists
  app.post('/api/playlists', async (req, res) => {
    try {
      const result = await createPlaylist(req.body.name);
      res.json(result);
    } catch (err) {
      res.status(400).json({ error: err.message });
    }
  });

  app.delete('/api/playlists/:id', async (req, res) => {
    const result = await deletePlaylist(req.params.id);
    res.json(result);
  });

  app.post('/api/playlists/:id/tracks', async (req, res) => {
    try {
      const result = await addTrackToPlaylist(req.params.id, req.body.track);
      res.json(result);
    } catch (err) {
      res.status(400).json({ error: err.message });
    }
  });

  app.delete('/api/playlists/:id/tracks/:trackId', async (req, res) => {
    try {
      const result = await removeTrackFromPlaylist(req.params.id, req.params.trackId);
      res.json(result);
    } catch (err) {
      res.status(400).json({ error: err.message });
    }
  });

  // Legacy quick-import endpoint (now uses full sync)
  app.post('/api/soundcloud/import-likes', async (req, res) => {
    try {
      const { profile, limit = 60 } = req.body;
      const { profile: scProfile, tracks } = await resolveUserLikes(profile, limit);
      const result = await importSoundCloudLikes(tracks, scProfile);
      res.json({ ...result, profile: scProfile });
    } catch (err) {
      res.status(400).json({ error: err.message });
    }
  });

  // SoundCloud Search, Related & Waveform
  app.get('/api/search', async (req, res) => {
    try {
      const q = String(req.query.q || '').trim();
      if (!q) return res.json({ tracks: [] });
      const limit = Math.min(40, Number(req.query.limit) || 24);
      const offset = Number(req.query.offset) || 0;
      const tracks = await searchTracks(q, limit, offset);
      res.json({ tracks });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  app.get('/api/tracks/:id/related', async (req, res) => {
    try {
      const tracks = await getRelatedTracks(req.params.id, Number(req.query.limit) || 20);
      res.json({ tracks });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  app.get('/api/tracks/:id/waveform', async (req, res) => {
    try {
      const peaks = await getWaveformPeaks(req.params.id, String(req.query.url || ''));
      res.json({ peaks });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  // My Wave («Моя волна») & Track Radio
  app.post('/api/wave/generate', async (req, res) => {
    try {
      const { excludeIds = [], limit = 20, settings = null } = req.body || {};
      const result = await generateMyWave({ excludeIds, limit, overrideSettings: settings });
      res.json(result);
    } catch (err) {
      console.error('[wave] Generation failed:', err);
      res.status(500).json({ error: err.message });
    }
  });

  app.post('/api/wave/radio/:trackId', async (req, res) => {
    try {
      const { excludeIds = [] } = req.body || {};
      const tracks = await generateTrackRadio(req.params.trackId, excludeIds);
      res.json({ tracks });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  // Audio Streaming (HLS + Progressive MP3)
  app.get('/api/tracks/:id/stream-info', async (req, res) => {
    try {
      const oauthToken = getAccountCredentials()?.oauthToken || null;
      const stream = await resolveTrackStream(req.params.id, oauthToken);
      if (stream.protocol === 'hls') {
        res.json({
          type: 'hls',
          url: `/api/hls/${encodeURIComponent(req.params.id)}/playlist.m3u8`,
          mimeType: stream.mimeType,
          snipped: stream.snipped,
        });
      } else {
        res.json({
          type: 'progressive',
          url: `/api/progressive/${encodeURIComponent(req.params.id)}`,
          mimeType: stream.mimeType,
          snipped: stream.snipped,
        });
      }
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  app.get('/api/hls/:id/playlist.m3u8', async (req, res) => {
    try {
      const oauthToken = getAccountCredentials()?.oauthToken || null;
      const playlist = await buildProxiedHlsPlaylist(req.params.id, oauthToken);
      res.setHeader('Content-Type', 'application/vnd.apple.mpegurl; charset=utf-8');
      res.setHeader('Cache-Control', 'no-store');
      res.send(playlist);
    } catch (err) {
      console.error('[hls] Playlist error:', err.message);
      res.status(502).json({ error: err.message });
    }
  });

  app.get('/api/progressive/:id', async (req, res) => {
    try {
      const oauthToken = getAccountCredentials()?.oauthToken || null;
      const stream = await resolveTrackStream(req.params.id, oauthToken);
      await pipeRemoteMedia(stream.url, req, res);
    } catch (err) {
      console.error('[progressive] Stream error:', err.message);
      if (!res.headersSent) res.status(502).json({ error: err.message });
    }
  });

  app.get('/api/media-proxy', async (req, res) => {
    try {
      const target = String(req.query.u || '');
      if (!target) return res.status(400).end();
      await pipeRemoteMedia(target, req, res);
    } catch {
      if (!res.headersSent) res.status(502).end();
    }
  });

  // Serve built SPA
  if (fs.existsSync(distDir)) {
    app.use(express.static(distDir));
    app.get('/{*splat}', (req, res, next) => {
      if (req.path.startsWith('/api/')) return next();
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  return app;
}

export async function startServer({
  port = DEFAULT_PORT,
  dataDir = null,
  distDir = DEFAULT_DIST_DIR,
} = {}) {
  await initStorage(dataDir);

  // Warm up SoundCloud client_id and auto-sync linked account in background
  getClientId()
    .then(async () => {
      const creds = getAccountCredentials();
      if (creds && creds.autoSync !== false) {
        try {
          const synced = await syncFullSoundCloudAccount({
            userId: creds.id,
            oauthToken: creds.oauthToken || null,
          });
          await mergeSoundCloudSync({
            ...synced,
            mode: creds.oauthToken ? 'oauth' : 'public',
            oauthToken: creds.oauthToken || null,
          });
          console.log(`[sync] Auto-synced SoundCloud account @${creds.username}`);
        } catch (err) {
          console.warn('[sync] Startup auto-sync skipped:', err.message);
        }
      }
    })
    .catch((err) => {
      console.warn('[soundcloud] Initial client_id warm-up warning:', err.message);
    });

  const app = createApp({ distDir, port });

  return new Promise((resolve, reject) => {
    const server = app.listen(port, '0.0.0.0', () => {
      const nets = getLocalNetworkUrls(port);
      console.log(`SoundWave running on http://localhost:${port}`);
      if (nets[0]) console.log(`iPhone LAN URL: ${nets[0].url}`);
      resolve({ server, port, primaryUrl: nets[0]?.url || `http://localhost:${port}` });
    });
    server.on('error', reject);
  });
}

// Direct CLI execution (`node server/index.js`)
const isDirectRun =
  process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isDirectRun) {
  startServer().catch((err) => {
    console.error('Failed to start SoundWave server:', err);
    process.exit(1);
  });
}
