import { packager } from '@electron/packager';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

async function buildExe() {
  const appPaths = await packager({
    dir: ROOT,
    name: 'SoundWave',
    platform: 'win32',
    arch: 'x64',
    out: path.join(ROOT, 'release'),
    overwrite: true,
    asar: false,
    prune: false,
    icon: path.join(ROOT, 'desktop', 'icon.ico'),
    appVersion: '1.1.0',
    win32metadata: {
      CompanyName: 'SoundWave',
      FileDescription: 'SoundWave — SoundCloud + Моя волна',
      ProductName: 'SoundWave',
      OriginalFilename: 'SoundWave.exe',
    },
    ignore: [
      /^\/release($|\/)/,
      /^\/client($|\/)/,
      /^\/scripts($|\/)/,
      /^\/data($|\/)/,
      /\.bat$/,
      /^\/node_modules\/electron($|\/)/,
      /^\/node_modules\/@electron($|\/)/,
      /^\/node_modules\/vite($|\/)/,
      /^\/node_modules\/@vitejs($|\/)/,
      /^\/node_modules\/tailwindcss($|\/)/,
      /^\/node_modules\/@tailwindcss($|\/)/,
      /^\/node_modules\/esbuild($|\/)/,
      /^\/node_modules\/@esbuild($|\/)/,
      /^\/node_modules\/rollup($|\/)/,
      /^\/node_modules\/@rollup($|\/)/,
      /^\/node_modules\/lightningcss($|\/)/,
      /^\/node_modules\/postcss($|\/)/,
    ],
  });

  console.log('Built Windows application:', appPaths);
}

buildExe().catch((err) => {
  console.error('Packaging failed:', err);
  process.exit(1);
});
