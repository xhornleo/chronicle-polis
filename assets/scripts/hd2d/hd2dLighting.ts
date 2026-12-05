import { getSeasonWeights } from '../core/dioramaTerritoryRenderer';
import { CanvasTextureCache } from './canvasTextureBridge';
import { Hd2dStage } from './hd2dStage';
import { PIXI } from './ttPixiAdapter';

/**
 * Chronicle Polis — Octopath Traveler (歧路旅人) HD-2D GPU Atmospheric Lighting Rig.
 *
 * 100% WebGL1-safe & TikTok Minis Native safe:
 * - Uses ONLY standard PixiJS v7 primitives (`PIXI.Sprite`, `PIXI.Container`,
 *   `PIXI.BLEND_MODES.ADD` / `SCREEN` / `MULTIPLY`) — ZERO `ColorMatrixFilter` RenderTarget passes!
 * - Procedural light/particle textures are rendered ONCE on offscreen Canvas2D via
 *   `CanvasTextureCache` (`canvasTextureBridge.ts`) — ZERO custom GLSL shaders, ZERO `eval`.
 * - Pre-allocated sprite pools — ZERO per-frame allocations.
 *
 * Atmospheric Layers:
 *  1. Ultra-lightweight GPU screen-quad seasonal tint overlay (`SCREEN` / `MULTIPLY`, zero FBO switches)
 *  2. 4 Diagonal Volumetric Sunbeams / God-Rays (`ADD` blend, seasonal color temperature)
 *  3. Warm Hearth / Lantern Point-Light Halos anchored to unlocked cities + Capital Crown glow
 *  4. HD-2D Tilt-Shift Edge Vignette framing the miniature diorama center
 *  5. GPU-Accelerated Atmospheric Particles:
 *     - Title Screen rising golden embers & dust motes
 *     - Realm Map sunlit floating dust motes + 4-season weather (petals, sun-sparks, autumn leaves, snow)
 *     - 2-Second Golden Sky-Pillar construction beam (vertical light column + 3 shockwave rings + rising sparks)
 */

export type Hd2dLightingMode = 'title' | 'realm' | 'hidden';

export interface Hd2dCityAnchor {
  id?: string;
  /** Logical viewport X coordinate of the settlement center. */
  x: number;
  /** Logical viewport Y coordinate of the settlement center. */
  y: number;
  /** Optional halo radius in logical px (default: 46 for towns, 68 for capital). */
  radius?: number;
  /** True for the Capital Citadel — adds a layered warm golden crown halo. */
  isCapital?: boolean;
  /** Optional glow multiplier (0..1.5, default 1). */
  intensity?: number;
  /** Optional hex color override (numeric or `#rrggbb`). */
  color?: number | string;
}

export interface Hd2dSkyPillarInput {
  /** Logical viewport X coordinate of the settlement base. */
  x: number;
  /** Logical viewport Y coordinate of the settlement base. */
  y: number;
  /** Elapsed seconds since pillar triggered. */
  elapsed: number;
  /** Total duration in seconds (typically 2.0s). */
  duration: number;
  /** Optional hex color (numeric or `#rrggbb`, default warm imperial gold). */
  color?: number | string;
}

export interface Hd2dLightingOptions {
  /** Enable lightweight GPU screen-quad seasonal tint overlay (default: true). */
  colorGrading?: boolean;
  /** Enable 4-season weather particle drift on Realm Map (default: true). */
  seasonsEnabled?: boolean;
}

interface RgbTriplet {
  r: number;
  g: number;
  b: number;
}

// Lightweight seasonal screen-quad tint palette (replaces heavy full-screen ColorMatrixFilter FBO pass!)
const TINT_TITLE: RgbTriplet = { r: 255, g: 222, b: 158 };
const TINT_SPRING: RgbTriplet = { r: 255, g: 234, b: 204 };
const TINT_SUMMER: RgbTriplet = { r: 255, g: 208, b: 118 };
const TINT_AUTUMN: RgbTriplet = { r: 245, g: 162, b: 78 };
const TINT_WINTER_MULTIPLY: RgbTriplet = { r: 174, g: 204, b: 255 };

const SUNBEAM_SPRING: RgbTriplet = { r: 255, g: 234, b: 186 };
const SUNBEAM_SUMMER: RgbTriplet = { r: 255, g: 218, b: 122 };
const SUNBEAM_AUTUMN: RgbTriplet = { r: 255, g: 168, b: 84 };
const SUNBEAM_WINTER: RgbTriplet = { r: 178, g: 214, b: 255 };
const SUNBEAM_TITLE: RgbTriplet = { r: 255, g: 222, b: 144 };

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

function rgbToHex(r: number, g: number, b: number): number {
  const cr = clamp(Math.round(r), 0, 255);
  const cg = clamp(Math.round(g), 0, 255);
  const cb = clamp(Math.round(b), 0, 255);
  return (cr << 16) | (cg << 8) | cb;
}

export function parseColorHex(color: number | string | undefined, fallback: number): number {
  if (typeof color === 'number' && Number.isFinite(color)) {
    return color & 0xffffff;
  }
  if (typeof color === 'string') {
    const trimmed = color.trim();
    const hexMatch = /^#?([0-9a-f]{6})$/i.exec(trimmed);
    if (hexMatch) {
      return parseInt(hexMatch[1], 16);
    }
    const shortMatch = /^#?([0-9a-f]{3})$/i.exec(trimmed);
    if (shortMatch) {
      const s = shortMatch[1];
      return parseInt(`${s[0]}${s[0]}${s[1]}${s[1]}${s[2]}${s[2]}`, 16);
    }
  }
  return fallback;
}

interface SunbeamSlot {
  sprite: PIXI.Sprite;
  baseNx: number;
  widthScale: number;
  angleRad: number;
  swayAmp: number;
  swaySpeed: number;
  breathSpeed: number;
  phase: number;
  baseAlpha: number;
}

interface EmberParticle {
  sprite: PIXI.Sprite;
  nx: number;
  phase: number;
  duration: number;
  swayAmp: number;
  swayFreq: number;
  scaleBase: number;
  alphaBase: number;
  tint: number;
}

interface DustMoteParticle {
  sprite: PIXI.Sprite;
  x: number;
  y: number;
  vx: number;
  vy: number;
  phase: number;
  twinkleSpeed: number;
  scaleBase: number;
  alphaBase: number;
}

interface WeatherParticle {
  sprite: PIXI.Sprite;
  x: number;
  y: number;
  speedMul: number;
  swayPhase: number;
  swayFreq: number;
  swayAmp: number;
  rotSpeed: number;
  sizeBase: number;
  variant: number; // 0..1 deterministic palette picker
}

interface SkyPillarRigSlot {
  root: PIXI.Container;
  beamOuter: PIXI.Sprite;
  beamCore: PIXI.Sprite;
  baseFlare: PIXI.Sprite;
  rings: PIXI.Sprite[];
  sparks: PIXI.Sprite[];
  sparkSeeds: Array<{ angle: number; speed: number; radial: number; phase: number; scale: number }>;
}

const HEARTH_POOL_SIZE = 14;
const TITLE_EMBER_COUNT = 34;
const REALM_DUST_COUNT = 22;
const WEATHER_PARTICLE_COUNT = 42;
const SKY_PILLAR_POOL_SIZE = 4;
const SKY_PILLAR_RING_COUNT = 3;
const SKY_PILLAR_SPARK_COUNT = 14;

export class Hd2dLightingRig {
  private readonly stage: Hd2dStage;
  private readonly texCache: CanvasTextureCache;
  private readonly unsubResize: () => void;

  // Containers mounted into stage layers
  private readonly lightingRoot: PIXI.Container;
  private readonly sunbeamGroup: PIXI.Container;
  private readonly hearthGroup: PIXI.Container;
  private readonly particleRoot: PIXI.Container;
  private readonly titleEmberGroup: PIXI.Container;
  private readonly realmDustGroup: PIXI.Container;
  private readonly weatherGroup: PIXI.Container;
  private readonly skyPillarGroup: PIXI.Container;

  // Ultra-lightweight GPU screen-quad seasonal tint overlay (ZERO RenderTarget switches!)
  private readonly seasonalTintSprite: PIXI.Sprite;

  // Procedural WebGL1-safe textures
  private readonly texRadialGlow: PIXI.Texture;
  private readonly texSunbeam: PIXI.Texture;
  private readonly texVignette: PIXI.Texture;
  private readonly texEmber: PIXI.Texture;
  private readonly texPetal: PIXI.Texture;
  private readonly texLeaf: PIXI.Texture;
  private readonly texSnow: PIXI.Texture;
  private readonly texSpark: PIXI.Texture;
  private readonly texSkyColumn: PIXI.Texture;
  private readonly texRing: PIXI.Texture;

  // Lighting sprites
  private readonly sunbeams: SunbeamSlot[] = [];
  private readonly hearthSprites: PIXI.Sprite[] = [];
  private readonly capitalCrownHalo: PIXI.Sprite;
  private readonly capitalCoreHalo: PIXI.Sprite;
  private readonly vignetteSprite: PIXI.Sprite;

  // Particle pools
  private readonly titleEmbers: EmberParticle[] = [];
  private readonly realmDust: DustMoteParticle[] = [];
  private readonly weatherParticles: WeatherParticle[] = [];
  private readonly skyPillarSlots: SkyPillarRigSlot[] = [];

  private logicalW: number;
  private logicalH: number;
  private timeSec = 0;
  private enabled = true;
  private colorGradingEnabled: boolean;
  private seasonsEnabled: boolean;
  private lastMode: Hd2dLightingMode = 'hidden';
  private destroyed = false;

  constructor(stage: Hd2dStage, opts: Hd2dLightingOptions = {}) {
    this.stage = stage;
    this.logicalW = stage.logicalW;
    this.logicalH = stage.logicalH;
    this.colorGradingEnabled = opts.colorGrading !== false;
    this.seasonsEnabled = opts.seasonsEnabled !== false;
    this.texCache = new CanvasTextureCache(24);

    // 1. Generate all procedural WebGL1-safe lighting & particle textures once
    this.texRadialGlow = this.buildRadialGlowTexture();
    this.texSunbeam = this.buildSunbeamTexture();
    this.texVignette = this.buildTiltShiftVignetteTexture();
    this.texEmber = this.buildEmberMoteTexture();
    this.texPetal = this.buildPetalTexture();
    this.texLeaf = this.buildMapleLeafTexture();
    this.texSnow = this.buildSnowflakeTexture();
    this.texSpark = this.buildSparkDiamondTexture();
    this.texSkyColumn = this.buildSkyBeamColumnTexture();
    this.texRing = this.buildShockwaveRingTexture();

    // 2. Ensure ZERO heavy full-screen filters on worldLayer; mount 1 lightweight tint quad instead
    this.stage.worldLayer.filters = null;
    this.seasonalTintSprite = new PIXI.Sprite(PIXI.Texture.WHITE);
    this.seasonalTintSprite.name = 'hd2dSeasonalTintOverlay';
    this.seasonalTintSprite.blendMode = PIXI.BLEND_MODES.SCREEN;
    this.seasonalTintSprite.tint = rgbToHex(TINT_SPRING.r, TINT_SPRING.g, TINT_SPRING.b);
    this.seasonalTintSprite.alpha = 0.08;
    this.seasonalTintSprite.visible = this.colorGradingEnabled;

    // 3. Build worldLightingLayer hierarchy
    this.lightingRoot = new PIXI.Container();
    this.lightingRoot.name = 'hd2dLightingRig';

    this.hearthGroup = new PIXI.Container();
    this.hearthGroup.name = 'hd2dCityHearths';
    this.sunbeamGroup = new PIXI.Container();
    this.sunbeamGroup.name = 'hd2dSunbeams';

    // Tilt-shift depth vignette sits gently above base world and below sunbeams/particles
    this.vignetteSprite = new PIXI.Sprite(this.texVignette);
    this.vignetteSprite.name = 'hd2dTiltShiftVignette';
    this.vignetteSprite.blendMode = PIXI.BLEND_MODES.NORMAL;
    this.vignetteSprite.alpha = 0.65;

    this.lightingRoot.addChild(
      this.seasonalTintSprite,
      this.hearthGroup,
      this.vignetteSprite,
      this.sunbeamGroup
    );
    this.stage.worldLightingLayer.addChild(this.lightingRoot);

    // Build 4 diagonal Octopath volumetric sunbeams
    const beamConfigs = [
      { baseNx: 0.24, widthScale: 1.05, angleDeg: -26, swayAmp: 22, swaySpeed: 0.28, breathSpeed: 0.55, phase: 0.0, baseAlpha: 0.16 },
      { baseNx: 0.52, widthScale: 1.38, angleDeg: -28, swayAmp: 28, swaySpeed: 0.22, breathSpeed: 0.44, phase: 1.8, baseAlpha: 0.20 },
      { baseNx: 0.78, widthScale: 1.15, angleDeg: -25, swayAmp: 20, swaySpeed: 0.31, breathSpeed: 0.62, phase: 3.4, baseAlpha: 0.18 },
      { baseNx: 1.02, widthScale: 0.92, angleDeg: -30, swayAmp: 16, swaySpeed: 0.25, breathSpeed: 0.48, phase: 4.9, baseAlpha: 0.14 },
    ];
    for (const cfg of beamConfigs) {
      const sp = new PIXI.Sprite(this.texSunbeam);
      sp.anchor.set(0.5, 0.08);
      sp.blendMode = PIXI.BLEND_MODES.ADD;
      sp.rotation = (cfg.angleDeg * Math.PI) / 180;
      this.sunbeamGroup.addChild(sp);
      this.sunbeams.push({
        sprite: sp,
        baseNx: cfg.baseNx,
        widthScale: cfg.widthScale,
        angleRad: (cfg.angleDeg * Math.PI) / 180,
        swayAmp: cfg.swayAmp,
        swaySpeed: cfg.swaySpeed,
        breathSpeed: cfg.breathSpeed,
        phase: cfg.phase,
        baseAlpha: cfg.baseAlpha,
      });
    }

    // Build dynamic city hearth lantern glow pool + capital crown bloom
    for (let i = 0; i < HEARTH_POOL_SIZE; i++) {
      const sp = new PIXI.Sprite(this.texRadialGlow);
      sp.anchor.set(0.5);
      sp.blendMode = PIXI.BLEND_MODES.ADD;
      sp.visible = false;
      this.hearthGroup.addChild(sp);
      this.hearthSprites.push(sp);
    }

    this.capitalCrownHalo = new PIXI.Sprite(this.texRadialGlow);
    this.capitalCrownHalo.anchor.set(0.5);
    this.capitalCrownHalo.blendMode = PIXI.BLEND_MODES.ADD;
    this.capitalCrownHalo.tint = 0xffcf5c;
    this.capitalCrownHalo.visible = false;

    this.capitalCoreHalo = new PIXI.Sprite(this.texRadialGlow);
    this.capitalCoreHalo.anchor.set(0.5);
    this.capitalCoreHalo.blendMode = PIXI.BLEND_MODES.ADD;
    this.capitalCoreHalo.tint = 0xfff0b3;
    this.capitalCoreHalo.visible = false;

    this.hearthGroup.addChild(this.capitalCrownHalo, this.capitalCoreHalo);

    // 4. Build worldParticleLayer hierarchy
    this.particleRoot = new PIXI.Container();
    this.particleRoot.name = 'hd2dParticles';

    this.titleEmberGroup = new PIXI.Container();
    this.realmDustGroup = new PIXI.Container();
    this.weatherGroup = new PIXI.Container();
    this.skyPillarGroup = new PIXI.Container();

    this.particleRoot.addChild(
      this.titleEmberGroup,
      this.realmDustGroup,
      this.weatherGroup,
      this.skyPillarGroup
    );
    this.stage.worldParticleLayer.addChild(this.particleRoot);

    this.initTitleEmbers();
    this.initRealmDust();
    this.initWeatherParticles();
    this.initSkyPillarPool();

    this.resize(this.logicalW, this.logicalH);
    this.unsubResize = this.stage.onResize((w, h) => this.resize(w, h));
  }

  // ── Procedural WebGL1-Safe Texture Generators ────────────────────────────────

  private buildRadialGlowTexture(): PIXI.Texture {
    return this.texCache.getOrCreate('hd2d_radial_glow', 128, 128, 1, false, (ctx, w, h) => {
      const cx = w * 0.5;
      const cy = h * 0.5;
      const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, cx);
      g.addColorStop(0.0, 'rgba(255, 255, 255, 1.0)');
      g.addColorStop(0.18, 'rgba(255, 248, 224, 0.82)');
      g.addColorStop(0.45, 'rgba(255, 224, 156, 0.36)');
      g.addColorStop(0.75, 'rgba(255, 194, 102, 0.10)');
      g.addColorStop(1.0, 'rgba(255, 180, 80, 0.0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
    });
  }

  private buildSunbeamTexture(): PIXI.Texture {
    return this.texCache.getOrCreate('hd2d_sunbeam', 160, 512, 1, false, (ctx, w, h) => {
      // Feathered vertical volumetric shaft with soft multi-ribbon core
      const horiz = ctx.createLinearGradient(0, 0, w, 0);
      horiz.addColorStop(0.0, 'rgba(255, 255, 255, 0.0)');
      horiz.addColorStop(0.22, 'rgba(255, 255, 255, 0.24)');
      horiz.addColorStop(0.44, 'rgba(255, 255, 255, 0.72)');
      horiz.addColorStop(0.50, 'rgba(255, 255, 255, 0.96)');
      horiz.addColorStop(0.56, 'rgba(255, 255, 255, 0.72)');
      horiz.addColorStop(0.78, 'rgba(255, 255, 255, 0.22)');
      horiz.addColorStop(1.0, 'rgba(255, 255, 255, 0.0)');

      ctx.fillStyle = horiz;
      ctx.fillRect(0, 0, w, h);

      // Vertical attenuation mask so shaft fades gently at top & dissipates smoothly near bottom
      ctx.globalCompositeOperation = 'destination-in';
      const vert = ctx.createLinearGradient(0, 0, 0, h);
      vert.addColorStop(0.0, 'rgba(255, 255, 255, 0.0)');
      vert.addColorStop(0.14, 'rgba(255, 255, 255, 0.92)');
      vert.addColorStop(0.48, 'rgba(255, 255, 255, 0.65)');
      vert.addColorStop(0.82, 'rgba(255, 255, 255, 0.22)');
      vert.addColorStop(1.0, 'rgba(255, 255, 255, 0.0)');
      ctx.fillStyle = vert;
      ctx.fillRect(0, 0, w, h);
      ctx.globalCompositeOperation = 'source-over';
    });
  }

  private buildTiltShiftVignetteTexture(): PIXI.Texture {
    return this.texCache.getOrCreate('hd2d_tilt_vignette', 256, 256, 1, false, (ctx, w, h) => {
      // Top & bottom warm sepia-indigo miniature diorama depth bands (center stays 100% crisp)
      const topGrad = ctx.createLinearGradient(0, 0, 0, h * 0.26);
      topGrad.addColorStop(0.0, 'rgba(12, 9, 16, 0.56)');
      topGrad.addColorStop(0.45, 'rgba(16, 11, 18, 0.22)');
      topGrad.addColorStop(1.0, 'rgba(16, 11, 18, 0.0)');
      ctx.fillStyle = topGrad;
      ctx.fillRect(0, 0, w, h * 0.26);

      const botGrad = ctx.createLinearGradient(0, h * 0.72, 0, h);
      botGrad.addColorStop(0.0, 'rgba(14, 10, 8, 0.0)');
      botGrad.addColorStop(0.55, 'rgba(14, 10, 8, 0.24)');
      botGrad.addColorStop(1.0, 'rgba(10, 7, 12, 0.60)');
      ctx.fillStyle = botGrad;
      ctx.fillRect(0, h * 0.72, w, h * 0.28);

      // Subtle corner framing vignette (Octopath camera lens falloff)
      const rad = ctx.createRadialGradient(
        w * 0.5,
        h * 0.48,
        Math.min(w, h) * 0.36,
        w * 0.5,
        h * 0.5,
        Math.max(w, h) * 0.74
      );
      rad.addColorStop(0.0, 'rgba(0, 0, 0, 0.0)');
      rad.addColorStop(0.72, 'rgba(18, 12, 8, 0.08)');
      rad.addColorStop(1.0, 'rgba(10, 8, 14, 0.38)');
      ctx.fillStyle = rad;
      ctx.fillRect(0, 0, w, h);
    });
  }

  private buildEmberMoteTexture(): PIXI.Texture {
    return this.texCache.getOrCreate('hd2d_ember_mote', 32, 32, 1, false, (ctx, w, h) => {
      const c = w * 0.5;
      const g = ctx.createRadialGradient(c, c, 0, c, c, c);
      g.addColorStop(0.0, 'rgba(255, 255, 255, 1.0)');
      g.addColorStop(0.32, 'rgba(255, 245, 200, 0.85)');
      g.addColorStop(0.68, 'rgba(255, 210, 120, 0.25)');
      g.addColorStop(1.0, 'rgba(255, 180, 60, 0.0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
    });
  }

  private buildPetalTexture(): PIXI.Texture {
    return this.texCache.getOrCreate('hd2d_petal', 24, 24, 1, false, (ctx, w, h) => {
      ctx.save();
      ctx.translate(w * 0.5, h * 0.5);
      const g = ctx.createLinearGradient(-7, -7, 7, 7);
      g.addColorStop(0, '#fff5f7');
      g.addColorStop(0.55, '#fbcfe8');
      g.addColorStop(1, '#f472b6');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(0, -8);
      ctx.bezierCurveTo(7, -6, 8, 3, 0, 8);
      ctx.bezierCurveTo(-8, 3, -7, -6, 0, -8);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    });
  }

  private buildMapleLeafTexture(): PIXI.Texture {
    return this.texCache.getOrCreate('hd2d_maple_leaf', 28, 28, 1, false, (ctx, w, h) => {
      ctx.save();
      ctx.translate(w * 0.5, h * 0.5);
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.moveTo(0, -10);
      ctx.lineTo(3, -4);
      ctx.lineTo(9, -5);
      ctx.lineTo(5, 1);
      ctx.lineTo(8, 6);
      ctx.lineTo(2, 5);
      ctx.lineTo(0, 10);
      ctx.lineTo(-2, 5);
      ctx.lineTo(-8, 6);
      ctx.lineTo(-5, 1);
      ctx.lineTo(-9, -5);
      ctx.lineTo(-3, -4);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    });
  }

  private buildSnowflakeTexture(): PIXI.Texture {
    return this.texCache.getOrCreate('hd2d_snowflake', 24, 24, 1, false, (ctx, w, h) => {
      const c = w * 0.5;
      const g = ctx.createRadialGradient(c, c, 0, c, c, c * 0.85);
      g.addColorStop(0.0, 'rgba(255, 255, 255, 1.0)');
      g.addColorStop(0.45, 'rgba(224, 242, 254, 0.82)');
      g.addColorStop(1.0, 'rgba(186, 230, 253, 0.0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);

      ctx.save();
      ctx.translate(c, c);
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.9)';
      ctx.lineWidth = 1.4;
      for (let i = 0; i < 3; i++) {
        ctx.rotate(Math.PI / 3);
        ctx.beginPath();
        ctx.moveTo(-6.5, 0);
        ctx.lineTo(6.5, 0);
        ctx.stroke();
      }
      ctx.restore();
    });
  }

  private buildSparkDiamondTexture(): PIXI.Texture {
    return this.texCache.getOrCreate('hd2d_spark_diamond', 32, 32, 1, false, (ctx, w, h) => {
      const c = w * 0.5;
      const glow = ctx.createRadialGradient(c, c, 0, c, c, c);
      glow.addColorStop(0.0, 'rgba(255, 255, 255, 0.95)');
      glow.addColorStop(0.35, 'rgba(255, 244, 196, 0.45)');
      glow.addColorStop(1.0, 'rgba(255, 210, 96, 0.0)');
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, w, h);

      ctx.save();
      ctx.translate(c, c);
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.moveTo(0, -12);
      ctx.quadraticCurveTo(2.2, -2.2, 12, 0);
      ctx.quadraticCurveTo(2.2, 2.2, 0, 12);
      ctx.quadraticCurveTo(-2.2, 2.2, -12, 0);
      ctx.quadraticCurveTo(-2.2, -2.2, 0, -12);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    });
  }

  private buildSkyBeamColumnTexture(): PIXI.Texture {
    return this.texCache.getOrCreate('hd2d_sky_column', 96, 512, 1, false, (ctx, w, h) => {
      const horiz = ctx.createLinearGradient(0, 0, w, 0);
      horiz.addColorStop(0.0, 'rgba(255, 255, 255, 0.0)');
      horiz.addColorStop(0.24, 'rgba(255, 240, 180, 0.34)');
      horiz.addColorStop(0.42, 'rgba(255, 252, 224, 0.88)');
      horiz.addColorStop(0.50, 'rgba(255, 255, 255, 1.0)');
      horiz.addColorStop(0.58, 'rgba(255, 252, 224, 0.88)');
      horiz.addColorStop(0.76, 'rgba(255, 240, 180, 0.34)');
      horiz.addColorStop(1.0, 'rgba(255, 255, 255, 0.0)');
      ctx.fillStyle = horiz;
      ctx.fillRect(0, 0, w, h);

      ctx.globalCompositeOperation = 'destination-in';
      const vert = ctx.createLinearGradient(0, 0, 0, h);
      vert.addColorStop(0.0, 'rgba(255, 255, 255, 0.0)');
      vert.addColorStop(0.18, 'rgba(255, 255, 255, 0.72)');
      vert.addColorStop(0.88, 'rgba(255, 255, 255, 1.0)');
      vert.addColorStop(1.0, 'rgba(255, 255, 255, 0.0)');
      ctx.fillStyle = vert;
      ctx.fillRect(0, 0, w, h);
      ctx.globalCompositeOperation = 'source-over';
    });
  }

  private buildShockwaveRingTexture(): PIXI.Texture {
    return this.texCache.getOrCreate('hd2d_shockwave_ring', 128, 128, 1, false, (ctx, w, h) => {
      const c = w * 0.5;
      const g = ctx.createRadialGradient(c, c, c * 0.62, c, c, c);
      g.addColorStop(0.0, 'rgba(255, 255, 255, 0.0)');
      g.addColorStop(0.45, 'rgba(255, 244, 196, 0.32)');
      g.addColorStop(0.74, 'rgba(255, 255, 255, 0.96)');
      g.addColorStop(0.88, 'rgba(255, 232, 150, 0.40)');
      g.addColorStop(1.0, 'rgba(255, 210, 90, 0.0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(c, c, c, 0, Math.PI * 2);
      ctx.fill();
    });
  }

  // ── Pre-Allocated Sprite Pool Builders ───────────────────────────────────────

  private initTitleEmbers(): void {
    const tints = [0xfff3b0, 0xfde047, 0xfbbf24, 0xffb347];
    for (let i = 0; i < TITLE_EMBER_COUNT; i++) {
      const sp = new PIXI.Sprite(i % 4 === 0 ? this.texSpark : this.texEmber);
      sp.anchor.set(0.5);
      sp.blendMode = PIXI.BLEND_MODES.ADD;
      const tint = tints[i % tints.length];
      sp.tint = tint;
      this.titleEmberGroup.addChild(sp);

      const seed = (i * 37 + 19) % 100;
      this.titleEmbers.push({
        sprite: sp,
        nx: 0.04 + ((i * 67 + seed * 3) % 92) / 100,
        phase: (i * 0.71) % 8.5,
        duration: 5.2 + (i % 6) * 1.15,
        swayAmp: 10 + (i % 5) * 6.5,
        swayFreq: 0.85 + (i % 4) * 0.32,
        scaleBase: (i % 4 === 0 ? 0.24 : 0.28) + (i % 5) * 0.08,
        alphaBase: 0.56 + (i % 3) * 0.16,
        tint,
      });
    }
  }

  private initRealmDust(): void {
    for (let i = 0; i < REALM_DUST_COUNT; i++) {
      const sp = new PIXI.Sprite(this.texEmber);
      sp.anchor.set(0.5);
      sp.blendMode = PIXI.BLEND_MODES.ADD;
      sp.tint = i % 3 === 0 ? 0xfff8dc : 0xfde68a;
      this.realmDustGroup.addChild(sp);

      this.realmDust.push({
        sprite: sp,
        x: ((i * 53 + 17) % 100) / 100 * this.logicalW,
        y: ((i * 79 + 29) % 100) / 100 * this.logicalH,
        vx: -8 - (i % 4) * 3.5,
        vy: -5 - (i % 3) * 2.5,
        phase: i * 1.37,
        twinkleSpeed: 1.4 + (i % 5) * 0.45,
        scaleBase: 0.20 + (i % 4) * 0.07,
        alphaBase: 0.34 + (i % 3) * 0.11,
      });
    }
  }

  private initWeatherParticles(): void {
    for (let i = 0; i < WEATHER_PARTICLE_COUNT; i++) {
      const sp = new PIXI.Sprite(this.texPetal);
      sp.anchor.set(0.5);
      this.weatherGroup.addChild(sp);

      this.weatherParticles.push({
        sprite: sp,
        x: ((i * 43 + 11) % 100) / 100 * this.logicalW,
        y: ((i * 67 + 23) % 100) / 100 * this.logicalH,
        speedMul: 0.72 + (i % 7) * 0.11,
        swayPhase: i * 0.93,
        swayFreq: 1.1 + (i % 5) * 0.34,
        swayAmp: 12 + (i % 4) * 6,
        rotSpeed: (i % 2 === 0 ? 1 : -1) * (0.8 + (i % 5) * 0.38),
        sizeBase: 0.38 + (i % 5) * 0.10,
        variant: ((i * 29) % 100) / 100,
      });
    }
  }

  private initSkyPillarPool(): void {
    for (let p = 0; p < SKY_PILLAR_POOL_SIZE; p++) {
      const root = new PIXI.Container();
      root.visible = false;

      const beamOuter = new PIXI.Sprite(this.texSkyColumn);
      beamOuter.anchor.set(0.5, 0.96);
      beamOuter.blendMode = PIXI.BLEND_MODES.ADD;

      const beamCore = new PIXI.Sprite(this.texSkyColumn);
      beamCore.anchor.set(0.5, 0.96);
      beamCore.blendMode = PIXI.BLEND_MODES.ADD;
      beamCore.tint = 0xfffbeb;

      const baseFlare = new PIXI.Sprite(this.texRadialGlow);
      baseFlare.anchor.set(0.5);
      baseFlare.blendMode = PIXI.BLEND_MODES.ADD;

      root.addChild(beamOuter, beamCore, baseFlare);

      const rings: PIXI.Sprite[] = [];
      for (let r = 0; r < SKY_PILLAR_RING_COUNT; r++) {
        const ring = new PIXI.Sprite(this.texRing);
        ring.anchor.set(0.5);
        ring.blendMode = PIXI.BLEND_MODES.ADD;
        root.addChild(ring);
        rings.push(ring);
      }

      const sparks: PIXI.Sprite[] = [];
      const sparkSeeds: SkyPillarRigSlot['sparkSeeds'] = [];
      for (let s = 0; s < SKY_PILLAR_SPARK_COUNT; s++) {
        const sp = new PIXI.Sprite(this.texSpark);
        sp.anchor.set(0.5);
        sp.blendMode = PIXI.BLEND_MODES.ADD;
        root.addChild(sp);
        sparks.push(sp);
        sparkSeeds.push({
          angle: (s / SKY_PILLAR_SPARK_COUNT) * Math.PI * 2,
          speed: 110 + (s % 5) * 34,
          radial: 14 + (s % 4) * 9,
          phase: (s * 0.27) % 1,
          scale: 0.26 + (s % 4) * 0.11,
        });
      }

      this.skyPillarGroup.addChild(root);
      this.skyPillarSlots.push({
        root,
        beamOuter,
        beamCore,
        baseFlare,
        rings,
        sparks,
        sparkSeeds,
      });
    }
  }

  // ── Public Controls ──────────────────────────────────────────────────────────

  public setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    this.lightingRoot.visible = enabled && this.lastMode !== 'hidden';
    this.particleRoot.visible = enabled && this.lastMode !== 'hidden';
    this.seasonalTintSprite.visible = enabled && this.colorGradingEnabled && this.lastMode !== 'hidden';
  }

  public setColorGradingEnabled(enabled: boolean): void {
    this.colorGradingEnabled = enabled;
    this.seasonalTintSprite.visible = this.enabled && enabled && this.lastMode !== 'hidden';
  }

  public hasColorMatrixFilter(): boolean {
    return Boolean(this.stage.worldLayer.filters && this.stage.worldLayer.filters.length > 0);
  }

  public setSeasonsEnabled(enabled: boolean): void {
    this.seasonsEnabled = enabled;
  }

  public resize(logicalW: number, logicalH: number): void {
    if (this.destroyed) return;
    this.logicalW = Math.max(1, logicalW);
    this.logicalH = Math.max(1, logicalH);

    this.seasonalTintSprite.position.set(0, 0);
    this.seasonalTintSprite.width = this.logicalW;
    this.seasonalTintSprite.height = this.logicalH;

    this.vignetteSprite.position.set(0, 0);
    this.vignetteSprite.width = this.logicalW;
    this.vignetteSprite.height = this.logicalH;
  }

  /**
   * Advances all HD-2D GPU lighting, lightweight seasonal tint, hearth halos, seasonal weather,
   * and golden construction sky-pillars.
   *
   * @param dt Frame delta in seconds (clamped safely internally).
   * @param mode `'title'` | `'realm'` | `'hidden'`.
   * @param seasonProgress Continuous 4-season cycle phase `[0, 4)` (`0=Spring, 1=Summer, 2=Autumn, 3=Winter`).
   * @param cityAnchors Unlocked settlement positions in logical viewport coordinates.
   * @param skyPillars Active 2-second construction sky-pillars in logical viewport coordinates.
   */
  public update(
    dt: number,
    mode: Hd2dLightingMode,
    seasonProgress = 0,
    cityAnchors: readonly Hd2dCityAnchor[] = [],
    skyPillars: readonly Hd2dSkyPillarInput[] = []
  ): void {
    if (this.destroyed) return;
    const clampedDt = clamp(Number.isFinite(dt) ? dt : 0, 0, 0.05);
    this.timeSec += clampedDt;

    if (mode !== this.lastMode) {
      this.lastMode = mode;
    }

    const active = this.enabled && mode !== 'hidden';
    this.lightingRoot.visible = active;
    this.particleRoot.visible = active;

    if (!active) return;

    const effectivePhase = this.seasonsEnabled ? seasonProgress : 1.0; // Summer sunlit gold when seasons locked
    const weights = getSeasonWeights(effectivePhase);

    // 1. Update lightweight GPU screen-quad seasonal tint overlay (ZERO FBO/RenderTarget switches!)
    this.seasonalTintSprite.visible = this.colorGradingEnabled;
    if (this.colorGradingEnabled) {
      if (mode === 'title') {
        this.seasonalTintSprite.blendMode = PIXI.BLEND_MODES.SCREEN;
        this.seasonalTintSprite.tint = rgbToHex(TINT_TITLE.r, TINT_TITLE.g, TINT_TITLE.b);
        this.seasonalTintSprite.alpha = 0.08;
      } else if (weights.winter > 0.52) {
        // Cool moonlit indigo serenity so warm amber city lanterns pop dramatically
        const winterFade = clamp((weights.winter - 0.52) / 0.48, 0, 1);
        this.seasonalTintSprite.blendMode = PIXI.BLEND_MODES.MULTIPLY;
        this.seasonalTintSprite.tint = rgbToHex(
          TINT_WINTER_MULTIPLY.r,
          TINT_WINTER_MULTIPLY.g,
          TINT_WINTER_MULTIPLY.b
        );
        this.seasonalTintSprite.alpha = 0.06 + winterFade * 0.08;
      } else {
        const warmTotal = Math.max(0.001, weights.spring + weights.summer + weights.autumn);
        const r =
          (TINT_SPRING.r * weights.spring +
            TINT_SUMMER.r * weights.summer +
            TINT_AUTUMN.r * weights.autumn) /
          warmTotal;
        const g =
          (TINT_SPRING.g * weights.spring +
            TINT_SUMMER.g * weights.summer +
            TINT_AUTUMN.g * weights.autumn) /
          warmTotal;
        const b =
          (TINT_SPRING.b * weights.spring +
            TINT_SUMMER.b * weights.summer +
            TINT_AUTUMN.b * weights.autumn) /
          warmTotal;
        const baseAlpha =
          (0.07 * weights.spring + 0.11 * weights.summer + 0.12 * weights.autumn) / warmTotal;
        const warmAtten = weights.winter > 0.25 ? clamp((0.52 - weights.winter) / 0.27, 0, 1) : 1;
        this.seasonalTintSprite.blendMode = PIXI.BLEND_MODES.SCREEN;
        this.seasonalTintSprite.tint = rgbToHex(r, g, b);
        this.seasonalTintSprite.alpha = baseAlpha * warmAtten;
      }
    }

    // 2. Update Tilt-Shift Edge Vignette intensity
    this.vignetteSprite.alpha = mode === 'title' ? 0.36 : 0.64;

    // 3. Update 4 Diagonal Sunbeams / Volumetric God-Rays
    this.updateSunbeams(mode, weights);

    // 4. Update Warm Hearth / Lantern City Point-Light Halos
    this.updateCityHearths(mode, weights, cityAnchors);

    // 5. Update GPU Atmospheric Particles & Sky-Pillars
    this.titleEmberGroup.visible = mode === 'title';
    this.realmDustGroup.visible = mode === 'realm';
    this.weatherGroup.visible = mode === 'realm' && this.seasonsEnabled;
    this.skyPillarGroup.visible = mode === 'realm' && skyPillars.length > 0;

    if (mode === 'title') {
      this.updateTitleEmbers();
    } else {
      this.updateRealmDust(clampedDt, weights);
      if (this.seasonsEnabled) {
        this.updateWeatherParticles(clampedDt, weights);
      }
      this.updateSkyPillars(skyPillars);
    }
  }

  private updateSunbeams(
    mode: Hd2dLightingMode,
    weights: { spring: number; summer: number; autumn: number; winter: number }
  ): void {
    let tint: number;
    let modeAlphaMul: number;

    if (mode === 'title') {
      tint = rgbToHex(SUNBEAM_TITLE.r, SUNBEAM_TITLE.g, SUNBEAM_TITLE.b);
      modeAlphaMul = 1.08;
    } else {
      const r =
        SUNBEAM_SPRING.r * weights.spring +
        SUNBEAM_SUMMER.r * weights.summer +
        SUNBEAM_AUTUMN.r * weights.autumn +
        SUNBEAM_WINTER.r * weights.winter;
      const g =
        SUNBEAM_SPRING.g * weights.spring +
        SUNBEAM_SUMMER.g * weights.summer +
        SUNBEAM_AUTUMN.g * weights.autumn +
        SUNBEAM_WINTER.g * weights.winter;
      const b =
        SUNBEAM_SPRING.b * weights.spring +
        SUNBEAM_SUMMER.b * weights.summer +
        SUNBEAM_AUTUMN.b * weights.autumn +
        SUNBEAM_WINTER.b * weights.winter;
      tint = rgbToHex(r, g, b);
      // Slightly gentler moonbeams in winter, rich luminous sunbeams in summer/autumn
      modeAlphaMul =
        0.92 * weights.spring +
        1.08 * weights.summer +
        1.02 * weights.autumn +
        0.74 * weights.winter;
    }

    const shaftH = Math.max(this.logicalH * 1.18, 640);
    const widthUnit = Math.max(84, this.logicalW * 0.28);

    for (let i = 0; i < this.sunbeams.length; i++) {
      const slot = this.sunbeams[i];
      const sp = slot.sprite;
      const sway = Math.sin(this.timeSec * slot.swaySpeed + slot.phase) * slot.swayAmp;
      const breath = 0.72 + 0.28 * Math.sin(this.timeSec * slot.breathSpeed + slot.phase * 1.3);

      sp.position.set(slot.baseNx * this.logicalW + sway, -this.logicalH * 0.06);
      sp.width = widthUnit * slot.widthScale;
      sp.height = shaftH;
      sp.rotation = slot.angleRad + Math.sin(this.timeSec * 0.18 + slot.phase) * 0.025;
      sp.tint = tint;
      sp.alpha = clamp(slot.baseAlpha * breath * modeAlphaMul, 0, 0.36);
    }
  }

  private updateCityHearths(
    mode: Hd2dLightingMode,
    weights: { spring: number; summer: number; autumn: number; winter: number },
    cityAnchors: readonly Hd2dCityAnchor[]
  ): void {
    const show = mode === 'realm' && cityAnchors.length > 0;
    this.hearthGroup.visible = show;
    if (!show) return;

    // Lanterns glow warmer and brighter against autumn dusk & winter moonlight!
    const seasonalGlowBoost =
      0.86 * weights.spring +
      0.82 * weights.summer +
      1.08 * weights.autumn +
      1.22 * weights.winter;

    let capitalAnchor: Hd2dCityAnchor | null = null;
    const count = Math.min(cityAnchors.length, this.hearthSprites.length);

    for (let i = 0; i < this.hearthSprites.length; i++) {
      const sp = this.hearthSprites[i];
      if (i >= count) {
        sp.visible = false;
        continue;
      }

      const anchor = cityAnchors[i];
      if (anchor.isCapital) {
        capitalAnchor = anchor;
      }

      const flicker =
        0.84 +
        0.11 * Math.sin(this.timeSec * 2.6 + i * 1.91) +
        0.05 * Math.sin(this.timeSec * 5.9 + i * 3.17);
      const radius = anchor.radius ?? (anchor.isCapital ? 68 : 44);
      const diam = radius * 2 * (0.95 + 0.08 * flicker);
      const intensity = anchor.intensity ?? 1;

      sp.visible = true;
      sp.position.set(anchor.x, anchor.y);
      sp.width = diam;
      sp.height = diam * 0.84; // slight isometric ground squash
      sp.tint = parseColorHex(anchor.color, anchor.isCapital ? 0xffb838 : 0xff9f34);
      sp.alpha = clamp((anchor.isCapital ? 0.34 : 0.28) * flicker * seasonalGlowBoost * intensity, 0, 0.62);
    }

    // Capital Citadel layered warm crown aura
    if (capitalAnchor) {
      const pulse = 0.82 + 0.18 * Math.sin(this.timeSec * 1.9);
      const baseR = capitalAnchor.radius ?? 68;
      this.capitalCrownHalo.visible = true;
      this.capitalCrownHalo.position.set(capitalAnchor.x, capitalAnchor.y - 14);
      this.capitalCrownHalo.width = baseR * 2.7 * (0.96 + 0.06 * pulse);
      this.capitalCrownHalo.height = baseR * 2.2 * (0.96 + 0.06 * pulse);
      this.capitalCrownHalo.alpha = clamp(0.24 * pulse * seasonalGlowBoost, 0, 0.45);

      this.capitalCoreHalo.visible = true;
      this.capitalCoreHalo.position.set(capitalAnchor.x, capitalAnchor.y - 6);
      this.capitalCoreHalo.width = baseR * 1.15 * (0.95 + 0.07 * pulse);
      this.capitalCoreHalo.height = baseR * 1.0 * (0.95 + 0.07 * pulse);
      this.capitalCoreHalo.alpha = clamp(0.32 * pulse * seasonalGlowBoost, 0, 0.55);
    } else {
      this.capitalCrownHalo.visible = false;
      this.capitalCoreHalo.visible = false;
    }
  }

  private updateTitleEmbers(): void {
    const w = this.logicalW;
    const h = this.logicalH;

    for (let i = 0; i < this.titleEmbers.length; i++) {
      const p = this.titleEmbers[i];
      const sp = p.sprite;
      const prog = ((this.timeSec + p.phase) % p.duration) / p.duration; // 0..1 rising
      const y = h * 1.04 - prog * h * 1.10;
      const x = p.nx * w + Math.sin(this.timeSec * p.swayFreq + p.phase) * p.swayAmp;

      // Smooth fade-in near bottom, twinkle mid-flight, dissolve near top
      const fade =
        prog < 0.14 ? prog / 0.14 : prog > 0.78 ? Math.max(0, (1 - prog) / 0.22) : 1;
      const twinkle = 0.72 + 0.28 * Math.sin(this.timeSec * 4.2 + p.phase * 2.1);

      sp.position.set(x, y);
      sp.scale.set(p.scaleBase * (0.85 + 0.25 * twinkle));
      sp.alpha = p.alphaBase * fade * twinkle;
      sp.rotation = this.timeSec * 0.45 + p.phase;
    }
  }

  private updateRealmDust(
    dt: number,
    weights: { spring: number; summer: number; autumn: number; winter: number }
  ): void {
    const w = this.logicalW;
    const h = this.logicalH;
    const dustTint = rgbToHex(
      255 * (weights.spring + weights.summer + weights.autumn) + 210 * weights.winter,
      240 * weights.spring + 228 * weights.summer + 196 * weights.autumn + 235 * weights.winter,
      195 * weights.spring + 150 * weights.summer + 128 * weights.autumn + 255 * weights.winter
    );

    for (let i = 0; i < this.realmDust.length; i++) {
      const m = this.realmDust[i];
      m.x += (m.vx + Math.sin(this.timeSec * 0.7 + m.phase) * 5) * dt;
      m.y += (m.vy + Math.cos(this.timeSec * 0.55 + m.phase) * 4) * dt;

      if (m.x < -16) m.x = w + 16;
      if (m.x > w + 16) m.x = -16;
      if (m.y < -16) m.y = h + 16;
      if (m.y > h + 16) m.y = -16;

      const twinkle = 0.45 + 0.55 * Math.sin(this.timeSec * m.twinkleSpeed + m.phase);
      m.sprite.position.set(m.x, m.y);
      m.sprite.scale.set(m.scaleBase * (0.82 + 0.24 * twinkle));
      m.sprite.tint = dustTint;
      m.sprite.alpha = m.alphaBase * twinkle;
    }
  }

  private updateWeatherParticles(
    dt: number,
    weights: { spring: number; summer: number; autumn: number; winter: number }
  ): void {
    const w = this.logicalW;
    const h = this.logicalH;

    // Pick dominant weather mode while smoothly attenuating alpha during cross-season transitions
    let dominant: 'spring' | 'summer' | 'autumn' | 'winter' = 'spring';
    let domWeight = weights.spring;
    if (weights.summer > domWeight) {
      dominant = 'summer';
      domWeight = weights.summer;
    }
    if (weights.autumn > domWeight) {
      dominant = 'autumn';
      domWeight = weights.autumn;
    }
    if (weights.winter > domWeight) {
      dominant = 'winter';
      domWeight = weights.winter;
    }

    // Smoothly fade weather intensity near season boundaries so texture swaps are invisible
    const transitionFade = clamp((domWeight - 0.35) / 0.45, 0, 1);

    for (let i = 0; i < this.weatherParticles.length; i++) {
      const p = this.weatherParticles[i];
      const sp = p.sprite;

      if (dominant === 'spring') {
        // Cherry blossom petals drifting diagonally
        if (sp.texture !== this.texPetal) sp.texture = this.texPetal;
        sp.blendMode = PIXI.BLEND_MODES.NORMAL;
        sp.tint = p.variant < 0.35 ? 0xffe4ec : p.variant < 0.72 ? 0xfbcfe8 : 0xf9a8d4;

        p.x += (-20 * p.speedMul + Math.sin(this.timeSec * p.swayFreq + p.swayPhase) * p.swayAmp) * dt;
        p.y += 28 * p.speedMul * dt;
        sp.rotation += p.rotSpeed * dt;
        const flutter = 0.62 + 0.38 * Math.cos(this.timeSec * 2.4 + p.swayPhase);
        sp.scale.set(p.sizeBase * flutter, p.sizeBase);
        sp.alpha = 0.78 * transitionFade;
      } else if (dominant === 'summer') {
        // Golden sunlit pollen & buoyant sun-sparks
        if (sp.texture !== this.texSpark) sp.texture = this.texSpark;
        sp.blendMode = PIXI.BLEND_MODES.ADD;
        sp.tint = p.variant < 0.5 ? 0xfef08a : 0xfbbf24;

        p.x += (-12 * p.speedMul + Math.sin(this.timeSec * p.swayFreq + p.swayPhase) * p.swayAmp * 0.7) * dt;
        p.y += -14 * p.speedMul * dt;
        const glint = 0.45 + 0.55 * Math.sin(this.timeSec * 3.1 + p.swayPhase);
        sp.rotation = this.timeSec * 0.6 + p.swayPhase;
        sp.scale.set(p.sizeBase * 0.65 * (0.7 + 0.35 * glint));
        sp.alpha = 0.58 * glint * transitionFade;
      } else if (dominant === 'autumn') {
        // Golden-amber & crimson maple leaves tumbling across breeze
        if (sp.texture !== this.texLeaf) sp.texture = this.texLeaf;
        sp.blendMode = PIXI.BLEND_MODES.NORMAL;
        sp.tint = p.variant < 0.36 ? 0xf59e0b : p.variant < 0.70 ? 0xea580c : 0xdc2626;

        p.x += (-28 * p.speedMul + Math.sin(this.timeSec * p.swayFreq + p.swayPhase) * p.swayAmp * 1.15) * dt;
        p.y += 34 * p.speedMul * dt;
        sp.rotation += p.rotSpeed * 1.25 * dt;
        const tumble = 0.52 + 0.48 * Math.sin(this.timeSec * 2.8 + p.swayPhase);
        sp.scale.set(p.sizeBase * 0.92 * tumble, p.sizeBase * 0.92);
        sp.alpha = 0.82 * transitionFade;
      } else {
        // Drifting crystalline winter snowflakes
        if (sp.texture !== this.texSnow) sp.texture = this.texSnow;
        sp.blendMode = PIXI.BLEND_MODES.SCREEN;
        sp.tint = p.variant < 0.5 ? 0xffffff : 0xdbeafe;

        p.x += (-10 * p.speedMul + Math.sin(this.timeSec * p.swayFreq * 0.8 + p.swayPhase) * p.swayAmp * 0.8) * dt;
        p.y += 32 * p.speedMul * dt;
        sp.rotation += p.rotSpeed * 0.35 * dt;
        sp.scale.set(p.sizeBase * 0.86);
        sp.alpha = 0.78 * transitionFade;
      }

      // Wrap smoothly around viewport margins
      if (p.x < -24) p.x = w + 24;
      if (p.x > w + 24) p.x = -24;
      if (p.y < -24) p.y = h + 24;
      if (p.y > h + 24) p.y = -24;

      sp.position.set(p.x, p.y);
    }
  }

  private updateSkyPillars(skyPillars: readonly Hd2dSkyPillarInput[]): void {
    const count = Math.min(skyPillars.length, this.skyPillarSlots.length);

    for (let i = 0; i < this.skyPillarSlots.length; i++) {
      const slot = this.skyPillarSlots[i];
      if (i >= count) {
        slot.root.visible = false;
        continue;
      }

      const pillar = skyPillars[i];
      const dur = Math.max(0.2, pillar.duration || 2.0);
      const p = clamp(pillar.elapsed / dur, 0, 1);
      if (p >= 1) {
        slot.root.visible = false;
        continue;
      }

      slot.root.visible = true;
      slot.root.position.set(pillar.x, pillar.y);

      const tint = parseColorHex(pillar.color, 0xfbbf24);

      // Crisp 2.0s envelope: fast 0–0.2s ease-in (0..0.10), radiant 0.2–1.4s peak (0.10..0.70), clean 1.4–2.0s fade-out (0.70..1.0)
      const env =
        p < 0.10
          ? p / 0.10
          : p > 0.70
          ? Math.max(0, (1 - p) / 0.30)
          : 1.0;
      const shimmer = 0.88 + 0.12 * Math.sin(this.timeSec * 18 + i * 2.1);

      // Vertical skyward light column
      const colH = Math.max(pillar.y + 120, this.logicalH * 0.85);
      const outerW = (76 + Math.sin(this.timeSec * 11) * 8) * (0.75 + 0.35 * env);
      const coreW = 28 * (0.8 + 0.25 * shimmer);

      slot.beamOuter.position.set(0, 12);
      slot.beamOuter.width = outerW;
      slot.beamOuter.height = colH;
      slot.beamOuter.tint = tint;
      slot.beamOuter.alpha = clamp(0.76 * env * shimmer, 0, 0.95);

      slot.beamCore.position.set(0, 12);
      slot.beamCore.width = coreW;
      slot.beamCore.height = colH;
      slot.beamCore.alpha = clamp(0.92 * env, 0, 1);

      // Ground hearth flare
      const flareSize = 132 * (0.85 + 0.25 * shimmer) * (0.55 + 0.45 * env);
      slot.baseFlare.position.set(0, 0);
      slot.baseFlare.width = flareSize;
      slot.baseFlare.height = flareSize * 0.62;
      slot.baseFlare.tint = tint;
      slot.baseFlare.alpha = clamp(0.88 * env, 0, 1);

      // 3 staggered expanding isometric shockwave rings (energetic 2.0s pace)
      for (let r = 0; r < slot.rings.length; r++) {
        const ring = slot.rings[r];
        const rp = (pillar.elapsed * 1.15 + r * 0.33) % 1;
        const easeOut = 1 - Math.pow(1 - rp, 2.2);
        const radius = 18 + easeOut * 116;
        ring.position.set(0, 0);
        ring.width = radius * 2;
        ring.height = radius * 1.12; // isometric ground perspective
        ring.tint = r === 0 ? 0xfffbeb : tint;
        ring.alpha = clamp((1 - rp) * 0.82 * env, 0, 0.92);
      }

      // 14 rising golden sparks spiralling up the light beam
      for (let s = 0; s < slot.sparks.length; s++) {
        const sp = slot.sparks[s];
        const seed = slot.sparkSeeds[s];
        const spProg = (pillar.elapsed * 1.25 + seed.phase) % 1;
        const riseY = -spProg * Math.min(colH * 0.72, 340);
        const theta = seed.angle + pillar.elapsed * 4.4;
        const swirlX = Math.cos(theta) * seed.radial * (1 - spProg * 0.35);

        const spFade =
          spProg < 0.15 ? spProg / 0.15 : spProg > 0.72 ? Math.max(0, (1 - spProg) / 0.28) : 1;
        sp.position.set(swirlX, riseY);
        sp.scale.set(seed.scale * (0.8 + 0.3 * (1 - spProg)));
        sp.rotation = theta * 0.5;
        sp.tint = s % 3 === 0 ? 0xffffff : tint;
        sp.alpha = clamp(0.95 * spFade * env, 0, 1);
      }
    }
  }

  public destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    this.unsubResize();

    if (this.stage.worldLayer.filters) {
      this.stage.worldLayer.filters = null;
    }

    if (this.lightingRoot.parent) {
      this.lightingRoot.parent.removeChild(this.lightingRoot);
    }
    if (this.particleRoot.parent) {
      this.particleRoot.parent.removeChild(this.particleRoot);
    }

    try {
      this.lightingRoot.destroy({ children: true });
    } catch {
      // ignore double-destroy
    }
    try {
      this.particleRoot.destroy({ children: true });
    } catch {
      // ignore double-destroy
    }
    this.texCache.destroy();
  }
}
