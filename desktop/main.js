import { app, BrowserWindow, ipcMain, Menu, nativeTheme, session, shell } from 'electron';
import path from 'path';
import { fileURLToPath } from 'url';
import { startServer } from '../server/index.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const APP_ROOT = path.resolve(__dirname, '..');
const PORT = 3845;

let mainWindow = null;
let serverHandle = null;

// Ensure single instance of SoundWave desktop app
const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });
}

async function ensureServerRunning() {
  const dataDir = path.join(app.getPath('userData'), 'data');
  const distDir = path.join(APP_ROOT, 'dist');
  try {
    serverHandle = await startServer({ port: PORT, dataDir, distDir });
  } catch (err) {
    if (err && err.code === 'EADDRINUSE') {
      // Another local SoundWave server is already listening on port 3845
      console.log(`[desktop] Using existing SoundWave server on port ${PORT}`);
    } else {
      throw err;
    }
  }
}

function createMainWindow() {
  nativeTheme.themeSource = 'dark';
  Menu.setApplicationMenu(null);

  const iconPath = path.join(__dirname, 'icon.ico');

  mainWindow = new BrowserWindow({
    width: 1280,
    height: 840,
    minWidth: 920,
    minHeight: 620,
    title: 'SoundWave — SoundCloud + Моя волна',
    icon: iconPath,
    backgroundColor: '#09090d',
    show: false,
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  mainWindow.once('ready-to-show', () => {
    mainWindow.show();
  });

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('http://') || url.startsWith('https://')) {
      shell.openExternal(url);
    }
    return { action: 'deny' };
  });

  mainWindow.loadURL(`http://127.0.0.1:${PORT}`);

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

// Native SoundCloud Sign-In Window (captures user's own session cookie after they sign in)
ipcMain.handle('soundwave:sc-login', async () => {
  const authPartition = 'persist:soundcloud-auth';
  const authSession = session.fromPartition(authPartition);

  // Check if already logged in first
  const existingCookies = await authSession.cookies.get({
    domain: 'soundcloud.com',
    name: 'oauth_token',
  });
  const existingToken = existingCookies.find((c) => c.value && c.value.length > 10)?.value;
  if (existingToken) {
    return { ok: true, oauthToken: existingToken };
  }

  return new Promise((resolve) => {
    let resolved = false;
    const finish = (payload) => {
      if (resolved) return;
      resolved = true;
      resolve(payload);
    };

    const loginWin = new BrowserWindow({
      width: 520,
      height: 740,
      parent: mainWindow || undefined,
      modal: false,
      title: 'Вход в аккаунт SoundCloud',
      icon: path.join(__dirname, 'icon.ico'),
      backgroundColor: '#111119',
      autoHideMenuBar: true,
      webPreferences: {
        partition: authPartition,
        contextIsolation: true,
        nodeIntegration: false,
      },
    });

    // Standard Chrome UA so SoundCloud sign-in / Google OAuth renders normally
    const chromeUA =
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
    loginWin.webContents.setUserAgent(chromeUA);

    const checkCookies = async () => {
      try {
        const cookies = await authSession.cookies.get({ name: 'oauth_token' });
        const match = cookies.find(
          (c) => c.domain && c.domain.includes('soundcloud.com') && c.value && c.value.length > 10
        );
        if (match) {
          finish({ ok: true, oauthToken: match.value });
          if (!loginWin.isDestroyed()) loginWin.close();
        }
      } catch {
        // ignore transient errors
      }
    };

    const onCookieChanged = (_event, cookie, _cause, removed) => {
      if (!removed && cookie.name === 'oauth_token' && cookie.value && cookie.value.length > 10) {
        if (cookie.domain && cookie.domain.includes('soundcloud.com')) {
          finish({ ok: true, oauthToken: cookie.value });
          if (!loginWin.isDestroyed()) loginWin.close();
        }
      }
    };

    authSession.cookies.on('changed', onCookieChanged);
    loginWin.webContents.on('did-navigate', checkCookies);
    loginWin.webContents.on('did-finish-load', checkCookies);

    loginWin.on('closed', () => {
      authSession.cookies.removeListener('changed', onCookieChanged);
      finish({ cancelled: true });
    });

    loginWin.loadURL('https://soundcloud.com/signin');
  });
});

ipcMain.handle('soundwave:sc-logout', async () => {
  try {
    const authSession = session.fromPartition('persist:soundcloud-auth');
    await authSession.clearStorageData();
  } catch {
    // ignore
  }
  return { ok: true };
});

app.whenReady().then(async () => {
  await ensureServerRunning();
  createMainWindow();
});

app.on('window-all-closed', () => {
  if (serverHandle?.server) {
    try {
      serverHandle.server.close();
    } catch {
      // ignore
    }
  }
  app.quit();
});
