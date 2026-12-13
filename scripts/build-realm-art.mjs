#!/usr/bin/env node
/**
 * Chronicle Polis — HD-2D Realm Continent, World Entities & Volumetric Props Packer
 *
 * Packs Nano Banana raw renders into production game assets:
 *  1. assets/art/continent_diorama.jpg (792x1000 high-quality painterly HD-2D continent)
 *  2. assets/art/pixel/realm_world_sprites.png (256x128, 4x2x64px RGBA animated caravans/scouts/ships/eagles)
 *  3. assets/art/pixel/realm_clouds_props.png (384x192, 4x2x96px RGBA painterly clouds & world landmarks)
 *
 * Zero external npm dependencies (uses system ffmpeg + Node built-in zlib).
 */

import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { deflateSync } from 'node:zlib';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PROJECT_ROOT = path.resolve(__dirname, '..');
const BRAIN_DIR =
  process.env.NB_BRAIN_DIR ||
  '/Users/apple/.gemini/antigravity/brain/4531ae91-0b28-4748-8602-8fa7ff349f93';

const ART_DIR = path.join(PROJECT_ROOT, 'assets/art');
const PIXEL_DIR = path.join(ART_DIR, 'pixel');
mkdirSync(PIXEL_DIR, { recursive: true });

// ---------------------------------------------------------------------------
// PNG + ffmpeg helpers
// ---------------------------------------------------------------------------

function decodeImageRgba(imgPath) {
  const probe = execFileSync(
    'ffprobe',
    ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height', '-of', 'csv=p=0:s=x', imgPath],
    { encoding: 'utf8' }
  ).trim();
  const [wStr, hStr] = probe.split('x');
  const w = Number(wStr);
  const h = Number(hStr);
  const buf = execFileSync(
    'ffmpeg',
    ['-v', 'error', '-i', imgPath, '-f', 'rawvideo', '-pix_fmt', 'rgba', '-'],
    { maxBuffer: 128 * 1024 * 1024 }
  );
  return { w, h, data: new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength) };
}

const CRC_TABLE = new Uint32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  CRC_TABLE[n] = c >>> 0;
}
function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function pngChunk(type, data) {
  const typeBuf = Buffer.from(type, 'ascii');
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(data.length, 0);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([lenBuf, typeBuf, data, crcBuf]);
}
function encodeRgbaPng(w, h, rgba) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  const raw = Buffer.alloc((w * 4 + 1) * h);
  for (let y = 0; y < h; y++) {
    raw[y * (w * 4 + 1)] = 0;
    Buffer.from(rgba.buffer, rgba.byteOffset + y * w * 4, w * 4).copy(raw, y * (w * 4 + 1) + 1);
  }
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', deflateSync(raw, { level: 9 })),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

function magentaScore(r, g, b) {
  return Math.min(r, b) - g;
}
function colorDist(r, g, b, br, bg, bb) {
  const dr = r - br;
  const dg = g - bg;
  const db = b - bb;
  return Math.sqrt(dr * dr + dg * dg + db * db);
}

/**
 * Flood-fill chroma key for pure #FF00FF magenta with enclosed-hole cleanup and
 * gentle 2-pass edge despill (preserves light pastel cherry blossoms and warm lantern glows).
 */
function keyOutMagenta(w, h, data, opts = { preservePastelPink: false }) {
  const corners = [0, (w - 1) * 4, (h - 1) * w * 4, ((h - 1) * w + (w - 1)) * 4];
  let br = 0, bg = 0, bb = 0;
  for (const idx of corners) {
    br += data[idx];
    bg += data[idx + 1];
    bb += data[idx + 2];
  }
  br /= 4; bg /= 4; bb /= 4;

  const total = w * h;
  const isBg = new Uint8Array(total);
  const queue = new Int32Array(total);
  let qHead = 0, qTail = 0;

  const maxGExt = opts.preservePastelPink ? 112 : 128;
  const isExtBg = (idx) => {
    const o = idx * 4;
    const r = data[o], g = data[o + 1], b = data[o + 2];
    const ms = magentaScore(r, g, b);
    if (ms > 72 && r > 155 && b > 155 && g < maxGExt) return true;
    if (ms > 40 && r > 115 && b > 115 && g < maxGExt + 16 && colorDist(r, g, b, br, bg, bb) < 165) return true;
    return false;
  };

  const enq = (x, y) => {
    const idx = y * w + x;
    if (isBg[idx]) return;
    if (isExtBg(idx)) {
      isBg[idx] = 1;
      queue[qTail++] = idx;
    }
  };

  for (let x = 0; x < w; x++) { enq(x, 0); enq(x, h - 1); }
  for (let y = 0; y < h; y++) { enq(0, y); enq(w - 1, y); }
  while (qHead < qTail) {
    const idx = queue[qHead++];
    const x = idx % w;
    const y = (idx - x) / w;
    if (x > 0) enq(x - 1, y);
    if (x < w - 1) enq(x + 1, y);
    if (y > 0) enq(x, y - 1);
    if (y < h - 1) enq(x, y + 1);
  }

  // Enclosed bright magenta holes (between spokes, legs, sails, archway openings)
  qHead = 0; qTail = 0;
  for (let i = 0; i < total; i++) {
    if (isBg[i]) continue;
    const o = i * 4;
    const r = data[o], g = data[o + 1], b = data[o + 2];
    if (r > 180 && b > 180 && g < 85 && magentaScore(r, g, b) > 105) {
      isBg[i] = 1;
      queue[qTail++] = i;
    }
  }
  while (qHead < qTail) {
    const idx = queue[qHead++];
    const x = idx % w;
    const y = (idx - x) / w;
    for (const ni of [
      x > 0 ? idx - 1 : -1,
      x < w - 1 ? idx + 1 : -1,
      y > 0 ? idx - w : -1,
      y < h - 1 ? idx + w : -1,
    ]) {
      if (ni < 0 || isBg[ni]) continue;
      const o = ni * 4;
      const r = data[o], g = data[o + 1], b = data[o + 2];
      if (magentaScore(r, g, b) > 46 && r > 125 && b > 125 && g < maxGExt + 10) {
        isBg[ni] = 1;
        queue[qTail++] = ni;
      }
    }
  }

  for (let i = 0; i < total; i++) {
    if (isBg[i]) data[i * 4 + 3] = 0;
  }

  // 2-pass edge fringe cleanup & magenta despill
  for (let pass = 0; pass < 2; pass++) {
    const erase = [];
    for (let y = 1; y < h - 1; y++) {
      for (let x = 1; x < w - 1; x++) {
        const idx = y * w + x;
        const o = idx * 4;
        if (data[o + 3] === 0) continue;
        let touches = false;
        for (let dy = -1; dy <= 1 && !touches; dy++) {
          for (let dx = -1; dx <= 1; dx++) {
            if ((dx || dy) && data[((y + dy) * w + (x + dx)) * 4 + 3] === 0) {
              touches = true;
              break;
            }
          }
        }
        if (!touches) continue;
        const r = data[o], g = data[o + 1], b = data[o + 2];
        const ms = magentaScore(r, g, b);
        if (ms > 28 && r > 105 && b > 105 && g < maxGExt) {
          erase.push(idx);
        } else if (ms > 12 && g < maxGExt + 18) {
          const cap = Math.min(255, g + 10);
          data[o] = Math.min(r, cap + Math.round((r - cap) * 0.2));
          data[o + 2] = Math.min(b, cap + Math.round((b - cap) * 0.2));
        }
      }
    }
    for (const idx of erase) data[idx * 4 + 3] = 0;
  }
}

function findSplitCuts(w, h, data, count, vertical) {
  const dim = vertical ? w : h;
  const other = vertical ? h : w;
  const cuts = [0];
  for (let i = 1; i < count; i++) {
    const ideal = Math.round((dim * i) / count);
    const rad = Math.round(dim * 0.08);
    let bestPos = ideal;
    let bestScore = Infinity;
    for (let p = Math.max(1, ideal - rad); p <= Math.min(dim - 1, ideal + rad); p++) {
      let opaque = 0;
      for (let q = 0; q < other; q++) {
        const x = vertical ? p : q;
        const y = vertical ? q : p;
        if (data[(y * w + x) * 4 + 3] > 0) opaque++;
      }
      const score = opaque * 1000 + Math.abs(p - ideal);
      if (score < bestScore) {
        bestScore = score;
        bestPos = p;
      }
    }
    cuts.push(bestPos);
  }
  cuts.push(dim);
  return cuts;
}

function getOpaqueBBox(w, data, x0, y0, x1, y1) {
  let minX = x1, minY = y1, maxX = x0 - 1, maxY = y0 - 1;
  for (let y = y0; y < y1; y++) {
    for (let x = x0; x < x1; x++) {
      if (data[(y * w + x) * 4 + 3] > 0) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  if (maxX < minX) return null;
  return { minX, minY, maxX, maxY, bw: maxX - minX + 1, bh: maxY - minY + 1 };
}

/** Crisp area-sampled premultiplied-alpha box downscale for clean anti-aliased RGBA edges. */
function blitBoxArea(srcW, srcData, box, dstW, dstData, dstX, dstY, drawW, drawH, crispAlpha = false) {
  const scaleX = box.bw / drawW;
  const scaleY = box.bh / drawH;
  for (let dy = 0; dy < drawH; dy++) {
    const sy0 = box.minY + dy * scaleY;
    const sy1 = box.minY + (dy + 1) * scaleY;
    const iy0 = Math.max(box.minY, Math.floor(sy0));
    const iy1 = Math.min(box.maxY, Math.ceil(sy1) - 1);
    for (let dx = 0; dx < drawW; dx++) {
      const sx0 = box.minX + dx * scaleX;
      const sx1 = box.minX + (dx + 1) * scaleX;
      const ix0 = Math.max(box.minX, Math.floor(sx0));
      const ix1 = Math.min(box.maxX, Math.ceil(sx1) - 1);

      let sumR = 0, sumG = 0, sumB = 0, sumA = 0, count = 0;
      for (let sy = iy0; sy <= iy1; sy++) {
        for (let sx = ix0; sx <= ix1; sx++) {
          const o = (sy * srcW + sx) * 4;
          const a = srcData[o + 3] / 255;
          sumR += srcData[o] * a;
          sumG += srcData[o + 1] * a;
          sumB += srcData[o + 2] * a;
          sumA += a;
          count++;
        }
      }
      if (count === 0 || sumA <= 0.001) continue;
      const avgA = sumA / count;
      if (crispAlpha && avgA < 0.42) continue;

      const tx = dstX + dx;
      const ty = dstY + dy;
      if (tx < 0 || ty < 0 || tx >= dstW) continue;
      const to = (ty * dstW + tx) * 4;
      dstData[to] = Math.min(255, Math.round(sumR / sumA));
      dstData[to + 1] = Math.min(255, Math.round(sumG / sumA));
      dstData[to + 2] = Math.min(255, Math.round(sumB / sumA));
      dstData[to + 3] = crispAlpha ? 255 : Math.min(255, Math.round(avgA * 255));
    }
  }
}

// 1. Pack Painterly HD-2D Continent Terrain -> assets/art/continent_diorama.jpg (792x1000)
function packContinentDiorama() {
  const rawPath = path.join(BRAIN_DIR, 'nb_continent_hd2d_v2_1797130287754.jpg');
  if (!existsSync(rawPath)) {
    throw new Error(`Missing continent raw file: ${rawPath}`);
  }
  const outPath = path.join(ART_DIR, 'continent_diorama.jpg');
  // 864x1152 -> scale to 792x1056 (Lanczos) -> crop centered vertically to 792x1000 (keeps snowpeaks + harbor bay!)
  execFileSync(
    'ffmpeg',
    [
      '-v', 'error', '-y',
      '-i', rawPath,
      '-vf', 'scale=792:1056:flags=lanczos,crop=792:1000:0:28',
      '-q:v', '2',
      outPath,
    ],
    { stdio: 'inherit' }
  );
  console.log(`[realm-art] Packed continent_diorama.jpg (792x1000, ${(statSync(outPath).size / 1024).toFixed(1)} KB)`);
}

// 2. Pack Animated Overworld Entities -> assets/art/pixel/realm_world_sprites.png (256x128, 4x2x64px)
function packWorldSprites() {
  const rawPath = path.join(BRAIN_DIR, 'nb_realm_world_sprites_1797130132471.jpg');
  if (!existsSync(rawPath)) {
    throw new Error(`Missing world sprites raw file: ${rawPath}`);
  }
  const { w, h, data } = decodeImageRgba(rawPath);
  keyOutMagenta(w, h, data, { preservePastelPink: false });

  const colCuts = findSplitCuts(w, h, data, 4, true);
  const rowCuts = findSplitCuts(w, h, data, 2, false);
  const cellSize = 64;
  const outW = cellSize * 4;
  const outH = cellSize * 2;
  const outRgba = new Uint8Array(outW * outH * 4);

  // Pairwise scale normalization so each 2-frame animation (cols 0+1, cols 2+3) has identical size!
  for (let r = 0; r < 2; r++) {
    for (let pair = 0; pair < 2; pair++) {
      const c0 = pair * 2;
      const c1 = pair * 2 + 1;
      const b0 = getOpaqueBBox(w, data, colCuts[c0], rowCuts[r], colCuts[c0 + 1], rowCuts[r + 1]);
      const b1 = getOpaqueBBox(w, data, colCuts[c1], rowCuts[r], colCuts[c1 + 1], rowCuts[r + 1]);
      const maxDim = Math.max(1, b0 ? Math.max(b0.bw, b0.bh) : 1, b1 ? Math.max(b1.bw, b1.bh) : 1);
      const innerMax = cellSize - 6;
      const scale = innerMax / maxDim;

      for (const [col, box] of [[c0, b0], [c1, b1]]) {
        if (!box) continue;
        const dw = Math.max(1, Math.round(box.bw * scale));
        const dh = Math.max(1, Math.round(box.bh * scale));
        const dx = col * cellSize + Math.round((cellSize - dw) * 0.5);
        // Center birds vertically; ground/water entities anchor near bottom of cell
        const isBird = r === 1 && pair === 1;
        const dy = isBird
          ? r * cellSize + Math.round((cellSize - dh) * 0.5)
          : r * cellSize + cellSize - 4 - dh;
        blitBoxArea(w, data, box, outW, outRgba, dx, Math.max(r * cellSize + 2, dy), dw, dh, true);
      }
    }
  }

  const outPath = path.join(PIXEL_DIR, 'realm_world_sprites.png');
  writeFileSync(outPath, encodeRgbaPng(outW, outH, outRgba));
  console.log(`[realm-art] Packed realm_world_sprites.png (${outW}x${outH}, ${(statSync(outPath).size / 1024).toFixed(1)} KB)`);
}

// 3. Pack Painterly Clouds & Landmarks -> assets/art/pixel/realm_clouds_props.png (384x192, 4x2x96px)
function packCloudsAndProps() {
  const rawPath = path.join(BRAIN_DIR, 'nb_realm_clouds_props_1797130134709.jpg');
  if (!existsSync(rawPath)) {
    throw new Error(`Missing clouds/props raw file: ${rawPath}`);
  }
  const { w, h, data } = decodeImageRgba(rawPath);
  keyOutMagenta(w, h, data, { preservePastelPink: true });

  const colCuts = findSplitCuts(w, h, data, 4, true);
  const rowCuts = findSplitCuts(w, h, data, 2, false);
  const cellSize = 96;
  const outW = cellSize * 4;
  const outH = cellSize * 2;
  const outRgba = new Uint8Array(outW * outH * 4);

  for (let r = 0; r < 2; r++) {
    for (let c = 0; c < 4; c++) {
      const box = getOpaqueBBox(w, data, colCuts[c], rowCuts[r], colCuts[c + 1], rowCuts[r + 1]);
      if (!box) continue;
      const innerMax = cellSize - 6;
      const scale = Math.min(innerMax / box.bw, innerMax / box.bh);
      const dw = Math.max(1, Math.round(box.bw * scale));
      const dh = Math.max(1, Math.round(box.bh * scale));
      const dx = c * cellSize + Math.round((cellSize - dw) * 0.5);
      const dy = r === 0
        ? r * cellSize + Math.round((cellSize - dh) * 0.5)
        : r * cellSize + cellSize - 4 - dh;
      blitBoxArea(w, data, box, outW, outRgba, dx, Math.max(r * cellSize + 2, dy), dw, dh, false);
    }
  }

  const outPath = path.join(PIXEL_DIR, 'realm_clouds_props.png');
  writeFileSync(outPath, encodeRgbaPng(outW, outH, outRgba));
  console.log(`[realm-art] Packed realm_clouds_props.png (${outW}x${outH}, ${(statSync(outPath).size / 1024).toFixed(1)} KB)`);
}

packContinentDiorama();
packWorldSprites();
packCloudsAndProps();
