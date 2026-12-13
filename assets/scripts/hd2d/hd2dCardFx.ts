import { Rarity } from '../core/types';
import { CanvasTextureCache } from './canvasTextureBridge';
import { Hd2dStage } from './hd2dStage';
import { PIXI } from './ttPixiAdapter';

export type CardFxStageMode = 'hidden' | 'foil' | 'tearing' | 'burst' | 'reveal';

export interface CardFxRect {
  uid?: string;
  idx?: number;
  rarity: Rarity;
  x: number;
  y: number;
  w: number;
  h: number;
  revealed?: boolean;
}

export interface CardFxUpdateInput {
  mode: CardFxStageMode;
  cardRects?: readonly CardFxRect[];
  focusX?: number;
  focusY?: number;
  highlightRarity?: Rarity;
}

interface BurstParticle {
  sp: PIXI.Sprite;
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  g: number;
  rot: number;
  s0: number;
  elapsed: number;
  dur: number;
}

const MAX_HALOS = 8;
const MAX_GLINTS = 12;
const BURST_POOL = 64;
const clamp = (v: number, lo: number, hi: number) => (v < lo ? lo : v > hi ? hi : v);

function addStops(g: CanvasGradient, stops: readonly (readonly [number, string])[]): CanvasGradient {
  for (const [o, c] of stops) g.addColorStop(o, c);
  return g;
}

const isStage = (t: Hd2dStage | PIXI.Container): t is Hd2dStage =>
  'sanctumLayer' in t && typeof (t as Hd2dStage).onResize === 'function';

export class Hd2dCardFxLayer {
  private readonly texCache = new CanvasTextureCache(10);
  private readonly unsubResize?: () => void;

  public readonly root = new PIXI.Container();
  private readonly sunburstPrimary: PIXI.Sprite;
  private readonly sunburstSecondary: PIXI.Sprite;
  private readonly flashOverlay: PIXI.Sprite;
  private readonly flashFlare: PIXI.Sprite;
  private readonly haloSprites: PIXI.Sprite[] = [];
  private readonly foilSprites: PIXI.Sprite[] = [];
  private readonly glintSprites: PIXI.Sprite[] = [];
  private readonly burstPool: BurstParticle[] = [];

  private logicalW: number;
  private logicalH: number;
  private timeSec = 0;
  private flashAlpha = 0;
  private flashColor = 0xfef08a;
  private flashCenterX: number;
  private flashCenterY: number;
  private burstPulse = 0;
  private cursor = 0;
  private destroyed = false;

  constructor(target: Hd2dStage | PIXI.Container, logicalW?: number, logicalH?: number) {
    const stageRef = isStage(target) ? target : null;
    const parent = stageRef ? stageRef.sanctumLayer : (target as PIXI.Container);
    this.logicalW = Math.max(1, logicalW ?? (stageRef ? stageRef.logicalW : 390));
    this.logicalH = Math.max(1, logicalH ?? (stageRef ? stageRef.logicalH : 844));
    this.flashCenterX = this.logicalW * 0.5;
    this.flashCenterY = this.logicalH * 0.44;

    const texSunburst = this.texCache.getOrCreate('hd2d_card_sunburst', 192, 192, 1, false, (ctx, w, h) => {
      const c = w * 0.5;
      ctx.fillStyle = addStops(ctx.createRadialGradient(c, c, 4, c, c, c * 0.85), [
        [0, 'rgba(255,255,255,0.58)'], [0.28, 'rgba(255,248,224,0.28)'], [0.7, 'rgba(255,232,168,0.08)'], [1, 'rgba(255,220,140,0)'],
      ]);
      ctx.fillRect(0, 0, w, h);
      ctx.translate(c, c);
      for (let i = 0; i < 16; i++) {
        ctx.save();
        ctx.rotate((i / 16) * Math.PI * 2);
        const len = c * (i % 2 === 0 ? 0.98 : 0.82);
        const spread = Math.tan(i % 2 === 0 ? 0.115 : 0.068) * len;
        ctx.fillStyle = addStops(ctx.createLinearGradient(0, 0, len, 0), [
          [0, 'rgba(255,255,255,0.44)'], [0.35, 'rgba(255,250,228,0.24)'], [0.75, 'rgba(255,238,180,0.08)'], [1, 'rgba(255,238,180,0)'],
        ]);
        ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(len, -spread); ctx.lineTo(len, spread); ctx.closePath(); ctx.fill();
        ctx.restore();
      }
    });

    const texHalo = this.texCache.getOrCreate('hd2d_card_halo', 128, 180, 1, false, (ctx, w, h) => {
      ctx.save();
      ctx.translate(w * 0.5, h * 0.5);
      ctx.scale(1, h / w);
      ctx.fillStyle = addStops(ctx.createRadialGradient(0, 0, w * 0.22, 0, 0, w * 0.52), [
        [0, 'rgba(255,255,255,0.04)'], [0.45, 'rgba(255,255,255,0.48)'], [0.72, 'rgba(255,250,235,0.24)'], [1, 'rgba(255,240,200,0)'],
      ]);
      ctx.beginPath(); ctx.arc(0, 0, w * 0.52, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
      const ix = w * 0.14, iy = h * 0.11, rw = w - ix * 2, rh = h - iy * 2;
      ctx.save();
      ctx.shadowColor = 'rgba(255,255,255,0.95)'; ctx.shadowBlur = 12;
      ctx.strokeStyle = 'rgba(255,255,255,0.88)'; ctx.lineWidth = 3.5;
      ctx.beginPath(); ctx.roundRect(ix, iy, rw, rh, 12); ctx.stroke();
      ctx.restore();
      ctx.globalCompositeOperation = 'destination-out';
      ctx.fillStyle = 'rgba(0,0,0,0.82)';
      ctx.beginPath(); ctx.roundRect(ix + 3, iy + 3, rw - 6, rh - 6, 9); ctx.fill();
      ctx.globalCompositeOperation = 'source-over';
    });

    // Pre-baked diagonal holographic sheen sprite (0 per-frame Graphics triangulation or vertex uploads!)
    const texFoil = this.texCache.getOrCreate('hd2d_card_foil_sheen', 96, 144, 1, false, (ctx, w, h) => {
      ctx.save();
      ctx.beginPath(); ctx.roundRect(4, 4, w - 8, h - 8, 8); ctx.clip();
      const g = ctx.createLinearGradient(0, 0, w, h);
      g.addColorStop(0.24, 'rgba(255,255,255,0)');
      g.addColorStop(0.42, 'rgba(255,248,220,0.22)');
      g.addColorStop(0.50, 'rgba(255,255,255,0.52)');
      g.addColorStop(0.58, 'rgba(255,248,220,0.22)');
      g.addColorStop(0.76, 'rgba(255,255,255,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
      ctx.restore();
    });

    const texStar = this.texCache.getOrCreate('hd2d_card_star4', 40, 40, 1, false, (ctx, w, h) => {
      const c = w * 0.5;
      ctx.fillStyle = addStops(ctx.createRadialGradient(c, c, 0, c, c, c), [[0, 'rgba(255,255,255,1)'], [0.32, 'rgba(255,248,214,0.58)'], [1, 'rgba(255,230,150,0)']]);
      ctx.fillRect(0, 0, w, h);
      ctx.translate(c, c); ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.moveTo(0, -17); ctx.quadraticCurveTo(2.4, -2.4, 17, 0); ctx.quadraticCurveTo(2.4, 2.4, 0, 17); ctx.quadraticCurveTo(-2.4, 2.4, -17, 0); ctx.quadraticCurveTo(-2.4, -2.4, 0, -17); ctx.fill();
    });

    const texDiamond = this.texCache.getOrCreate('hd2d_card_diamond', 32, 32, 1, false, (ctx, w, h) => {
      const c = w * 0.5;
      ctx.fillStyle = addStops(ctx.createRadialGradient(c, c, 0, c, c, c * 0.9), [[0, 'rgba(255,255,255,0.96)'], [0.42, 'rgba(255,255,255,0.36)'], [1, 'rgba(255,255,255,0)']]);
      ctx.fillRect(0, 0, w, h);
      ctx.translate(c, c); ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.moveTo(0, -11); ctx.lineTo(7, 0); ctx.lineTo(0, 11); ctx.lineTo(-7, 0); ctx.closePath(); ctx.fill();
    });

    const texFlash = this.texCache.getOrCreate('hd2d_card_flash', 128, 128, 1, false, (ctx, w, h) => {
      const c = w * 0.5;
      ctx.fillStyle = addStops(ctx.createRadialGradient(c, c, 0, c, c, c), [[0, 'rgba(255,255,255,1)'], [0.28, 'rgba(255,252,232,0.72)'], [0.62, 'rgba(255,234,168,0.24)'], [1, 'rgba(255,220,130,0)']]);
      ctx.fillRect(0, 0, w, h);
    });

    const mkAdd = (tex: PIXI.Texture, vis = true) => {
      const sp = new PIXI.Sprite(tex);
      sp.anchor.set(0.5);
      sp.blendMode = PIXI.BLEND_MODES.ADD;
      sp.visible = vis;
      return sp;
    };

    this.root.name = 'hd2dCardFxLayer';
    this.root.visible = false;
    this.sunburstPrimary = mkAdd(texSunburst);
    this.sunburstSecondary = mkAdd(texSunburst);

    const haloGroup = new PIXI.Container();
    const foilGroup = new PIXI.Container();
    for (let i = 0; i < MAX_HALOS; i++) {
      const h = mkAdd(texHalo, false); haloGroup.addChild(h); this.haloSprites.push(h);
      const f = mkAdd(texFoil, false); foilGroup.addChild(f); this.foilSprites.push(f);
    }

    const glintGroup = new PIXI.Container();
    for (let i = 0; i < MAX_GLINTS; i++) {
      const sp = mkAdd(texStar, false); glintGroup.addChild(sp); this.glintSprites.push(sp);
    }

    const burstGroup = new PIXI.Container();
    for (let i = 0; i < BURST_POOL; i++) {
      const sp = mkAdd(i % 2 === 0 ? texStar : texDiamond, false);
      burstGroup.addChild(sp);
      this.burstPool.push({ sp, active: false, x: 0, y: 0, vx: 0, vy: 0, g: 220, rot: 0, s0: 0.5, elapsed: 0, dur: 0.7 });
    }

    this.flashOverlay = new PIXI.Sprite(PIXI.Texture.WHITE);
    this.flashOverlay.blendMode = PIXI.BLEND_MODES.ADD;
    this.flashOverlay.visible = false;
    this.flashFlare = mkAdd(texFlash, false);

    this.root.addChild(this.sunburstPrimary, this.sunburstSecondary, haloGroup, foilGroup, glintGroup, burstGroup, this.flashFlare, this.flashOverlay);
    parent.addChild(this.root);
    this.resize(this.logicalW, this.logicalH);
    if (stageRef) this.unsubResize = stageRef.onResize((w, h) => this.resize(w, h));
  }

  public burstAt(x: number, y: number, rarity: Rarity, count?: number): void {
    if (this.destroyed) return;
    const pal =
      rarity === 'SS' ? [0xffffff, 0xfef08a, 0xfbbf24, 0xf59e0b]
      : rarity === 'S' ? [0xffffff, 0xf3e8ff, 0xd8b4fe, 0xa855f7]
      : rarity === 'A' ? [0xffffff, 0xa5f3fc, 0x22d3ee, 0x06b6d4]
      : [0xffffff, 0xe0f2fe, 0x7dd3fc, 0x60a5fa];
    const n = clamp(count ?? (rarity === 'SS' ? 34 : rarity === 'S' ? 24 : rarity === 'A' ? 16 : 12), 4, BURST_POOL);
    const spdBase = rarity === 'SS' ? 245 : rarity === 'S' ? 210 : 170;

    for (let i = 0; i < n; i++) {
      const s = this.burstPool[this.cursor];
      this.cursor = (this.cursor + 1) % BURST_POOL;
      const ang = (i / n) * Math.PI * 2 + Math.sin(i * 12.9898 + this.timeSec * 19.3) * 0.24;
      const spd = spdBase * (0.48 + (((i * 37) % 100) / 100) * 0.92);
      s.active = true; s.x = x; s.y = y; s.vx = Math.cos(ang) * spd; s.vy = Math.sin(ang) * spd - 48;
      s.g = 240 + (i % 4) * 35; s.rot = (i % 2 === 0 ? 1 : -1) * (2.2 + (i % 5) * 1.1);
      s.s0 = (rarity === 'SS' ? 0.62 : 0.5) + (i % 4) * 0.14; s.elapsed = 0; s.dur = 0.58 + (i % 6) * 0.11;
      s.sp.visible = true; s.sp.position.set(x, y); s.sp.tint = pal[i % pal.length]; s.sp.scale.set(s.s0); s.sp.alpha = 1; s.sp.rotation = ang;
    }

    this.flashCenterX = x; this.flashCenterY = y;
    this.flashColor = rarity === 'SS' ? 0xfef08a : rarity === 'S' ? 0xd8b4fe : rarity === 'A' ? 0x67e8f9 : 0xbae6fd;
    this.flashAlpha = Math.max(this.flashAlpha, rarity === 'SS' ? 0.54 : rarity === 'S' ? 0.44 : 0.28);
    this.burstPulse = Math.max(this.burstPulse, rarity === 'SS' ? 1 : rarity === 'S' ? 0.8 : 0.55);
  }

  public triggerPackBurst(cx: number, cy: number, rarity: Rarity): void {
    this.burstAt(cx, cy, rarity, rarity === 'SS' ? 42 : rarity === 'S' ? 32 : 22);
  }

  public setVisible(visible: boolean): void { this.root.visible = visible; }

  public clear(): void {
    this.flashAlpha = 0; this.burstPulse = 0;
    this.flashOverlay.visible = false; this.flashFlare.visible = false;
    this.haloSprites.forEach((h) => (h.visible = false));
    this.foilSprites.forEach((f) => (f.visible = false));
    this.glintSprites.forEach((g) => (g.visible = false));
    this.burstPool.forEach((p) => { p.active = false; p.sp.visible = false; });
  }

  public resize(logicalW: number, logicalH: number): void {
    if (this.destroyed) return;
    this.logicalW = Math.max(1, logicalW);
    this.logicalH = Math.max(1, logicalH);
    this.flashOverlay.position.set(0, 0);
    this.flashOverlay.width = this.logicalW;
    this.flashOverlay.height = this.logicalH;
  }

  public update(dt: number, input: CardFxUpdateInput): void {
    if (this.destroyed) return;
    const cDt = clamp(Number.isFinite(dt) ? dt : 0, 0, 0.05);
    this.timeSec += cDt;
    if (input.mode === 'hidden') { this.root.visible = false; return; }
    this.root.visible = true;

    const cards = input.cardRects ?? [];
    const fx = input.focusX ?? this.logicalW * 0.5;
    const fy = input.focusY ?? this.logicalH * (input.mode === 'reveal' ? 0.44 : 0.42);
    let hasSS = false, hasS = false;
    for (const c of cards) { if (c.rarity === 'SS') hasSS = true; else if (c.rarity === 'S') hasS = true; }
    const topRarity: Rarity = input.highlightRarity ?? (hasSS ? 'SS' : hasS ? 'S' : 'B');

    this.updateSunburst(input.mode, fx, fy, topRarity, hasSS, hasS);
    this.updateCardEffects(input.mode, cards);
    this.updateBursts(cDt);
    this.updateFlash(cDt);
  }

  private updateSunburst(mode: CardFxStageMode, fx: number, fy: number, top: Rarity, hasSS: boolean, hasS: boolean): void {
    const pulse = 0.88 + 0.12 * Math.sin(this.timeSec * 2.2);
    const isReveal = mode === 'reveal';
    const baseDiam = isReveal ? Math.min(this.logicalW * 0.78, this.logicalH * 0.36) : Math.max(this.logicalW, this.logicalH) * 0.8;
    const [pTint, sTint, pA, sA, sc] =
      mode === 'foil' ? [0xfbbf24, 0x9333ea, 0.22, 0.14, 0.9]
      : mode === 'tearing' ? [0xfef08a, 0xf59e0b, 0.34, 0.22, 1.06]
      : mode === 'burst' ? (top === 'S' ? [0xd8b4fe, 0x9333ea, 0.52, 0.34, 1.18] : [0xfef08a, 0xf59e0b, 0.52, 0.34, 1.18])
      : hasSS || top === 'SS' ? [0xfbbf24, 0xc084fc, 0.21, 0, 1.0]
      : hasS || top === 'S' ? [0xc084fc, 0xf59e0b, 0.2, 0, 1.0]
      : [0xf59e0b, 0x7c3aed, 0.14, 0, 1.0];

    const boost = 1 + this.burstPulse * 0.6;
    const fast = mode === 'tearing' || mode === 'burst';
    const d1 = baseDiam * sc * (0.96 + 0.06 * pulse);
    this.sunburstPrimary.position.set(fx, fy);
    this.sunburstPrimary.width = d1; this.sunburstPrimary.height = d1;
    this.sunburstPrimary.rotation = this.timeSec * (fast ? 0.55 : 0.16);
    this.sunburstPrimary.tint = pTint;
    this.sunburstPrimary.alpha = clamp(pA * pulse * boost, 0, 0.72);

    this.sunburstSecondary.visible = sA > 0.005;
    if (this.sunburstSecondary.visible) {
      const d2 = baseDiam * sc * 0.8 * (1.04 - 0.05 * pulse);
      this.sunburstSecondary.position.set(fx, fy);
      this.sunburstSecondary.width = d2; this.sunburstSecondary.height = d2;
      this.sunburstSecondary.rotation = -this.timeSec * (fast ? 0.38 : 0.11) + 0.4;
      this.sunburstSecondary.tint = sTint;
      this.sunburstSecondary.alpha = clamp(sA * pulse * boost, 0, 0.58);
    }
  }

  private updateCardEffects(mode: CardFxStageMode, cards: readonly CardFxRect[]): void {
    let haloIdx = 0, foilIdx = 0, glintIdx = 0;
    if (mode === 'reveal' && cards.length > 0) {
      for (let i = 0; i < cards.length; i++) {
        const card = cards[i];
        if (card.revealed === false || card.w <= 8 || card.h <= 8) continue;
        const isSS = card.rarity === 'SS', isS = card.rarity === 'S', isA = card.rarity === 'A';
        if (!isSS && !isS && !isA) continue;
        const ph = (card.idx ?? i) * 1.15;

        if ((isSS || isS) && haloIdx < this.haloSprites.length) {
          const h = this.haloSprites[haloIdx++];
          const breath = 0.72 + 0.28 * Math.sin(this.timeSec * 2.9 + ph);
          const ps = (isSS ? 1.22 : 1.18) * (0.98 + 0.04 * breath);
          h.visible = true; h.position.set(card.x + card.w * 0.5, card.y + card.h * 0.5);
          h.width = card.w * ps; h.height = card.h * ps;
          h.tint = isSS ? 0xfbbf24 : 0xc084fc; h.alpha = clamp((isSS ? 0.6 : 0.52) * breath, 0, 0.85);
        }

        if ((isSS || isS) && foilIdx < this.foilSprites.length) {
          const f = this.foilSprites[foilIdx++];
          const dur = isSS ? 2.55 : 2.95;
          const cyc = ((this.timeSec + ph * 0.55) % dur) / dur;
          if (cyc < 0.48) {
            const p = cyc / 0.48;
            f.visible = true;
            f.position.set(card.x + card.w * 0.5, card.y + card.h * 0.5);
            f.width = card.w; f.height = card.h;
            f.tint = isSS ? 0xfef08a : 0xe9d5ff;
            f.alpha = Math.sin(p * Math.PI) * (isSS ? 0.46 : 0.38);
          } else {
            f.visible = false;
          }
        }

        if ((isSS || isS || isA) && glintIdx < this.glintSprites.length) {
          const sp = this.glintSprites[glintIdx++];
          const wv = Math.max(0, Math.sin(this.timeSec * (isA ? 2.5 : 3.4) + ph * (isA ? 2.1 : 1.7)));
          const gp = isA ? wv * wv * wv * wv : wv * wv * wv;
          sp.visible = gp > (isA ? 0.08 : 0.04);
          if (sp.visible) {
            const tr = isA || Math.floor((this.timeSec * 0.55 + ph) % 2) === 0;
            sp.position.set(tr ? card.x + card.w - 6 : card.x + 8, tr ? card.y + 8 : card.y + card.h - 10);
            sp.tint = isSS ? 0xfef08a : isS ? 0xf3e8ff : 0xa5f3fc;
            sp.scale.set((isSS ? 0.42 : isS ? 0.35 : 0.28) * (0.45 + 0.65 * gp));
            sp.rotation = this.timeSec * (isA ? 1.2 : 1.6) + ph;
            sp.alpha = clamp(gp * (isA ? 0.65 : 0.92), 0, 1);
          }
        }
      }
    }
    for (let i = haloIdx; i < this.haloSprites.length; i++) this.haloSprites[i].visible = false;
    for (let i = foilIdx; i < this.foilSprites.length; i++) this.foilSprites[i].visible = false;
    for (let i = glintIdx; i < this.glintSprites.length; i++) this.glintSprites[i].visible = false;
  }

  private updateBursts(dt: number): void {
    const drag = Math.pow(0.955, dt * 60);
    for (const p of this.burstPool) {
      if (!p.active) continue;
      p.elapsed += dt;
      if (p.elapsed >= p.dur) { p.active = false; p.sp.visible = false; continue; }
      const pr = p.elapsed / p.dur;
      p.vx *= drag; p.vy = p.vy * drag + p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt;
      p.sp.position.set(p.x, p.y); p.sp.scale.set(p.s0 + (0.04 - p.s0) * pr); p.sp.rotation += p.rot * dt;
      p.sp.alpha = clamp(pr < 0.12 ? pr / 0.12 : Math.max(0, 1 - Math.pow((pr - 0.12) / 0.88, 1.4)), 0, 1);
    }
  }

  private updateFlash(dt: number): void {
    if (this.burstPulse > 0) this.burstPulse = Math.max(0, this.burstPulse - dt * 1.85);
    if (this.flashAlpha > 0) {
      this.flashAlpha = Math.max(0, this.flashAlpha - dt * 1.65);
      const vis = this.flashAlpha > 0.005;
      this.flashOverlay.visible = vis; this.flashFlare.visible = vis;
      if (vis) {
        this.flashOverlay.tint = this.flashColor; this.flashOverlay.alpha = clamp(this.flashAlpha * 0.42, 0, 0.36);
        const sz = Math.max(this.logicalW, this.logicalH) * (0.68 + (0.6 - this.flashAlpha) * 0.75);
        this.flashFlare.position.set(this.flashCenterX, this.flashCenterY);
        this.flashFlare.width = sz; this.flashFlare.height = sz;
        this.flashFlare.tint = this.flashColor; this.flashFlare.alpha = clamp(this.flashAlpha * 1.25, 0, 0.85);
      }
    } else {
      this.flashOverlay.visible = false; this.flashFlare.visible = false;
    }
  }

  public hasActiveBurst(): boolean {
    return this.flashAlpha > 0.01 || this.burstPulse > 0.01 || this.burstPool.some((p) => p.active);
  }

  public destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    this.unsubResize?.();
    this.root.parent?.removeChild(this.root);
    try { this.root.destroy({ children: true }); } catch { /* noop */ }
    this.texCache.destroy();
  }
}
