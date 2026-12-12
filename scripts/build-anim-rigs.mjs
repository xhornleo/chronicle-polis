#!/usr/bin/env node
/**
 * Chronicle Polis — Nano Banana Articulated Pixel Animation & Modular Rig Sheet Processor
 *
 * Cleans #FF00FF magenta backgrounds (flood-fill + enclosed holes + 2-pass edge despill),
 * slices 2x2 unit combat animation sheets into crisp 4-frame horizontal strips (320x80),
 * and slices the 4x3 modular hero bone-rig parts sheet into a clean 4x3 atlas (256x192, 64x64 cells).
 *
 * Zero external npm dependencies (uses system ffmpeg + Node built-in zlib).
 */

import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { deflateSync } from 'node:zlib';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PROJECT_ROOT = path.resolve(__dirname, '..');
const SCRATCH_DIR =
  process.env.NB_SCRATCH_DIR ||
  '/Users/apple/.gemini/antigravity/brain/4531ae91-0b28-4748-8602-8fa7ff349f93/scratch';
const OUT_DIR = path.join(PROJECT_ROOT, 'assets/art/pixel');
mkdirSync(OUT_DIR, { recursive: true });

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

function writeIndexedPng(w, h, rgba, outPath, maxColors = 96) {
  const tmpRgba = `${outPath}.rgba.tmp.png`;
  const palPath = `${outPath}.pal.tmp.png`;
  writeFileSync(tmpRgba, encodeRgbaPng(w, h, rgba));
  try {
    execFileSync(
      'ffmpeg',
      ['-v', 'error', '-y', '-i', tmpRgba, '-vf', `palettegen=max_colors=${maxColors}:reserve_transparent=1:stats_mode=single`, palPath],
      { stdio: 'ignore' }
    );
    execFileSync(
      'ffmpeg',
      ['-v', 'error', '-y', '-i', tmpRgba, '-i', palPath, '-lavfi', 'paletteuse=dither=none:alpha_threshold=128', '-compression_level', '9', outPath],
      { stdio: 'ignore' }
    );
    if (statSync(outPath).size >= statSync(tmpRgba).size) {
      writeFileSync(outPath, readFileSync(tmpRgba));
    }
  } finally {
    if (existsSync(palPath)) execFileSync('rm', ['-f', palPath]);
    if (existsSync(tmpRgba)) execFileSync('rm', ['-f', tmpRgba]);
  }
}

// ---------------------------------------------------------------------------
// Chroma-Key Magenta Cleanup + Valley-Guided Slicer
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

  const isExtBg = (idx) => {
    const o = idx * 4;
    const r = data[o], g = data[o + 1], b = data[o + 2];
    const ms = magentaScore(r, g, b);
    if (ms > 72 && r > 155 && b > 155 && g < 126) return true;
    if (ms > 36 && r > 110 && b > 110 && g < 152 && colorDist(r, g, b, br, bg, bb) < 175) return true;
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

  // Enclosed bright magenta holes (between legs, bows, handles)
  qHead = 0; qTail = 0;
  for (let i = 0; i < total; i++) {
    if (isBg[i]) continue;
    const o = i * 4;
    const r = data[o], g = data[o + 1], b = data[o + 2];
    if (r > 175 && b > 175 && g < 95 && magentaScore(r, g, b) > 95) {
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
      if (magentaScore(r, g, b) > 42 && r > 120 && b > 120 && g < 148) {
        isBg[ni] = 1;
        queue[qTail++] = ni;
      }
    }
  }

  for (let i = 0; i < total; i++) {
    if (isBg[i]) data[i * 4 + 3] = 0;
  }

  // 2-Pass edge erode + despill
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
        if (ms > 24 && r > 96 && b > 96 && g < 138) {
          erase.push(idx);
        } else if (ms > 10 && g < 148) {
          const cap = Math.min(255, g + 10);
          data[o] = Math.min(r, cap + Math.round((r - cap) * 0.25));
          data[o + 2] = Math.min(b, cap + Math.round((b - cap) * 0.25));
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

function blitBoxNearest(srcW, srcData, box, dstW, dstData, dstX, dstY, drawW, drawH) {
  for (let dy = 0; dy < drawH; dy++) {
    const sy = box.minY + Math.min(box.bh - 1, Math.floor(((dy + 0.5) * box.bh) / drawH));
    for (let dx = 0; dx < drawW; dx++) {
      const sx = box.minX + Math.min(box.bw - 1, Math.floor(((dx + 0.5) * box.bw) / drawW));
      const so = (sy * srcW + sx) * 4;
      if (srcData[so + 3] < 128) continue;
      const tx = dstX + dx;
      const ty = dstY + dy;
      if (tx < 0 || ty < 0 || tx >= dstW) continue;
      const to = (ty * dstW + tx) * 4;
      dstData[to] = srcData[so];
      dstData[to + 1] = srcData[so + 1];
      dstData[to + 2] = srcData[so + 2];
      dstData[to + 3] = 255;
    }
  }
}

function processUnitAnimSheet(rawFile, outName, frameSize = 80) {
  const rawPath = path.join(SCRATCH_DIR, rawFile);
  if (!existsSync(rawPath)) {
    console.warn(`[anim-rigs] Missing ${rawPath}, skipping`);
    return;
  }
  const { w, h, data } = decodeImageRgba(rawPath);
  keyOutMagenta(w, h, data);

  const colCuts = findSplitCuts(w, h, data, 2, true);
  const rowCuts = findSplitCuts(w, h, data, 2, false);
  const boxes = [];
  for (let r = 0; r < 2; r++) {
    for (let c = 0; c < 2; c++) {
      boxes.push(getOpaqueBBox(w, data, colCuts[c], rowCuts[r], colCuts[c + 1], rowCuts[r + 1]));
    }
  }

  // Normalize scale across all 4 frames using the max height/width so unit size NEVER jumps between frames!
  let maxDim = 1;
  for (const b of boxes) {
    if (b) maxDim = Math.max(maxDim, b.bw, b.bh);
  }
  const innerMax = frameSize - 6;
  const stripW = frameSize * 4;
  const stripH = frameSize;
  const outRgba = new Uint8Array(stripW * stripH * 4);

  for (let i = 0; i < 4; i++) {
    const b = boxes[i];
    if (!b) continue;
    const scale = innerMax / maxDim;
    const dw = Math.max(1, Math.round(b.bw * scale));
    const dh = Math.max(1, Math.round(b.bh * scale));
    // Anchor bottom-center cleanly at y = frameSize - 3 so feet never float/sink!
    const dx = i * frameSize + Math.round((frameSize - dw) * 0.5);
    const dy = frameSize - 3 - dh;
    blitBoxNearest(w, data, b, stripW, outRgba, dx, Math.max(2, dy), dw, dh);
  }

  const outPath = path.join(OUT_DIR, outName);
  writeIndexedPng(stripW, stripH, outRgba, outPath, 96);
  console.log(`[anim-rigs] Packed ${outName} (${stripW}x${stripH}, ${(statSync(outPath).size / 1024).toFixed(1)} KB)`);
}

function processRigPartsAtlas(rawFile, outName, cols = 4, rows = 3, cellSize = 64) {
  const rawPath = path.join(SCRATCH_DIR, rawFile);
  if (!existsSync(rawPath)) {
    console.warn(`[anim-rigs] Missing ${rawPath}, skipping`);
    return;
  }
  const { w, h, data } = decodeImageRgba(rawPath);
  keyOutMagenta(w, h, data);

  const colCuts = findSplitCuts(w, h, data, cols, true);
  const rowCuts = findSplitCuts(w, h, data, rows, false);
  const outW = cols * cellSize;
  const outH = rows * cellSize;
  const outRgba = new Uint8Array(outW * outH * 4);

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const b = getOpaqueBBox(w, data, colCuts[c], rowCuts[r], colCuts[c + 1], rowCuts[r + 1]);
      if (!b) continue;
      const maxCell = cellSize - 6;
      const scale = Math.min(maxCell / b.bw, maxCell / b.bh);
      const dw = Math.max(1, Math.round(b.bw * scale));
      const dh = Math.max(1, Math.round(b.bh * scale));
      const dx = c * cellSize + Math.round((cellSize - dw) * 0.5);
      const dy = r * cellSize + Math.round((cellSize - dh) * 0.5);
      blitBoxNearest(w, data, b, outW, outRgba, dx, dy, dw, dh);
    }
  }

  const outPath = path.join(OUT_DIR, outName);
  writeIndexedPng(outW, outH, outRgba, outPath, 112);
  console.log(`[anim-rigs] Packed ${outName} (${outW}x${outH}, ${(statSync(outPath).size / 1024).toFixed(1)} KB)`);
}

processUnitAnimSheet('nb_unit_shield_sheet.png', 'unit_shield_anim.png', 80);
processUnitAnimSheet('nb_unit_cavalry_sheet.png', 'unit_cavalry_anim.png', 88);
processUnitAnimSheet('nb_unit_archer_sheet.png', 'unit_archer_anim.png', 80);
processUnitAnimSheet('nb_unit_boss_sheet.png', 'unit_boss_anim.png', 96);
processRigPartsAtlas('nb_hero_rig_parts.png', 'hero_rig_parts.png', 4, 3, 64);
