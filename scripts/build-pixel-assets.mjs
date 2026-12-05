#!/usr/bin/env node
/**
 * Octopath Traveler HD-2D Pixel Art Quantizer & Spotless Magenta Chroma-Key Cleaner
 *
 * Converts raw high-res generated HD-2D pixel art images (solid #FF00FF magenta background)
 * into crisp, true integer-grid transparent PNG sprites:
 *   - 8 Character Archetypes: 128×144 px (assets/art/pixel/archetype_<key>.png)
 *   - 1 Flagship HD-2D Capital: 256×224 px (assets/art/pixel/pixel_capital_hd2d.png)
 *
 * Zero external npm dependencies (uses Node built-in zlib + system ffmpeg for decoding/PNG palette).
 */

import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { deflateSync } from 'node:zlib';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PROJECT_ROOT = path.resolve(__dirname, '..');
const OUT_DIR = path.join(PROJECT_ROOT, 'assets/art/pixel');
const DEFAULT_RAW_DIR =
  process.env.PIXEL_RAW_DIR ||
  '/Users/apple/.gemini/antigravity/brain/865bbc88-d5f9-4351-876e-25204be5dc90';

const ASSET_SPECS = [
  {
    name: 'archetype_emperor',
    rawFile: 'hd2d_archetype_emperor_1796440496881.jpg',
    outW: 128,
    outH: 144,
    padX: 4,
    padTop: 4,
    padBot: 4,
    alignBottom: true,
    maxColors: 128,
  },
  {
    name: 'archetype_general',
    rawFile: 'hd2d_archetype_general_1796440490605.jpg',
    outW: 128,
    outH: 144,
    padX: 4,
    padTop: 4,
    padBot: 4,
    alignBottom: true,
    maxColors: 128,
  },
  {
    name: 'archetype_scholar',
    rawFile: 'hd2d_archetype_scholar_1796440505372.jpg',
    outW: 128,
    outH: 144,
    padX: 4,
    padTop: 4,
    padBot: 4,
    alignBottom: true,
    maxColors: 128,
  },
  {
    name: 'archetype_merchant',
    rawFile: 'hd2d_archetype_merchant_1796440498303.jpg',
    outW: 128,
    outH: 144,
    padX: 4,
    padTop: 4,
    padBot: 4,
    alignBottom: true,
    maxColors: 128,
  },
  {
    name: 'archetype_artisan',
    rawFile: 'hd2d_archetype_artisan_1796440489923.jpg',
    outW: 128,
    outH: 144,
    padX: 4,
    padTop: 4,
    padBot: 4,
    alignBottom: true,
    maxColors: 128,
  },
  {
    name: 'archetype_oracle',
    rawFile: 'hd2d_archetype_oracle_1796440493062.jpg',
    outW: 128,
    outH: 144,
    padX: 4,
    padTop: 4,
    padBot: 4,
    alignBottom: true,
    maxColors: 128,
  },
  {
    name: 'archetype_warden',
    rawFile: 'hd2d_archetype_warden_1796440493940.jpg',
    outW: 128,
    outH: 144,
    padX: 4,
    padTop: 4,
    padBot: 4,
    alignBottom: true,
    maxColors: 128,
  },
  {
    name: 'archetype_pioneer',
    rawFile: 'hd2d_archetype_pioneer_1796440490606.jpg',
    outW: 128,
    outH: 144,
    padX: 4,
    padTop: 4,
    padBot: 4,
    alignBottom: true,
    maxColors: 128,
  },
  {
    name: 'pixel_capital_hd2d',
    rawFile: 'hd2d_pixel_capital_1796440491842.jpg',
    outW: 256,
    outH: 224,
    padX: 4,
    padTop: 4,
    padBot: 4,
    alignBottom: false,
    maxColors: 192,
  },
];

// ---------------------------------------------------------------------------
// 1. Image Decode via ffmpeg (any JPG/PNG/WebP -> raw RGBA Buffer)
// ---------------------------------------------------------------------------
function probeDimensions(filePath) {
  const out = execFileSync(
    'ffprobe',
    ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height', '-of', 'csv=p=0:s=x', filePath],
    { encoding: 'utf8' }
  ).trim();
  const [wStr, hStr] = out.split('x');
  return { w: parseInt(wStr, 10), h: parseInt(hStr, 10) };
}

function decodeToRgba(filePath) {
  const { w, h } = probeDimensions(filePath);
  const raw = execFileSync(
    'ffmpeg',
    ['-v', 'error', '-i', filePath, '-f', 'rawvideo', '-pix_fmt', 'rgba', '-'],
    { maxBuffer: w * h * 4 + 1024 * 1024 }
  );
  if (raw.length !== w * h * 4) {
    throw new Error(`Unexpected RGBA buffer size for ${filePath}: got ${raw.length}, expected ${w * h * 4}`);
  }
  return { w, h, data: new Uint8Array(raw.buffer, raw.byteOffset, raw.byteLength) };
}

// ---------------------------------------------------------------------------
// 2. Spotless Magenta Chroma-Key, Interior Hole Keying & 2-Pass Edge Despill
// ---------------------------------------------------------------------------
function magentaScore(r, g, b) {
  return Math.min(r, b) - g;
}

function colorDist(r, g, b, br, bg, bb) {
  const dr = r - br;
  const dg = g - bg;
  const db = b - bb;
  return Math.sqrt(dr * dr + dg * dg + db * db);
}

function keyOutMagenta(w, h, data) {
  // Sample average of 4 corners for exact background magenta reference
  const corners = [
    0,
    (w - 1) * 4,
    ((h - 1) * w) * 4,
    ((h - 1) * w + (w - 1)) * 4,
  ];
  let br = 0;
  let bg = 0;
  let bb = 0;
  for (const idx of corners) {
    br += data[idx];
    bg += data[idx + 1];
    bb += data[idx + 2];
  }
  br /= 4;
  bg /= 4;
  bb /= 4;

  const total = w * h;
  const isBg = new Uint8Array(total);
  const queue = new Int32Array(total);
  let qHead = 0;
  let qTail = 0;

  const isExteriorMagenta = (idx) => {
    const o = idx * 4;
    const r = data[o];
    const g = data[o + 1];
    const b = data[o + 2];
    const ms = magentaScore(r, g, b);
    if (ms > 85 && r > 170 && b > 170 && g < 120) return true;
    if (ms > 36 && r > 110 && b > 110 && g < 165 && colorDist(r, g, b, br, bg, bb) < 175) return true;
    return false;
  };

  // Seed BFS from all 4 image edges
  const tryEnqueue = (x, y) => {
    const idx = y * w + x;
    if (isBg[idx]) return;
    if (isExteriorMagenta(idx)) {
      isBg[idx] = 1;
      queue[qTail++] = idx;
    }
  };

  for (let x = 0; x < w; x++) {
    tryEnqueue(x, 0);
    tryEnqueue(x, h - 1);
  }
  for (let y = 0; y < h; y++) {
    tryEnqueue(0, y);
    tryEnqueue(w - 1, y);
  }

  // BFS exterior flood fill (4-connected)
  while (qHead < qTail) {
    const idx = queue[qHead++];
    const x = idx % w;
    const y = (idx - x) / w;
    if (x > 0) tryEnqueue(x - 1, y);
    if (x < w - 1) tryEnqueue(x + 1, y);
    if (y > 0) tryEnqueue(x, y - 1);
    if (y < h - 1) tryEnqueue(x, y + 1);
  }

  // Catch enclosed bright-magenta holes (between legs, inside scepter/arms/columns)
  qHead = 0;
  qTail = 0;
  for (let i = 0; i < total; i++) {
    if (isBg[i]) continue;
    const o = i * 4;
    const r = data[o];
    const g = data[o + 1];
    const b = data[o + 2];
    const ms = magentaScore(r, g, b);
    // Very strict interior seed so royal purple/amethyst robes are NEVER touched
    if (r > 195 && b > 195 && g < 82 && ms > 125) {
      isBg[i] = 1;
      queue[qTail++] = i;
    }
  }
  // Grow interior magenta seeds through their immediate anti-aliased fringe
  while (qHead < qTail) {
    const idx = queue[qHead++];
    const x = idx % w;
    const y = (idx - x) / w;
    const neighbors = [
      x > 0 ? idx - 1 : -1,
      x < w - 1 ? idx + 1 : -1,
      y > 0 ? idx - w : -1,
      y < h - 1 ? idx + w : -1,
    ];
    for (const ni of neighbors) {
      if (ni < 0 || isBg[ni]) continue;
      const o = ni * 4;
      const r = data[o];
      const g = data[o + 1];
      const b = data[o + 2];
      const ms = magentaScore(r, g, b);
      if (ms > 44 && r > 125 && b > 125 && g < 150) {
        isBg[ni] = 1;
        queue[qTail++] = ni;
      }
    }
  }

  // Apply alpha=0 to background
  for (let i = 0; i < total; i++) {
    if (isBg[i]) {
      data[i * 4 + 3] = 0;
    }
  }

  // 2-Pass Edge Erode + Despill on high-res silhouette boundary (eliminates JPEG ringing fringe)
  for (let pass = 0; pass < 2; pass++) {
    const toErase = [];
    for (let y = 1; y < h - 1; y++) {
      for (let x = 1; x < w - 1; x++) {
        const idx = y * w + x;
        const o = idx * 4;
        if (data[o + 3] === 0) continue;

        let touchesBg = false;
        for (let dy = -1; dy <= 1 && !touchesBg; dy++) {
          for (let dx = -1; dx <= 1; dx++) {
            if (dx === 0 && dy === 0) continue;
            if (data[((y + dy) * w + (x + dx)) * 4 + 3] === 0) {
              touchesBg = true;
              break;
            }
          }
        }
        if (!touchesBg) continue;

        const r = data[o];
        const g = data[o + 1];
        const b = data[o + 2];
        const ms = magentaScore(r, g, b);

        // Bright or medium magenta-tinted halo pixel on edge -> erase cleanly
        if (ms > 24 && r > 95 && b > 95) {
          toErase.push(idx);
          continue;
        }
        // Subtle pink spill on dark outline pixel -> despill toward Octopath dark-sepia
        if (ms > 8) {
          const cap = Math.min(255, g + 10);
          data[o] = Math.min(r, cap + Math.round((r - cap) * 0.25));
          data[o + 2] = Math.min(b, cap + Math.round((b - cap) * 0.25));
        }
      }
    }
    for (const idx of toErase) {
      data[idx * 4 + 3] = 0;
    }
  }
}

// ---------------------------------------------------------------------------
// 3. Tight Bounding Box & Crisp Pixel-Art Cell Resampler
// ---------------------------------------------------------------------------
function computeBBox(w, h, data) {
  let minX = w;
  let minY = h;
  let maxX = -1;
  let maxY = -1;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (data[(y * w + x) * 4 + 3] > 0) {
        if (x < minX) minX = x;
        if (y < minY) minY = y;
        if (x > maxX) maxX = x;
        if (y > maxY) maxY = y;
      }
    }
  }
  return { minX, minY, maxX, maxY, bw: maxX - minX + 1, bh: maxY - minY + 1 };
}

function quantizeToGrid(srcW, srcH, srcData, spec) {
  const bbox = computeBBox(srcW, srcH, srcData);
  const { outW, outH, padX, padTop, padBot, alignBottom } = spec;
  const availW = outW - padX * 2;
  const availH = outH - padTop - padBot;

  const scale = Math.min(availW / bbox.bw, availH / bbox.bh);
  const dstDrawW = bbox.bw * scale;
  const dstDrawH = bbox.bh * scale;

  const offsetX = Math.floor((outW - dstDrawW) / 2);
  const offsetY = alignBottom
    ? Math.floor(outH - padBot - dstDrawH)
    : Math.floor((outH - dstDrawH) / 2);

  const out = new Uint8Array(outW * outH * 4);

  for (let ty = 0; ty < outH; ty++) {
    const sy0f = (ty - offsetY) / scale + bbox.minY;
    const sy1f = (ty + 1 - offsetY) / scale + bbox.minY;
    const sy0 = Math.max(0, Math.floor(sy0f));
    const sy1 = Math.min(srcH, Math.ceil(sy1f));
    if (sy1 <= sy0) continue;

    for (let tx = 0; tx < outW; tx++) {
      const sx0f = (tx - offsetX) / scale + bbox.minX;
      const sx1f = (tx + 1 - offsetX) / scale + bbox.minX;
      const sx0 = Math.max(0, Math.floor(sx0f));
      const sx1 = Math.min(srcW, Math.ceil(sx1f));
      if (sx1 <= sx0) continue;

      let totalCount = 0;
      let opaqueCount = 0;
      let darkCount = 0;
      const opaqueSamples = [];
      const darkSamples = [];

      const cx = (sx0f + sx1f) * 0.5;
      const cy = (sy0f + sy1f) * 0.5;

      for (let sy = sy0; sy < sy1; sy++) {
        for (let sx = sx0; sx < sx1; sx++) {
          totalCount++;
          const o = (sy * srcW + sx) * 4;
          if (srcData[o + 3] === 0) continue;
          opaqueCount++;
          const r = srcData[o];
          const g = srcData[o + 1];
          const b = srcData[o + 2];
          const lum = 0.299 * r + 0.587 * g + 0.114 * b;
          const dist2 = (sx + 0.5 - cx) ** 2 + (sy + 0.5 - cy) ** 2;
          const entry = { r, g, b, lum, dist2 };
          opaqueSamples.push(entry);
          if (lum < 62) {
            darkCount++;
            darkSamples.push(entry);
          }
        }
      }

      // Binary crisp alpha threshold (zero fuzzy semi-transparent pixels!)
      if (totalCount === 0 || opaqueCount / totalCount < 0.46) continue;

      // Preserve crisp 1px dark-sepia outlines when outline occupies >= 36% of cell
      const pool = darkCount / opaqueCount >= 0.36 && darkSamples.length > 0 ? darkSamples : opaqueSamples;

      // Pick the central-weighted medoid color (crisp pixel art without blurry averaging!)
      // Sort by luminance and pick median cluster around cell center
      pool.sort((a, b) => a.dist2 - b.dist2);
      const topK = pool.slice(0, Math.max(1, Math.min(pool.length, 9)));
      topK.sort((a, b) => a.lum - b.lum);
      const chosen = topK[Math.floor(topK.length / 2)];

      const dstO = (ty * outW + tx) * 4;
      out[dstO] = chosen.r;
      out[dstO + 1] = chosen.g;
      out[dstO + 2] = chosen.b;
      out[dstO + 3] = 255;
    }
  }

  // Post-downscale cleanup: remove isolated 1px stray dust + final magenta edge guard
  const eraseList = [];
  for (let y = 0; y < outH; y++) {
    for (let x = 0; x < outW; x++) {
      const o = (y * outW + x) * 4;
      if (out[o + 3] === 0) continue;

      let opaqueNeighbors = 0;
      let touchesTrans = false;
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          if (dx === 0 && dy === 0) continue;
          const nx = x + dx;
          const ny = y + dy;
          if (nx < 0 || ny < 0 || nx >= outW || ny >= outH) {
            touchesTrans = true;
            continue;
          }
          if (out[(ny * outW + nx) * 4 + 3] > 0) opaqueNeighbors++;
          else touchesTrans = true;
        }
      }
      if (opaqueNeighbors <= 1) {
        eraseList.push(o);
        continue;
      }

      if (touchesTrans) {
        const r = out[o];
        const g = out[o + 1];
        const b = out[o + 2];
        const ms = magentaScore(r, g, b);
        if (ms > 18 && r > 125 && b > 125) {
          // Despill completely to neutral dark-sepia outline
          const lum = Math.min(54, Math.round(0.299 * r + 0.587 * g + 0.114 * b));
          out[o] = Math.min(255, Math.round(lum * 1.12));
          out[o + 1] = Math.round(lum * 0.85);
          out[o + 2] = Math.round(lum * 0.80);
        } else if (ms > 10) {
          const cap = Math.min(255, g + 10);
          out[o] = Math.min(r, cap);
          out[o + 2] = Math.min(b, cap);
        }
      }
    }
  }
  for (const o of eraseList) {
    out[o + 3] = 0;
  }

  return out;
}

// ---------------------------------------------------------------------------
// 4. Minimal Pure-Node PNG Encoder (RGBA 32-bit, Paeth/Sub filter, zlib level 9)
// ---------------------------------------------------------------------------
const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    t[n] = c >>> 0;
  }
  return t;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function encodeRgbaPng(w, h, rgba) {
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const stride = w * 4;
  const raw = Buffer.alloc((stride + 1) * h);
  for (let y = 0; y < h; y++) {
    const rowStart = y * (stride + 1);
    raw[rowStart] = 1; // Sub filter for great pixel-art compression
    for (let x = 0; x < stride; x++) {
      const cur = rgba[y * stride + x];
      const left = x >= 4 ? rgba[y * stride + x - 4] : 0;
      raw[rowStart + 1 + x] = (cur - left) & 0xff;
    }
  }

  const compressed = deflateSync(raw, { level: 9 });
  return Buffer.concat([
    sig,
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', compressed),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

// Optimize PNG into crisp indexed palette PNG (zero dithering, 100% binary alpha, ~50% smaller!)
function optimizePalettePng(rgbaPngPath, outPath, maxColors) {
  const palPath = `${rgbaPngPath}.pal.png`;
  try {
    execFileSync(
      'ffmpeg',
      [
        '-v', 'error', '-y',
        '-i', rgbaPngPath,
        '-vf', `palettegen=max_colors=${maxColors}:reserve_transparent=1:stats_mode=single`,
        palPath,
      ],
      { stdio: 'ignore' }
    );
    execFileSync(
      'ffmpeg',
      [
        '-v', 'error', '-y',
        '-i', rgbaPngPath,
        '-i', palPath,
        '-lavfi', 'paletteuse=dither=none:alpha_threshold=128',
        '-compression_level', '9',
        outPath,
      ],
      { stdio: 'ignore' }
    );
    const rgbaSize = statSync(rgbaPngPath).size;
    const palSize = statSync(outPath).size;
    if (palSize >= rgbaSize) {
      writeFileSync(outPath, readFileSync(rgbaPngPath));
    }
  } finally {
    if (existsSync(palPath)) {
      execFileSync('rm', ['-f', palPath]);
    }
    if (rgbaPngPath !== outPath && existsSync(rgbaPngPath)) {
      execFileSync('rm', ['-f', rgbaPngPath]);
    }
  }
}

// ---------------------------------------------------------------------------
// 5. Audit Function (Verifies 0 Magenta Fringe Pixels!)
// ---------------------------------------------------------------------------
function auditSprite(w, h, data) {
  let opaque = 0;
  let fringeCount = 0;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const o = (y * w + x) * 4;
      if (data[o + 3] === 0) continue;
      opaque++;
      let isEdge = false;
      for (let dy = -1; dy <= 1 && !isEdge; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const nx = x + dx;
          const ny = y + dy;
          if (nx < 0 || ny < 0 || nx >= w || ny >= h || data[(ny * w + nx) * 4 + 3] === 0) {
            isEdge = true;
            break;
          }
        }
      }
      if (isEdge) {
        const r = data[o];
        const g = data[o + 1];
        const b = data[o + 2];
        if (magentaScore(r, g, b) > 22 && r > 120 && b > 120) {
          fringeCount++;
        }
      }
    }
  }
  return { opaque, fringeCount };
}

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------
function main() {
  mkdirSync(OUT_DIR, { recursive: true });
  let totalBytes = 0;
  let anyFringe = 0;

  for (const spec of ASSET_SPECS) {
    const rawPath = path.join(DEFAULT_RAW_DIR, spec.rawFile);
    if (!existsSync(rawPath)) {
      throw new Error(`Missing raw image: ${rawPath}`);
    }

    const { w, h, data } = decodeToRgba(rawPath);
    keyOutMagenta(w, h, data);
    const quantized = quantizeToGrid(w, h, data, spec);
    const { opaque, fringeCount } = auditSprite(spec.outW, spec.outH, quantized);
    anyFringe += fringeCount;

    const tmpRgbaPath = path.join(OUT_DIR, `.${spec.name}.rgba.tmp.png`);
    const finalPath = path.join(OUT_DIR, `${spec.name}.png`);
    writeFileSync(tmpRgbaPath, encodeRgbaPng(spec.outW, spec.outH, quantized));
    optimizePalettePng(tmpRgbaPath, finalPath, spec.maxColors);

    const bytes = statSync(finalPath).size;
    totalBytes += bytes;
    console.log(
      `[pixel-assets] ${spec.name}.png -> ${spec.outW}x${spec.outH} | ${(bytes / 1024).toFixed(1)} KB | opaque=${opaque}px | magentaFringe=${fringeCount}`
    );
  }

  console.log(
    `[pixel-assets] ALL ${ASSET_SPECS.length} sprites built -> Total ${(totalBytes / 1024).toFixed(1)} KB | Total magenta fringe=${anyFringe}`
  );
  if (anyFringe > 0) {
    console.error(`[pixel-assets] ERROR: Found ${anyFringe} magenta fringe pixels!`);
    process.exit(1);
  }
}

main();
