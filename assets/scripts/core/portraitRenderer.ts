import { canvasRoundRect, create2DCanvas, get2DContext } from './canvas2d';
import { STAT_META } from './gameData';
import { getAgeMultiplier } from './gameEngine';
import { t, tr } from './i18n';
import { Lang, PersonCard, Rarity, StatKey } from './types';

/**
 * Character Chart & Portrait Key Utilities:
 * - Deterministic portrait cache key (`getStablePortraitKey`)
 * - 6-Stat Hexagonal Mini Radar (TCG cards) & Full Radar (Dossier)
 * - Lifespan Peak-Age Growth Curve (Dossier)
 * - Lightweight placeholder headshot/fullbody fallback while pixel atlases decode
 */

export const HEADSHOT_SIZE = 240;
export const FULLBODY_W = 280;
export const FULLBODY_H = 380;

const RADAR_KEYS: readonly StatKey[] = ['leadership', 'might', 'intellect', 'craft', 'commerce', 'vitality'];

export function getStablePortraitKey(card: PersonCard): string {
  const a = card.appearance;
  const appSig = a ? `${a.faceIdx}:${a.bodyIdx}:${a.headgear}:${a.harmonyIdx}` : 'auto';
  return `${card.templateId ?? card.uid}|${card.rarity}|${appSig}`;
}

function tracePoly(ctx: CanvasRenderingContext2D, pts: readonly [number, number][]): void {
  ctx.beginPath();
  for (let i = 0; i < pts.length; i++) {
    if (i === 0) ctx.moveTo(pts[i][0], pts[i][1]);
    else ctx.lineTo(pts[i][0], pts[i][1]);
  }
  ctx.closePath();
}

function drawPlaceholderPortrait(w: number, h: number, rarity: Rarity): HTMLCanvasElement {
  const canvas = create2DCanvas(w, h);
  const ctx = get2DContext(canvas);
  const top = rarity === 'SS' ? '#3a2208' : rarity === 'S' ? '#2c1248' : rarity === 'A' ? '#0c2f42' : '#292218';
  const bot = rarity === 'SS' ? '#170d03' : rarity === 'S' ? '#140824' : rarity === 'A' ? '#071824' : '#15110b';
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, top);
  g.addColorStop(1, bot);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = rarity === 'SS' ? 'rgba(253,224,71,0.32)' : 'rgba(255,244,214,0.22)';
  ctx.beginPath();
  ctx.arc(w * 0.5, h * 0.38, Math.min(w, h) * 0.16, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(w * 0.5, h * 0.84, Math.min(w, h) * 0.28, Math.PI, Math.PI * 2);
  ctx.fill();
  return canvas;
}

export function renderHeadshotCanvas(card: PersonCard, size = 180): HTMLCanvasElement {
  const s = Math.max(48, Math.round(size));
  return drawPlaceholderPortrait(s, s, card.rarity);
}

export function renderFullBodyCanvas(card: PersonCard, w = 220, h = 300): HTMLCanvasElement {
  return drawPlaceholderPortrait(Math.max(64, Math.round(w)), Math.max(96, Math.round(h)), card.rarity);
}

export function renderMiniRadarCanvas(card: PersonCard, size = 120, lang?: Lang): HTMLCanvasElement {
  const sPx = Math.max(48, Math.round(size));
  const canvas = create2DCanvas(sPx, sPx);
  const ctx = get2DContext(canvas);
  const sc = sPx / 60;
  const cx = sPx * 0.5;
  const cy = sPx * 0.5;
  const r = 19 * sc;
  const pt = (i: number, frac: number): [number, number] => {
    const a = -Math.PI / 2 + (i * Math.PI * 2) / 6;
    return [cx + Math.cos(a) * r * frac, cy + Math.sin(a) * r * frac];
  };

  const isDark = card.rarity === 'A' || card.rarity === 'S' || card.rarity === 'SS';
  const fills: Record<Rarity, string> = {
    SS: 'rgba(251,191,36,0.55)', S: 'rgba(192,132,252,0.52)', A: 'rgba(34,211,238,0.5)',
    B: 'rgba(59,130,246,0.42)', C: 'rgba(180,120,40,0.38)',
  };
  const strokes: Record<Rarity, string> = {
    SS: '#fde047', S: '#d8b4fe', A: '#67e8f9', B: '#2563eb', C: '#b45309',
  };

  ctx.strokeStyle = isDark ? 'rgba(255,255,255,0.22)' : 'rgba(100,116,139,0.26)';
  for (const [frac, lw] of [[1, 0.9], [0.5, 0.6]] as const) {
    ctx.lineWidth = lw * sc;
    tracePoly(ctx, RADAR_KEYS.map((_, i) => pt(i, frac)));
    ctx.stroke();
  }

  ctx.fillStyle = fills[card.rarity];
  ctx.strokeStyle = strokes[card.rarity];
  ctx.lineWidth = 1.4 * sc;
  ctx.lineJoin = 'round';
  tracePoly(ctx, RADAR_KEYS.map((k, i) => pt(i, Math.min(1, Math.max(0.18, card.peakStats[k] / 100)))));
  ctx.fill();
  ctx.stroke();

  ctx.save();
  ctx.fillStyle = isDark ? 'rgba(203,213,225,0.22)' : 'rgba(148,163,184,0.24)';
  ctx.strokeStyle = isDark ? 'rgba(203,213,225,0.58)' : 'rgba(100,116,139,0.58)';
  ctx.lineWidth = 0.9 * sc;
  ctx.setLineDash([1.8 * sc, 1.4 * sc]);
  tracePoly(ctx, RADAR_KEYS.map((k, i) => pt(i, Math.min(1, Math.max(0.14, card.stats[k] / 100)))));
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  ctx.fillStyle = isDark ? 'rgba(255,255,255,0.82)' : '#475569';
  ctx.font = `800 ${(6.2 * sc).toFixed(1)}px Inter, -apple-system, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  RADAR_KEYS.forEach((k, i) => {
    const [lx, ly] = pt(i, 1.32);
    ctx.fillText(t(STAT_META[k].short, lang), lx, ly);
  });
  return canvas;
}

export function renderFullRadarCanvas(card: PersonCard, lang: Lang, w = 512, h = 372): HTMLCanvasElement {
  const cw = Math.max(128, Math.round(w));
  const ch = Math.max(96, Math.round(h));
  const canvas = create2DCanvas(cw, ch);
  const ctx = get2DContext(canvas);
  const s = Math.min(cw / 256, ch / 186);

  ctx.save();
  ctx.translate((cw - 256 * s) / 2, (ch - 186 * s) / 2);
  ctx.scale(s, s);

  const cx = 128;
  const cy = 94;
  const pointAt = (i: number, frac: number): [number, number] => {
    const a = -Math.PI / 2 + (i * Math.PI * 2) / 6;
    return [cx + Math.cos(a) * 56 * frac, cy + Math.sin(a) * 56 * frac];
  };

  ctx.strokeStyle = '#e4dccb';
  ctx.lineWidth = 1;
  for (const frac of [0.33, 0.66, 1]) {
    tracePoly(ctx, RADAR_KEYS.map((_, i) => pointAt(i, frac)));
    ctx.stroke();
  }
  ctx.strokeStyle = '#ebe4d6';
  RADAR_KEYS.forEach((_, i) => {
    const [ax, ay] = pointAt(i, 1);
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(ax, ay);
    ctx.stroke();
  });

  const fillCol = card.rarity === 'SS' ? 'rgba(217,119,6,0.34)' : card.rarity === 'S' ? 'rgba(124,58,237,0.3)' : card.rarity === 'A' ? 'rgba(8,145,178,0.32)' : 'rgba(37,99,235,0.24)';
  const strokeCol = card.rarity === 'SS' ? '#d97706' : card.rarity === 'S' ? '#7c3aed' : card.rarity === 'A' ? '#0891b2' : '#2563eb';

  ctx.fillStyle = fillCol;
  ctx.strokeStyle = strokeCol;
  ctx.lineWidth = 2;
  ctx.lineJoin = 'round';
  tracePoly(ctx, RADAR_KEYS.map((k, i) => pointAt(i, Math.min(1.06, Math.max(0.12, card.peakStats[k] / 100)))));
  ctx.fill();
  ctx.stroke();

  const curPts = RADAR_KEYS.map((k, i) => pointAt(i, Math.min(1.06, Math.max(0.1, card.stats[k] / 100))));
  ctx.save();
  ctx.fillStyle = 'rgba(148,163,184,0.28)';
  ctx.strokeStyle = '#94a3b8';
  ctx.lineWidth = 1.4;
  ctx.setLineDash([3, 2.5]);
  tracePoly(ctx, curPts);
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  ctx.fillStyle = 'rgba(148,163,184,0.72)';
  for (const [px, py] of curPts) {
    ctx.beginPath();
    ctx.arc(px, py, 2.2, 0, Math.PI * 2);
    ctx.fill();
  }

  const mainFont = '800 9.5px Inter, -apple-system, sans-serif';
  const subFont = '700 8.2px Inter, -apple-system, sans-serif';
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';

  RADAR_KEYS.forEach((k, i) => {
    const [x, y] = pointAt(i, 1.32);
    const peakVal = card.peakStats[k];
    const curVal = card.stats[k];
    const anchor = i === 1 || i === 2 ? 'start' : i === 4 || i === 5 ? 'end' : 'middle';
    const dx = i === 1 || i === 2 ? -10 : i === 4 || i === 5 ? 10 : 0;
    const mainTxt = `${t(STAT_META[k].short, lang)} ${peakVal}`;
    const subTxt = curVal < peakVal ? `/${curVal}` : '';
    ctx.font = mainFont;
    const mainW = ctx.measureText(mainTxt).width;
    ctx.font = subFont;
    const subW = subTxt ? ctx.measureText(subTxt).width : 0;
    const baseX = anchor === 'start' ? x + dx : anchor === 'end' ? x + dx - mainW - subW : x + dx - (mainW + subW) / 2;
    ctx.font = mainFont;
    ctx.fillStyle = peakVal >= 85 ? '#b45309' : '#1e293b';
    ctx.fillText(mainTxt, baseX, y);
    if (subTxt) {
      ctx.font = subFont;
      ctx.fillStyle = 'rgba(100,116,139,0.56)';
      ctx.fillText(subTxt, baseX + mainW, y + 0.3);
    }
  });

  ctx.restore();
  return canvas;
}

export function renderAgeCurveCanvas(card: PersonCard, w = 580, h = 152, lang?: Lang): HTMLCanvasElement {
  const cw = Math.max(160, Math.round(w));
  const ch = Math.max(56, Math.round(h));
  const canvas = create2DCanvas(cw, ch);
  const ctx = get2DContext(canvas);
  const s = ch / 76;
  const pad = 18 * s;
  const plotW = Math.max(40, cw - pad * 2);
  const maxAge = Math.max(12, card.lifespan);
  const xFor = (age: number) => pad + (Math.min(maxAge, Math.max(0, age)) / maxAge) * plotW;
  const yFor = (mul: number) => (58 - (mul - 0.3) * 52) * s;
  const pX0 = xFor(card.peakStart);
  const pX1 = xFor(card.peakEnd);
  const peakCenter = Math.max(pad + 42 * s, Math.min(cw - pad - 42 * s, (pX0 + pX1) / 2));

  ctx.fillStyle = '#b45309';
  ctx.font = `800 ${(8.5 * s).toFixed(1)}px Inter, -apple-system, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(tr('card.peak_curve_label', { start: card.peakStart, end: card.peakEnd }, lang), peakCenter, 11 * s);

  ctx.fillStyle = 'rgba(245,158,11,0.18)';
  ctx.beginPath();
  canvasRoundRect(ctx, pX0, 16 * s, Math.max(4 * s, pX1 - pX0), 42 * s, 4 * s);
  ctx.fill();

  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = Math.max(1, s);
  ctx.beginPath();
  ctx.moveTo(pad, 58 * s);
  ctx.lineTo(cw - pad, 58 * s);
  ctx.stroke();

  const step = Math.max(1, Math.floor(maxAge / 28));
  ctx.strokeStyle = '#d97706';
  ctx.lineWidth = 2.3 * s;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  for (let a = 0; a <= maxAge; a += step) {
    const x = xFor(a);
    const y = yFor(getAgeMultiplier({ ...card, currentAge: a, isAscendedSpirit: false }));
    if (a === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.lineTo(xFor(maxAge), yFor(getAgeMultiplier({ ...card, currentAge: maxAge, isAscendedSpirit: false })));
  ctx.stroke();

  ctx.fillStyle = '#dc2626';
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 1.5 * s;
  ctx.beginPath();
  ctx.arc(xFor(card.currentAge), yFor(getAgeMultiplier(card)), 4.5 * s, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#64748b';
  ctx.font = `700 ${(8.5 * s).toFixed(1)}px Inter, -apple-system, sans-serif`;
  ctx.textAlign = 'left';
  ctx.fillText('0y', pad, 70 * s);
  ctx.textAlign = 'right';
  ctx.fillText(`${card.lifespan}y`, cw - pad, 70 * s);
  return canvas;
}
