import { Rarity } from '../core/types';
import { CanvasTextureCache } from './canvasTextureBridge';
import { Hd2dStage } from './hd2dStage';
import { PIXI } from './ttPixiAdapter';

/**
 * Chronicle Polis — Octopath Traveler HD-2D Pack Sanctum & TCG Card GPU FX Layer.
 *
 * 100% WebGL1-safe & TikTok Minis Native safe:
 * - Zero custom GLSL shaders, zero stencil-mask dependencies, zero `eval`.
 * - Procedural sunburst, hollow-center card bloom halo, 4-point star, diamond spark,
 *   and radiant flash textures are generated ONCE via `CanvasTextureCache`.
 * - Holographic diagonal foil sweep uses exact Sutherland-Hodgman rectangle-clipped
 *   `ADD`-blended ribbon polygons, guaranteeing pixel-exact clipping to each SS/S card rect
 *   even on WebGL1 contexts without stencil buffers!
 *
 * Features:
 *  1. Deep dual-layer counter-rotating radiant sunburst rays (warm gold & royal violet, `ADD` blend)
 *  2. Breathing rarity bloom halos around revealed `SS` (gold) and `S` (violet) card rects
 *  3. Real-time holographic diagonal foil sweeps + corner glint stars on `SS` & `S` cards
 *  4. `burstAt(x, y, rarity, count)` GPU star/diamond particle bursts with gravity/drag +
 *     full-screen golden/violet radiant flash!
 */

export type CardFxStageMode = 'hidden' | 'foil' | 'tearing' | 'burst' | 'reveal';

export interface CardFxRect {
  uid?: string;
  idx?: number;
  rarity: Rarity;
  x: number;
  y: number;
  w: number;
  h: number;
  /** Optional flag; defaults to `true` (revealed face-up card). */
  revealed?: boolean;
}

export interface CardFxUpdateInput {
  /** Active sanctum display mode (`'hidden'` disables & hides all effects cleanly). */
  mode: CardFxStageMode;
  /** Screen rects of currently visible revealed cards (from `packSanctum.getRevealedCardRects()`). */
  cardRects?: readonly CardFxRect[];
  /** Focal center for sunburst rays (defaults to `(logicalW * 0.5, logicalH * 0.42)`). */
  focusX?: number;
  focusY?: number;
  /** Dominant rarity for sunburst tinting during `'burst'` or `'reveal'` (auto-inferred from cards if omitted). */
  highlightRarity?: Rarity;
}

interface Vec2 {
  x: number;
  y: number;
}

interface BurstParticle {
  sprite: PIXI.Sprite;
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  gravity: number;
  drag: number;
  rotSpeed: number;
  scaleStart: number;
  scaleEnd: number;
  elapsed: number;
  duration: number;
}

const MAX_HALO_SLOTS = 8;
const MAX_CORNER_GLINTS = 12;
const BURST_POOL_SIZE = 96;

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

/**
 * Clips a convex polygon against an axis-aligned rectangle `[minX, minY, maxX, maxY]`
 * via Sutherland-Hodgman (pure 2D math, zero WebGL stencil dependency).
 */
function clipPolyToRect(
  poly: readonly Vec2[],
  minX: number,
  minY: number,
  maxX: number,
  maxY: number
): Vec2[] {
  let pts: Vec2[] = poly.slice();

  const clipEdge = (
    input: Vec2[],
    inside: (p: Vec2) => boolean,
    intersect: (a: Vec2, b: Vec2) => Vec2
  ): Vec2[] => {
    if (input.length === 0) return [];
    const out: Vec2[] = [];
    let prev = input[input.length - 1];
    let prevIn = inside(prev);
    for (let i = 0; i < input.length; i++) {
      const curr = input[i];
      const currIn = inside(curr);
      if (currIn) {
        if (!prevIn) out.push(intersect(prev, curr));
        out.push(curr);
      } else if (prevIn) {
        out.push(intersect(prev, curr));
      }
      prev = curr;
      prevIn = currIn;
    }
    return out;
  };

  pts = clipEdge(
    pts,
    (p) => p.x >= minX,
    (a, b) => {
      const t = (minX - a.x) / (b.x - a.x || 1e-6);
      return { x: minX, y: a.y + (b.y - a.y) * t };
    }
  );
  pts = clipEdge(
    pts,
    (p) => p.x <= maxX,
    (a, b) => {
      const t = (maxX - a.x) / (b.x - a.x || 1e-6);
      return { x: maxX, y: a.y + (b.y - a.y) * t };
    }
  );
  pts = clipEdge(
    pts,
    (p) => p.y >= minY,
    (a, b) => {
      const t = (minY - a.y) / (b.y - a.y || 1e-6);
      return { x: a.x + (b.x - a.x) * t, y: minY };
    }
  );
  pts = clipEdge(
    pts,
    (p) => p.y <= maxY,
    (a, b) => {
      const t = (maxY - a.y) / (b.y - a.y || 1e-6);
      return { x: a.x + (b.x - a.x) * t, y: maxY };
    }
  );

  return pts;
}

/**
 * Draws a single diagonal band polygon clipped strictly inside `[rx, ry, rx+rw, ry+rh]`.
 * The band runs parallel to vector `(slope, 1)` centered at `centerX` along the top edge (`y = ry`).
 */
function drawClippedDiagonalRibbon(
  g: PIXI.Graphics,
  rx: number,
  ry: number,
  rw: number,
  rh: number,
  centerTopX: number,
  halfWidth: number,
  slope: number,
  color: number,
  alpha: number
): void {
  if (alpha <= 0.005 || halfWidth <= 0.5) return;
  const dx = slope * rh;
  const quad: Vec2[] = [
    { x: centerTopX - halfWidth, y: ry - 2 },
    { x: centerTopX + halfWidth, y: ry - 2 },
    { x: centerTopX + halfWidth - dx, y: ry + rh + 2 },
    { x: centerTopX - halfWidth - dx, y: ry + rh + 2 },
  ];
  const clipped = clipPolyToRect(quad, rx, ry, rx + rw, ry + rh);
  if (clipped.length < 3) return;

  g.beginFill(color, alpha);
  g.moveTo(clipped[0].x, clipped[0].y);
  for (let i = 1; i < clipped.length; i++) {
    g.lineTo(clipped[i].x, clipped[i].y);
  }
  g.closePath();
  g.endFill();
}

function isHd2dStage(target: Hd2dStage | PIXI.Container): target is Hd2dStage {
  return 'sanctumLayer' in target && typeof (target as Hd2dStage).onResize === 'function';
}

export class Hd2dCardFxLayer {
  private readonly parentContainer: PIXI.Container;
  private readonly texCache: CanvasTextureCache;
  private readonly unsubResize?: () => void;

  public readonly root: PIXI.Container;
  private readonly sunburstGroup: PIXI.Container;
  private readonly haloGroup: PIXI.Container;
  private readonly foilGraphics: PIXI.Graphics;
  private readonly glintGroup: PIXI.Container;
  private readonly burstGroup: PIXI.Container;
  private readonly flashOverlay: PIXI.Sprite;
  private readonly flashFlare: PIXI.Sprite;

  // Procedural WebGL1-safe textures
  private readonly texSunburst: PIXI.Texture;
  private readonly texCardHalo: PIXI.Texture;
  private readonly texStar4: PIXI.Texture;
  private readonly texDiamond: PIXI.Texture;
  private readonly texRadiantFlash: PIXI.Texture;
  private readonly texSolidWhite: PIXI.Texture;

  // Sunburst sprites (dual counter-rotating warm gold + royal violet layers)
  private readonly sunburstPrimary: PIXI.Sprite;
  private readonly sunburstSecondary: PIXI.Sprite;

  // Pooled rarity bloom halos & corner glint stars
  private readonly haloSprites: PIXI.Sprite[] = [];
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
  private nextPoolCursor = 0;
  private destroyed = false;

  constructor(stageOrContainer: Hd2dStage | PIXI.Container, logicalW?: number, logicalH?: number) {
    const stageRef = isHd2dStage(stageOrContainer) ? stageOrContainer : null;
    this.parentContainer = stageRef ? stageRef.sanctumLayer : (stageOrContainer as PIXI.Container);
    this.logicalW = Math.max(1, logicalW ?? (stageRef ? stageRef.logicalW : 390));
    this.logicalH = Math.max(1, logicalH ?? (stageRef ? stageRef.logicalH : 844));
    this.flashCenterX = this.logicalW * 0.5;
    this.flashCenterY = this.logicalH * 0.44;
    this.texCache = new CanvasTextureCache(12);

    // Build procedural WebGL1-safe textures once
    this.texSunburst = this.buildSunburstTexture();
    this.texCardHalo = this.buildCardBloomHaloTexture();
    this.texStar4 = this.buildStar4Texture();
    this.texDiamond = this.buildDiamondTexture();
    this.texRadiantFlash = this.buildRadiantFlashTexture();
    this.texSolidWhite = this.buildSolidWhiteTexture();

    // Build scene hierarchy (all ADD-blended so it composites cleanly over sanctumSurface!)
    this.root = new PIXI.Container();
    this.root.name = 'hd2dCardFxLayer';
    this.root.visible = false;

    this.sunburstGroup = new PIXI.Container();
    this.sunburstGroup.name = 'hd2dCardSunburst';

    this.sunburstPrimary = new PIXI.Sprite(this.texSunburst);
    this.sunburstPrimary.anchor.set(0.5);
    this.sunburstPrimary.blendMode = PIXI.BLEND_MODES.ADD;

    this.sunburstSecondary = new PIXI.Sprite(this.texSunburst);
    this.sunburstSecondary.anchor.set(0.5);
    this.sunburstSecondary.blendMode = PIXI.BLEND_MODES.ADD;

    this.sunburstGroup.addChild(this.sunburstPrimary, this.sunburstSecondary);

    this.haloGroup = new PIXI.Container();
    this.haloGroup.name = 'hd2dCardHalos';
    for (let i = 0; i < MAX_HALO_SLOTS; i++) {
      const sp = new PIXI.Sprite(this.texCardHalo);
      sp.anchor.set(0.5);
      sp.blendMode = PIXI.BLEND_MODES.ADD;
      sp.visible = false;
      this.haloGroup.addChild(sp);
      this.haloSprites.push(sp);
    }

    this.foilGraphics = new PIXI.Graphics();
    this.foilGraphics.name = 'hd2dCardFoilSweep';
    this.foilGraphics.blendMode = PIXI.BLEND_MODES.ADD;

    this.glintGroup = new PIXI.Container();
    this.glintGroup.name = 'hd2dCardGlints';
    for (let i = 0; i < MAX_CORNER_GLINTS; i++) {
      const sp = new PIXI.Sprite(this.texStar4);
      sp.anchor.set(0.5);
      sp.blendMode = PIXI.BLEND_MODES.ADD;
      sp.visible = false;
      this.glintGroup.addChild(sp);
      this.glintSprites.push(sp);
    }

    this.burstGroup = new PIXI.Container();
    this.burstGroup.name = 'hd2dCardBursts';
    for (let i = 0; i < BURST_POOL_SIZE; i++) {
      const sp = new PIXI.Sprite(i % 2 === 0 ? this.texStar4 : this.texDiamond);
      sp.anchor.set(0.5);
      sp.blendMode = PIXI.BLEND_MODES.ADD;
      sp.visible = false;
      this.burstGroup.addChild(sp);
      this.burstPool.push({
        sprite: sp,
        active: false,
        x: 0,
        y: 0,
        vx: 0,
        vy: 0,
        gravity: 220,
        drag: 0.96,
        rotSpeed: 0,
        scaleStart: 0.5,
        scaleEnd: 0.05,
        elapsed: 0,
        duration: 0.7,
      });
    }

    // Full-screen radiant flash wash + central flare (used on pack rip & SS/S flip!)
    this.flashOverlay = new PIXI.Sprite(this.texSolidWhite);
    this.flashOverlay.blendMode = PIXI.BLEND_MODES.ADD;
    this.flashOverlay.visible = false;

    this.flashFlare = new PIXI.Sprite(this.texRadiantFlash);
    this.flashFlare.anchor.set(0.5);
    this.flashFlare.blendMode = PIXI.BLEND_MODES.ADD;
    this.flashFlare.visible = false;

    this.root.addChild(
      this.sunburstGroup,
      this.haloGroup,
      this.foilGraphics,
      this.glintGroup,
      this.burstGroup,
      this.flashFlare,
      this.flashOverlay
    );

    this.parentContainer.addChild(this.root);
    this.resize(this.logicalW, this.logicalH);

    if (stageRef) {
      this.unsubResize = stageRef.onResize((w, h) => this.resize(w, h));
    }
  }

  // ── Procedural Textures ──────────────────────────────────────────────────────

  private buildSunburstTexture(): PIXI.Texture {
    return this.texCache.getOrCreate('hd2d_card_sunburst', 320, 320, 1, false, (ctx, w, h) => {
      const cx = w * 0.5;
      const cy = h * 0.5;
      const maxR = cx;

      // Soft ambient core aura
      const core = ctx.createRadialGradient(cx, cy, 4, cx, cy, maxR * 0.85);
      core.addColorStop(0.0, 'rgba(255, 255, 255, 0.58)');
      core.addColorStop(0.28, 'rgba(255, 248, 224, 0.28)');
      core.addColorStop(0.70, 'rgba(255, 232, 168, 0.08)');
      core.addColorStop(1.0, 'rgba(255, 220, 140, 0.0)');
      ctx.fillStyle = core;
      ctx.fillRect(0, 0, w, h);

      // 16 tapered volumetric sunburst wedges
      const rays = 16;
      ctx.save();
      ctx.translate(cx, cy);
      for (let i = 0; i < rays; i++) {
        const angle = (i / rays) * Math.PI * 2;
        const spread = i % 2 === 0 ? 0.115 : 0.068;
        const rayLen = maxR * (i % 2 === 0 ? 0.98 : 0.82);

        ctx.save();
        ctx.rotate(angle);
        const rg = ctx.createLinearGradient(0, 0, rayLen, 0);
        rg.addColorStop(0.0, 'rgba(255, 255, 255, 0.44)');
        rg.addColorStop(0.35, 'rgba(255, 250, 228, 0.24)');
        rg.addColorStop(0.75, 'rgba(255, 238, 180, 0.08)');
        rg.addColorStop(1.0, 'rgba(255, 238, 180, 0.0)');
        ctx.fillStyle = rg;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(rayLen, -Math.tan(spread) * rayLen);
        ctx.lineTo(rayLen, Math.tan(spread) * rayLen);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
      ctx.restore();
    });
  }

  /**
   * Builds a hollow-center rectangular-rounded bloom aura texture so the card rim &
   * surrounding halo glow radiantly without washing out the inner pixel portrait or stats!
   */
  private buildCardBloomHaloTexture(): PIXI.Texture {
    return this.texCache.getOrCreate('hd2d_card_halo', 160, 224, 1, false, (ctx, w, h) => {
      // Soft outer radiant glow
      const cx = w * 0.5;
      const cy = h * 0.5;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.scale(1, h / w);
      const rad = ctx.createRadialGradient(0, 0, w * 0.22, 0, 0, w * 0.52);
      rad.addColorStop(0.0, 'rgba(255, 255, 255, 0.04)');
      rad.addColorStop(0.45, 'rgba(255, 255, 255, 0.48)');
      rad.addColorStop(0.72, 'rgba(255, 250, 235, 0.24)');
      rad.addColorStop(1.0, 'rgba(255, 240, 200, 0.0)');
      ctx.fillStyle = rad;
      ctx.beginPath();
      ctx.arc(0, 0, w * 0.52, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // Luminous rounded rim stroke matching the card silhouette
      const insetX = w * 0.14;
      const insetY = h * 0.11;
      const rw = w - insetX * 2;
      const rh = h - insetY * 2;
      ctx.save();
      ctx.shadowColor = 'rgba(255, 255, 255, 0.95)';
      ctx.shadowBlur = 16;
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.88)';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.roundRect(insetX, insetY, rw, rh, 14);
      ctx.stroke();
      ctx.restore();

      // Carve out the interior softly so portrait & text stay crystal-sharp
      ctx.save();
      ctx.globalCompositeOperation = 'destination-out';
      ctx.fillStyle = 'rgba(0, 0, 0, 0.82)';
      ctx.beginPath();
      ctx.roundRect(insetX + 4, insetY + 4, rw - 8, rh - 8, 10);
      ctx.fill();
      ctx.restore();
    });
  }

  private buildStar4Texture(): PIXI.Texture {
    return this.texCache.getOrCreate('hd2d_card_star4', 40, 40, 1, false, (ctx, w, h) => {
      const c = w * 0.5;
      const g = ctx.createRadialGradient(c, c, 0, c, c, c);
      g.addColorStop(0.0, 'rgba(255, 255, 255, 1.0)');
      g.addColorStop(0.32, 'rgba(255, 248, 214, 0.58)');
      g.addColorStop(1.0, 'rgba(255, 230, 150, 0.0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);

      ctx.save();
      ctx.translate(c, c);
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.moveTo(0, -17);
      ctx.quadraticCurveTo(2.4, -2.4, 17, 0);
      ctx.quadraticCurveTo(2.4, 2.4, 0, 17);
      ctx.quadraticCurveTo(-2.4, 2.4, -17, 0);
      ctx.quadraticCurveTo(-2.4, -2.4, 0, -17);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    });
  }

  private buildDiamondTexture(): PIXI.Texture {
    return this.texCache.getOrCreate('hd2d_card_diamond', 32, 32, 1, false, (ctx, w, h) => {
      const c = w * 0.5;
      const g = ctx.createRadialGradient(c, c, 0, c, c, c * 0.9);
      g.addColorStop(0.0, 'rgba(255, 255, 255, 0.96)');
      g.addColorStop(0.42, 'rgba(255, 255, 255, 0.36)');
      g.addColorStop(1.0, 'rgba(255, 255, 255, 0.0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);

      ctx.save();
      ctx.translate(c, c);
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.moveTo(0, -11);
      ctx.lineTo(7, 0);
      ctx.lineTo(0, 11);
      ctx.lineTo(-7, 0);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    });
  }

  private buildRadiantFlashTexture(): PIXI.Texture {
    return this.texCache.getOrCreate('hd2d_card_flash', 160, 160, 1, false, (ctx, w, h) => {
      const c = w * 0.5;
      const g = ctx.createRadialGradient(c, c, 0, c, c, c);
      g.addColorStop(0.0, 'rgba(255, 255, 255, 1.0)');
      g.addColorStop(0.28, 'rgba(255, 252, 232, 0.72)');
      g.addColorStop(0.62, 'rgba(255, 234, 168, 0.24)');
      g.addColorStop(1.0, 'rgba(255, 220, 130, 0.0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
    });
  }

  private buildSolidWhiteTexture(): PIXI.Texture {
    return this.texCache.getOrCreate('hd2d_card_white', 8, 8, 1, false, (ctx, w, h) => {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, w, h);
    });
  }

  // ── Public API ───────────────────────────────────────────────────────────────

  /**
   * Spawns crisp glowing 4-point star & diamond sprites flying outward from `(x, y)`
   * with gravity/drag + triggers a full-screen golden/violet radiant flash for rare pulls!
   */
  public burstAt(x: number, y: number, rarity: Rarity, count?: number): void {
    if (this.destroyed) return;

    const palette =
      rarity === 'SS'
        ? [0xffffff, 0xfef08a, 0xfbbf24, 0xf59e0b]
        : rarity === 'S'
        ? [0xffffff, 0xf3e8ff, 0xd8b4fe, 0xa855f7]
        : rarity === 'A'
        ? [0xffffff, 0xa5f3fc, 0x22d3ee, 0x06b6d4]
        : [0xffffff, 0xe0f2fe, 0x7dd3fc, 0x60a5fa];

    const spawnCount = clamp(
      count ?? (rarity === 'SS' ? 38 : rarity === 'S' ? 28 : rarity === 'A' ? 20 : 14),
      4,
      BURST_POOL_SIZE
    );

    const speedBase = rarity === 'SS' ? 245 : rarity === 'S' ? 210 : 170;

    for (let i = 0; i < spawnCount; i++) {
      const slot = this.burstPool[this.nextPoolCursor];
      this.nextPoolCursor = (this.nextPoolCursor + 1) % BURST_POOL_SIZE;

      const angle =
        (i / spawnCount) * Math.PI * 2 + (Math.sin(i * 12.9898 + this.timeSec * 19.3) * 0.24);
      const speedVar = 0.48 + ((i * 37) % 100) / 100 * 0.92;
      const spd = speedBase * speedVar;

      slot.active = true;
      slot.x = x;
      slot.y = y;
      slot.vx = Math.cos(angle) * spd;
      slot.vy = Math.sin(angle) * spd - 48; // buoyant initial upward lift
      slot.gravity = 240 + (i % 4) * 35;
      slot.drag = 0.955;
      slot.rotSpeed = (i % 2 === 0 ? 1 : -1) * (2.2 + (i % 5) * 1.1);
      slot.scaleStart = (rarity === 'SS' ? 0.62 : 0.50) + (i % 4) * 0.14;
      slot.scaleEnd = 0.04;
      slot.elapsed = 0;
      slot.duration = 0.58 + (i % 6) * 0.11;

      slot.sprite.visible = true;
      slot.sprite.position.set(x, y);
      slot.sprite.tint = palette[i % palette.length];
      slot.sprite.scale.set(slot.scaleStart);
      slot.sprite.alpha = 1;
      slot.sprite.rotation = angle;
    }

    // Trigger full-screen golden / royal violet radiant flash + sunburst surge
    this.flashCenterX = x;
    this.flashCenterY = y;
    this.flashColor =
      rarity === 'SS'
        ? 0xfef08a
        : rarity === 'S'
        ? 0xd8b4fe
        : rarity === 'A'
        ? 0x67e8f9
        : 0xbae6fd;
    this.flashAlpha = Math.max(
      this.flashAlpha,
      rarity === 'SS' ? 0.54 : rarity === 'S' ? 0.44 : 0.28
    );
    this.burstPulse = Math.max(this.burstPulse, rarity === 'SS' ? 1.0 : rarity === 'S' ? 0.8 : 0.55);
  }

  /** Convenience burst for full Pack Rip explosion. */
  public triggerPackBurst(cx: number, cy: number, rarity: Rarity): void {
    this.burstAt(cx, cy, rarity, rarity === 'SS' ? 48 : rarity === 'S' ? 38 : 28);
  }

  public setVisible(visible: boolean): void {
    this.root.visible = visible;
  }

  public clear(): void {
    this.foilGraphics.clear();
    this.flashAlpha = 0;
    this.burstPulse = 0;
    this.flashOverlay.visible = false;
    this.flashFlare.visible = false;
    for (const h of this.haloSprites) h.visible = false;
    for (const g of this.glintSprites) g.visible = false;
    for (const p of this.burstPool) {
      p.active = false;
      p.sprite.visible = false;
    }
  }

  public resize(logicalW: number, logicalH: number): void {
    if (this.destroyed) return;
    this.logicalW = Math.max(1, logicalW);
    this.logicalH = Math.max(1, logicalH);
    this.flashOverlay.position.set(0, 0);
    this.flashOverlay.width = this.logicalW;
    this.flashOverlay.height = this.logicalH;
  }

  /**
   * Advances Pack Sanctum radiant sunbursts, SS/S breathing rarity bloom halos,
   * real-time holographic diagonal foil sweeps, corner glints, and GPU burst particles.
   */
  public update(dt: number, input: CardFxUpdateInput): void {
    if (this.destroyed) return;
    const clampedDt = clamp(Number.isFinite(dt) ? dt : 0, 0, 0.05);
    this.timeSec += clampedDt;

    if (input.mode === 'hidden') {
      this.root.visible = false;
      return;
    }
    this.root.visible = true;

    const cards = input.cardRects ?? [];
    const focusX = input.focusX ?? this.logicalW * 0.5;
    const focusY = input.focusY ?? this.logicalH * (input.mode === 'reveal' ? 0.44 : 0.42);

    // Determine dominant rarity for sunburst coloring
    let topRarity: Rarity = input.highlightRarity ?? 'B';
    let hasSS = false;
    let hasS = false;
    for (const c of cards) {
      if (c.rarity === 'SS') hasSS = true;
      if (c.rarity === 'S') hasS = true;
    }
    if (!input.highlightRarity) {
      if (hasSS) topRarity = 'SS';
      else if (hasS) topRarity = 'S';
    }

    // 1. Update Dual Counter-Rotating Radiant Sunburst Rays
    this.updateSunburst(input.mode, focusX, focusY, topRarity, hasSS, hasS);

    // 2. Update Breathing Rarity Bloom Halos + Real-Time Holographic Diagonal Foil Sweeps
    this.updateCardHalosAndFoil(input.mode, cards);

    // 3. Update GPU Burst Particles
    this.updateBurstParticles(clampedDt);

    // 4. Update Full-Screen Golden / Violet Radiant Flash
    this.updateRadiantFlash(clampedDt);
  }

  private updateSunburst(
    mode: CardFxStageMode,
    fx: number,
    fy: number,
    topRarity: Rarity,
    hasSS: boolean,
    hasS: boolean
  ): void {
    const pulse = 0.88 + 0.12 * Math.sin(this.timeSec * 2.2);
    const baseDiam = Math.max(this.logicalW, this.logicalH) * 0.92;

    let primaryTint = 0xfbbf24; // warm Octopath gold
    let secondaryTint = 0xa855f7; // royal sanctum violet
    let primaryAlpha = 0.20;
    let secondaryAlpha = 0.14;
    let scaleMul = 1.0;

    if (mode === 'foil') {
      primaryTint = 0xfbbf24;
      secondaryTint = 0x9333ea;
      primaryAlpha = 0.22;
      secondaryAlpha = 0.14;
      scaleMul = 0.95;
    } else if (mode === 'tearing') {
      primaryTint = 0xfef08a;
      secondaryTint = 0xf59e0b;
      primaryAlpha = 0.34;
      secondaryAlpha = 0.22;
      scaleMul = 1.12;
    } else if (mode === 'burst') {
      primaryTint = topRarity === 'S' ? 0xd8b4fe : 0xfef08a;
      secondaryTint = topRarity === 'S' ? 0x9333ea : 0xf59e0b;
      primaryAlpha = 0.52;
      secondaryAlpha = 0.34;
      scaleMul = 1.28;
    } else {
      // 'reveal' mode: keep radiant atmosphere behind cards while preserving crisp legibility
      if (hasSS || topRarity === 'SS') {
        primaryTint = 0xfbbf24;
        secondaryTint = 0xc084fc;
        primaryAlpha = 0.19;
        secondaryAlpha = 0.11;
      } else if (hasS || topRarity === 'S') {
        primaryTint = 0xc084fc;
        secondaryTint = 0xf59e0b;
        primaryAlpha = 0.18;
        secondaryAlpha = 0.10;
      } else {
        primaryTint = 0xf59e0b;
        secondaryTint = 0x7c3aed;
        primaryAlpha = 0.12;
        secondaryAlpha = 0.08;
      }
      scaleMul = 1.06;
    }

    const boost = 1 + this.burstPulse * 0.6;
    this.sunburstPrimary.position.set(fx, fy);
    this.sunburstPrimary.width = baseDiam * scaleMul * (0.96 + 0.06 * pulse);
    this.sunburstPrimary.height = this.sunburstPrimary.width;
    this.sunburstPrimary.rotation = this.timeSec * (mode === 'tearing' || mode === 'burst' ? 0.55 : 0.16);
    this.sunburstPrimary.tint = primaryTint;
    this.sunburstPrimary.alpha = clamp(primaryAlpha * pulse * boost, 0, 0.72);

    this.sunburstSecondary.position.set(fx, fy);
    this.sunburstSecondary.width = baseDiam * scaleMul * 0.82 * (1.04 - 0.05 * pulse);
    this.sunburstSecondary.height = this.sunburstSecondary.width;
    this.sunburstSecondary.rotation = -this.timeSec * (mode === 'tearing' || mode === 'burst' ? 0.38 : 0.11) + 0.4;
    this.sunburstSecondary.tint = secondaryTint;
    this.sunburstSecondary.alpha = clamp(secondaryAlpha * pulse * boost, 0, 0.58);
  }

  private updateCardHalosAndFoil(mode: CardFxStageMode, cards: readonly CardFxRect[]): void {
    this.foilGraphics.clear();

    let haloIdx = 0;
    let glintIdx = 0;

    if (mode === 'reveal' && cards.length > 0) {
      for (let i = 0; i < cards.length; i++) {
        const card = cards[i];
        if (card.revealed === false || card.w <= 8 || card.h <= 8) continue;

        const isSS = card.rarity === 'SS';
        const isS = card.rarity === 'S';
        const isA = card.rarity === 'A';
        if (!isSS && !isS && !isA) continue;

        const phaseOffset = (card.idx ?? i) * 1.15;

        // 1. Breathing Rarity Bloom Halo (SS gold, S royal violet; subtle cyan rim on A)
        if ((isSS || isS) && haloIdx < this.haloSprites.length) {
          const halo = this.haloSprites[haloIdx++];
          const breath = 0.72 + 0.28 * Math.sin(this.timeSec * 2.9 + phaseOffset);
          const padScale = isSS ? 1.38 : 1.33;

          halo.visible = true;
          halo.position.set(card.x + card.w * 0.5, card.y + card.h * 0.5);
          halo.width = card.w * padScale * (0.98 + 0.04 * breath);
          halo.height = card.h * padScale * (0.98 + 0.04 * breath);
          halo.tint = isSS ? 0xfbbf24 : 0xc084fc;
          halo.alpha = clamp((isSS ? 0.62 : 0.54) * breath, 0, 0.85);
        }

        // 2. Real-Time Holographic Diagonal Foil Sweep clipped strictly to card rect
        if (isSS || isS) {
          const cycleDur = isSS ? 2.55 : 2.95;
          const localCycle = ((this.timeSec + phaseOffset * 0.55) % cycleDur) / cycleDur;
          // Active sweep occupies first 46% of cycle, rest is calm pause so cards stay crisp
          if (localCycle < 0.48) {
            const p = localCycle / 0.48; // 0..1 across diagonal
            const slope = 0.46;
            const travel = card.w + card.h * slope + 56;
            const centerTopX = card.x - 28 + p * travel;

            const rx = card.x + 2;
            const ry = card.y + 2;
            const rw = Math.max(2, card.w - 4);
            const rh = Math.max(2, card.h - 4);

            const sweepEnv = Math.sin(p * Math.PI); // gentle fade-in/fade-out at card edges
            const outerColor = isSS ? 0xfbbf24 : 0xa855f7;
            const midColor = isSS ? 0xfef08a : 0xe9d5ff;
            const prismColor = isSS ? 0x67e8f9 : 0xf472b6;

            // Layered holographic sheen ribbons
            drawClippedDiagonalRibbon(
              this.foilGraphics,
              rx,
              ry,
              rw,
              rh,
              centerTopX,
              22,
              slope,
              outerColor,
              (isSS ? 0.16 : 0.14) * sweepEnv
            );
            drawClippedDiagonalRibbon(
              this.foilGraphics,
              rx,
              ry,
              rw,
              rh,
              centerTopX - 7,
              9,
              slope,
              prismColor,
              0.11 * sweepEnv
            );
            drawClippedDiagonalRibbon(
              this.foilGraphics,
              rx,
              ry,
              rw,
              rh,
              centerTopX,
              9.5,
              slope,
              midColor,
              (isSS ? 0.24 : 0.21) * sweepEnv
            );
            drawClippedDiagonalRibbon(
              this.foilGraphics,
              rx,
              ry,
              rw,
              rh,
              centerTopX + 2,
              3.2,
              slope,
              0xffffff,
              (isSS ? 0.34 : 0.28) * sweepEnv
            );
          }

          // 3. Subtle twinkling corner glint star on SS / S cards
          if (glintIdx < this.glintSprites.length) {
            const sp = this.glintSprites[glintIdx++];
            const glintWave = Math.max(0, Math.sin(this.timeSec * 3.4 + phaseOffset * 1.7));
            const glintPow = glintWave * glintWave * glintWave;
            sp.visible = glintPow > 0.04;
            if (sp.visible) {
              // Alternate top-right & bottom-left corner glint
              const topRight = Math.floor((this.timeSec * 0.55 + phaseOffset) % 2) === 0;
              sp.position.set(
                topRight ? card.x + card.w - 6 : card.x + 8,
                topRight ? card.y + 8 : card.y + card.h - 10
              );
              sp.tint = isSS ? 0xfef08a : 0xf3e8ff;
              sp.scale.set((isSS ? 0.42 : 0.35) * (0.45 + 0.65 * glintPow));
              sp.rotation = this.timeSec * 1.6 + phaseOffset;
              sp.alpha = clamp(glintPow * 0.92, 0, 1);
            }
          }
        } else if (isA) {
          // Subtle intermittent teal corner glint on A-rarity cards
          if (glintIdx < this.glintSprites.length) {
            const sp = this.glintSprites[glintIdx++];
            const glintWave = Math.max(0, Math.sin(this.timeSec * 2.5 + phaseOffset * 2.1));
            const glintPow = glintWave * glintWave * glintWave * glintWave;
            sp.visible = glintPow > 0.08;
            if (sp.visible) {
              sp.position.set(card.x + card.w - 6, card.y + 7);
              sp.tint = 0xa5f3fc;
              sp.scale.set(0.28 * (0.5 + 0.5 * glintPow));
              sp.rotation = this.timeSec * 1.2;
              sp.alpha = clamp(glintPow * 0.65, 0, 0.7);
            }
          }
        }
      }
    }

    for (let i = haloIdx; i < this.haloSprites.length; i++) {
      this.haloSprites[i].visible = false;
    }
    for (let i = glintIdx; i < this.glintSprites.length; i++) {
      this.glintSprites[i].visible = false;
    }
  }

  private updateBurstParticles(dt: number): void {
    const dragPow = Math.pow(0.955, dt * 60);
    for (let i = 0; i < this.burstPool.length; i++) {
      const p = this.burstPool[i];
      if (!p.active) continue;

      p.elapsed += dt;
      if (p.elapsed >= p.duration) {
        p.active = false;
        p.sprite.visible = false;
        continue;
      }

      const prog = p.elapsed / p.duration;
      p.vx *= dragPow;
      p.vy = p.vy * dragPow + p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;

      const scale = p.scaleStart + (p.scaleEnd - p.scaleStart) * prog;
      const alpha = prog < 0.12 ? prog / 0.12 : Math.max(0, 1 - Math.pow((prog - 0.12) / 0.88, 1.4));

      p.sprite.position.set(p.x, p.y);
      p.sprite.scale.set(scale);
      p.sprite.rotation += p.rotSpeed * dt;
      p.sprite.alpha = clamp(alpha, 0, 1);
    }
  }

  private updateRadiantFlash(dt: number): void {
    if (this.burstPulse > 0) {
      this.burstPulse = Math.max(0, this.burstPulse - dt * 1.85);
    }
    if (this.flashAlpha > 0) {
      this.flashAlpha = Math.max(0, this.flashAlpha - dt * 1.65);
      const visible = this.flashAlpha > 0.005;
      this.flashOverlay.visible = visible;
      this.flashFlare.visible = visible;
      if (visible) {
        this.flashOverlay.tint = this.flashColor;
        this.flashOverlay.alpha = clamp(this.flashAlpha * 0.42, 0, 0.36);

        const flareSize = Math.max(this.logicalW, this.logicalH) * (0.68 + (0.6 - this.flashAlpha) * 0.75);
        this.flashFlare.position.set(this.flashCenterX, this.flashCenterY);
        this.flashFlare.width = flareSize;
        this.flashFlare.height = flareSize;
        this.flashFlare.tint = this.flashColor;
        this.flashFlare.alpha = clamp(this.flashAlpha * 1.25, 0, 0.85);
      }
    } else {
      this.flashOverlay.visible = false;
      this.flashFlare.visible = false;
    }
  }

  public hasActiveBurst(): boolean {
    if (this.flashAlpha > 0.01 || this.burstPulse > 0.01) return true;
    for (let i = 0; i < this.burstPool.length; i++) {
      if (this.burstPool[i].active) return true;
    }
    return false;
  }

  public destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    this.unsubResize?.();
    if (this.root.parent) {
      this.root.parent.removeChild(this.root);
    }
    try {
      this.root.destroy({ children: true });
    } catch {
      // ignore double-destroy
    }
    this.texCache.destroy();
  }
}
