import fs from 'fs';
import path from 'path';
import zlib from 'zlib';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = path.resolve(__dirname, '../client/public');
const DESKTOP_DIR = path.resolve(__dirname, '../desktop');

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) {
      c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
    }
  }
  return (c ^ 0xffffffff) >>> 0;
}

function makeChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  const crc = crc32(Buffer.concat([typeBuf, data]));
  crcBuf.writeUInt32BE(crc, 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function encodePng(width, height, rgba) {
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const stride = width * 4 + 1;
  const raw = Buffer.alloc(stride * height);
  for (let y = 0; y < height; y++) {
    raw[y * stride] = 0;
    rgba.copy(raw, y * stride + 1, y * width * 4, (y + 1) * width * 4);
  }

  const idat = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([
    sig,
    makeChunk('IHDR', ihdr),
    makeChunk('IDAT', idat),
    makeChunk('IEND', Buffer.alloc(0)),
  ]);
}

function renderSoundWaveIcon(size, roundedMask = false) {
  const buf = Buffer.alloc(size * size * 4);
  const cx = size / 2;
  const cy = size / 2;
  const maxR = size * 0.48;
  const cornerR = size * 0.22;

  const barHeights = [0.24, 0.44, 0.64, 0.78, 0.56, 0.38, 0.22];
  const barCount = barHeights.length;
  const totalBarSpan = size * 0.56;
  const barStep = totalBarSpan / barCount;
  const barWidth = barStep * 0.54;
  const startX = cx - totalBarSpan / 2 + barStep / 2;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const idx = (y * size + x) * 4;

      // Optional rounded-square mask for Windows .ico / taskbar icon
      let alpha = 255;
      if (roundedMask) {
        const inset = size * 0.04;
        const innerHalf = size / 2 - inset - cornerR;
        const dxBox = Math.max(0, Math.abs(x - cx) - innerHalf);
        const dyBox = Math.max(0, Math.abs(y - cy) - innerHalf);
        const cornerDist = Math.sqrt(dxBox * dxBox + dyBox * dyBox);
        if (cornerDist > cornerR + 1) {
          alpha = 0;
        } else if (cornerDist > cornerR - 1) {
          alpha = Math.round(Math.max(0, Math.min(1, (cornerR + 1 - cornerDist) / 2)) * 255);
        }
      }

      if (alpha === 0) {
        buf[idx] = 0;
        buf[idx + 1] = 0;
        buf[idx + 2] = 0;
        buf[idx + 3] = 0;
        continue;
      }

      const nx = x / size;
      const ny = y / size;
      const dx = (x - cx) / maxR;
      const dy = (y - cy) / maxR;
      const dist = Math.sqrt(dx * dx + dy * dy);

      const glow = Math.max(0, 1 - dist * 0.92);
      const glow2 = Math.pow(glow, 1.8);

      let r = 13 + nx * 16 + glow2 * 242;
      let g = 11 + ny * 10 + glow2 * 78;
      let b = 22 + (1 - nx) * 28 + glow2 * 24;

      const ringDist = Math.abs(dist - 0.78);
      if (ringDist < 0.045) {
        const ringAlpha = (1 - ringDist / 0.045) * 0.45;
        r = r * (1 - ringAlpha) + 255 * ringAlpha;
        g = g * (1 - ringAlpha) + 122 * ringAlpha;
        b = b * (1 - ringAlpha) + 40 * ringAlpha;
      }

      let onBar = false;
      for (let i = 0; i < barCount; i++) {
        const bx = startX + i * barStep;
        const bh = size * 0.58 * barHeights[i];
        const halfW = barWidth / 2;
        const halfH = bh / 2;
        const rx = Math.abs(x - bx);
        const ry = Math.abs(y - cy);
        if (rx <= halfW && ry <= halfH) {
          if (ry <= halfH - halfW) {
            onBar = true;
            break;
          } else {
            const capDy = ry - (halfH - halfW);
            if (rx * rx + capDy * capDy <= halfW * halfW) {
              onBar = true;
              break;
            }
          }
        }
      }

      if (onBar) {
        r = 255;
        g = 255;
        b = 255;
      }

      buf[idx] = Math.max(0, Math.min(255, Math.round(r)));
      buf[idx + 1] = Math.max(0, Math.min(255, Math.round(g)));
      buf[idx + 2] = Math.max(0, Math.min(255, Math.round(b)));
      buf[idx + 3] = alpha;
    }
  }
  return encodePng(size, size, buf);
}

// Encodes multi-resolution Windows ICO using PNG-compressed icon entries
function encodeIco(pngEntries) {
  const count = pngEntries.length;
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0); // reserved
  header.writeUInt16LE(1, 2); // type 1 = ICO
  header.writeUInt16LE(count, 4);

  const dir = Buffer.alloc(count * 16);
  let offset = 6 + count * 16;

  pngEntries.forEach((entry, i) => {
    const base = i * 16;
    dir[base] = entry.size >= 256 ? 0 : entry.size;
    dir[base + 1] = entry.size >= 256 ? 0 : entry.size;
    dir[base + 2] = 0; // palette
    dir[base + 3] = 0; // reserved
    dir.writeUInt16LE(1, base + 4); // planes
    dir.writeUInt16LE(32, base + 6); // bpp
    dir.writeUInt32LE(entry.png.length, base + 8);
    dir.writeUInt32LE(offset, base + 12);
    offset += entry.png.length;
  });

  return Buffer.concat([header, dir, ...pngEntries.map((e) => e.png)]);
}

fs.mkdirSync(PUBLIC_DIR, { recursive: true });
fs.mkdirSync(DESKTOP_DIR, { recursive: true });

fs.writeFileSync(path.join(PUBLIC_DIR, 'apple-touch-icon.png'), renderSoundWaveIcon(180, false));
fs.writeFileSync(path.join(PUBLIC_DIR, 'icon-192.png'), renderSoundWaveIcon(192, false));
fs.writeFileSync(path.join(PUBLIC_DIR, 'icon-512.png'), renderSoundWaveIcon(512, false));

const icoSizes = [16, 32, 48, 64, 128, 256];
const icoBuf = encodeIco(
  icoSizes.map((size) => ({ size, png: renderSoundWaveIcon(size, true) }))
);
fs.writeFileSync(path.join(DESKTOP_DIR, 'icon.ico'), icoBuf);
fs.writeFileSync(path.join(PUBLIC_DIR, 'favicon.ico'), icoBuf);
fs.writeFileSync(path.join(DESKTOP_DIR, 'icon.png'), renderSoundWaveIcon(256, true));
// Apple iOS requires opaque 1024x1024 PNG (no alpha mask)
fs.writeFileSync(path.join(DESKTOP_DIR, 'ios-icon-1024.png'), renderSoundWaveIcon(1024, false));

console.log('Generated SoundWave PNG + Windows ICO + iOS 1024px icons successfully.');
