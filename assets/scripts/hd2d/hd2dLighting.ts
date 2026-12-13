import { getSeasonWeights } from '../core/dioramaTerritoryRenderer';
import { CanvasTextureCache } from './canvasTextureBridge';
import { Hd2dStage } from './hd2dStage';
import { PIXI } from './ttPixiAdapter';

export type Hd2dLightingMode = 'title' | 'realm' | 'hidden';

export interface Hd2dCityAnchor {
  id?: string;
  x: number;
  y: number;
  radius?: number;
  isCapital?: boolean;
  intensity?: number;
  color?: number | string;
}

export interface Hd2dSkyPillarInput {
  x: number;
  y: number;
  elapsed: number;
  duration: number;
  color?: number | string;
}

export interface Hd2dLightingOptions {
  colorGrading?: boolean;
  seasonsEnabled?: boolean;
}

type Rgb = readonly [number, number, number];
type SeasonWeights = { spring: number; summer: number; autumn: number; winter: number };

const TINT_TITLE: Rgb = [255, 222, 158];
const TINT_SPRING: Rgb = [255, 234, 204];
const TINT_SUMMER: Rgb = [255, 208, 118];
const TINT_AUTUMN: Rgb = [245, 162, 78];
const TINT_WINTER_MULTIPLY: Rgb = [174, 204, 255];

const SUN_TITLE: Rgb = [255, 222, 144];
const SUN_SPRING: Rgb = [255, 234, 186];
const SUN_SUMMER: Rgb = [255, 218, 122];
const SUN_AUTUMN: Rgb = [255, 168, 84];
const SUN_WINTER: Rgb = [178, 214, 255];

const HEARTH_POOL = 14;
const TITLE_EMBERS = 34;
const REALM_DUST = 22;
const WEATHER_COUNT = 42;
const PILLAR_POOL = 4;
const PILLAR_RINGS = 3;
const PILLAR_SPARKS = 14;

const BEAM_CFGS = [
  { nx: 0.25, ws: 0.92, deg: -26, sway: 22, sSpd: 0.28, bSpd: 0.55, ph: 0.0, a: 0.16 },
  { nx: 0.58, ws: 1.15, deg: -28, sway: 26, sSpd: 0.22, bSpd: 0.44, ph: 1.8, a: 0.19 },
  { nx: 0.90, ws: 0.88, deg: -25, sway: 18, sSpd: 0.31, bSpd: 0.62, ph: 3.4, a: 0.15 },
];

const clamp = (v: number, lo: number, hi: number) => (v < lo ? lo : v > hi ? hi : v);
const rgbHex = (r: number, g: number, b: number) =>
  (clamp(Math.round(r), 0, 255) << 16) | (clamp(Math.round(g), 0, 255) << 8) | clamp(Math.round(b), 0, 255);

function addStops(g: CanvasGradient, stops: readonly (readonly [number, string])[]): CanvasGradient {
  for (const [o, c] of stops) g.addColorStop(o, c);
  return g;
}

export function parseColorHex(color: number | string | undefined, fallback: number): number {
  if (typeof color === 'number' && Number.isFinite(color)) return color & 0xffffff;
  if (typeof color === 'string') {
    const t = color.trim();
    const m6 = /^#?([0-9a-f]{6})$/i.exec(t);
    if (m6) return parseInt(m6[1], 16);
    const m3 = /^#?([0-9a-f]{3})$/i.exec(t);
    if (m3) {
      const s = m3[1];
      return parseInt(`${s[0]}${s[0]}${s[1]}${s[1]}${s[2]}${s[2]}`, 16);
    }
  }
  return fallback;
}

interface SunbeamSlot {
  sp: PIXI.Sprite;
  nx: number;
  ws: number;
  rad: number;
  sway: number;
  sSpd: number;
  bSpd: number;
  ph: number;
  a: number;
}
interface EmberSlot {
  sp: PIXI.Sprite;
  nx: number;
  ph: number;
  dur: number;
  sway: number;
  freq: number;
  sc: number;
  a: number;
}
interface DustSlot {
  sp: PIXI.Sprite;
  x: number;
  y: number;
  vx: number;
  vy: number;
  ph: number;
  tw: number;
  sc: number;
  a: number;
}
interface WeatherSlot {
  sp: PIXI.Sprite;
  x: number;
  y: number;
  spd: number;
  ph: number;
  freq: number;
  amp: number;
  rot: number;
  sz: number;
  v: number;
}
interface PillarSlot {
  root: PIXI.Container;
  flare: PIXI.Sprite;
  rings: PIXI.Sprite[];
  sparks: PIXI.Sprite[];
  seeds: Array<{ a: number; r: number; ph: number; sc: number }>;
}

export class Hd2dLightingRig {
  private readonly stage: Hd2dStage;
  private readonly texCache = new CanvasTextureCache(20);
  private readonly unsubResize: () => void;

  private readonly lightingRoot = new PIXI.Container();
  private readonly sunbeamGroup = new PIXI.Container();
  private readonly hearthGroup = new PIXI.Container();
  private readonly particleRoot = new PIXI.Container();
  private readonly titleEmberGroup = new PIXI.Container();
  private readonly realmDustGroup = new PIXI.Container();
  private readonly weatherGroup = new PIXI.Container();
  private readonly skyPillarGroup = new PIXI.Container();

  private readonly seasonalTintSprite: PIXI.Sprite;
  private readonly vignetteSprite: PIXI.Sprite;
  private readonly capitalCrownHalo: PIXI.Sprite;

  private readonly texRadialGlow: PIXI.Texture;
  private readonly texSunbeam: PIXI.Texture;
  private readonly texVignette: PIXI.Texture;
  private readonly texEmber: PIXI.Texture;
  private readonly texPetal: PIXI.Texture;
  private readonly texLeaf: PIXI.Texture;
  private readonly texSnow: PIXI.Texture;
  private readonly texSpark: PIXI.Texture;
  private readonly texRing: PIXI.Texture;

  private readonly sunbeams: SunbeamSlot[] = [];
  private readonly hearthSprites: PIXI.Sprite[] = [];
  private readonly titleEmbers: EmberSlot[] = [];
  private readonly realmDust: DustSlot[] = [];
  private readonly weatherParticles: WeatherSlot[] = [];
  private readonly skyPillarSlots: PillarSlot[] = [];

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

    this.texRadialGlow = this.mkRadial('hd2d_radial_glow', 128, [
      [0, 'rgba(255,255,255,1)'],
      [0.18, 'rgba(255,248,224,0.82)'],
      [0.45, 'rgba(255,224,156,0.36)'],
      [0.75, 'rgba(255,194,102,0.10)'],
      [1, 'rgba(255,180,80,0)'],
    ]);
    this.texEmber = this.mkRadial('hd2d_ember_mote', 32, [
      [0, 'rgba(255,255,255,1)'],
      [0.32, 'rgba(255,245,200,0.85)'],
      [0.68, 'rgba(255,210,120,0.25)'],
      [1, 'rgba(255,180,60,0)'],
    ]);
    this.texSunbeam = this.texCache.getOrCreate('hd2d_sunbeam', 160, 512, 1, false, (ctx, w, h) => {
      ctx.fillStyle = addStops(ctx.createLinearGradient(0, 0, w, 0), [
        [0, 'rgba(255,255,255,0)'],
        [0.22, 'rgba(255,255,255,0.24)'],
        [0.44, 'rgba(255,255,255,0.72)'],
        [0.5, 'rgba(255,255,255,0.96)'],
        [0.56, 'rgba(255,255,255,0.72)'],
        [0.78, 'rgba(255,255,255,0.22)'],
        [1, 'rgba(255,255,255,0)'],
      ]);
      ctx.fillRect(0, 0, w, h);
      ctx.globalCompositeOperation = 'destination-in';
      ctx.fillStyle = addStops(ctx.createLinearGradient(0, 0, 0, h), [
        [0, 'rgba(255,255,255,0)'],
        [0.14, 'rgba(255,255,255,0.92)'],
        [0.48, 'rgba(255,255,255,0.65)'],
        [0.82, 'rgba(255,255,255,0.22)'],
        [1, 'rgba(255,255,255,0)'],
      ]);
      ctx.fillRect(0, 0, w, h);
      ctx.globalCompositeOperation = 'source-over';
    });
    this.texVignette = this.texCache.getOrCreate('hd2d_tilt_vignette', 256, 256, 1, false, (ctx, w, h) => {
      ctx.fillStyle = addStops(ctx.createLinearGradient(0, 0, 0, h * 0.26), [
        [0, 'rgba(12,9,16,0.56)'],
        [0.45, 'rgba(16,11,18,0.22)'],
        [1, 'rgba(16,11,18,0)'],
      ]);
      ctx.fillRect(0, 0, w, h * 0.26);
      ctx.fillStyle = addStops(ctx.createLinearGradient(0, h * 0.72, 0, h), [
        [0, 'rgba(14,10,8,0)'],
        [0.55, 'rgba(14,10,8,0.24)'],
        [1, 'rgba(10,7,12,0.60)'],
      ]);
      ctx.fillRect(0, h * 0.72, w, h * 0.28);
      ctx.fillStyle = addStops(ctx.createRadialGradient(w * 0.5, h * 0.48, w * 0.36, w * 0.5, h * 0.5, w * 0.74), [
        [0, 'rgba(0,0,0,0)'],
        [0.72, 'rgba(18,12,8,0.08)'],
        [1, 'rgba(10,8,14,0.38)'],
      ]);
      ctx.fillRect(0, 0, w, h);
    });
    this.texPetal = this.texCache.getOrCreate('hd2d_petal', 24, 24, 1, false, (ctx, w, h) => {
      ctx.translate(w * 0.5, h * 0.5);
      ctx.fillStyle = addStops(ctx.createLinearGradient(-7, -7, 7, 7), [[0, '#fff5f7'], [0.55, '#fbcfe8'], [1, '#f472b6']]);
      ctx.beginPath();
      ctx.moveTo(0, -8);
      ctx.bezierCurveTo(7, -6, 8, 3, 0, 8);
      ctx.bezierCurveTo(-8, 3, -7, -6, 0, -8);
      ctx.fill();
    });
    this.texLeaf = this.texCache.getOrCreate('hd2d_maple_leaf', 28, 28, 1, false, (ctx, w, h) => {
      ctx.translate(w * 0.5, h * 0.5);
      ctx.fillStyle = '#ffffff';
      const pts = [[0, -10], [3, -4], [9, -5], [5, 1], [8, 6], [2, 5], [0, 10], [-2, 5], [-8, 6], [-5, 1], [-9, -5], [-3, -4]];
      ctx.beginPath();
      pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
      ctx.closePath();
      ctx.fill();
    });
    this.texSnow = this.texCache.getOrCreate('hd2d_snowflake', 24, 24, 1, false, (ctx, w, h) => {
      const c = w * 0.5;
      ctx.fillStyle = addStops(ctx.createRadialGradient(c, c, 0, c, c, c * 0.85), [
        [0, 'rgba(255,255,255,1)'],
        [0.45, 'rgba(224,242,254,0.82)'],
        [1, 'rgba(186,230,253,0)'],
      ]);
      ctx.fillRect(0, 0, w, h);
      ctx.translate(c, c);
      ctx.strokeStyle = 'rgba(255,255,255,0.9)';
      ctx.lineWidth = 1.4;
      for (let i = 0; i < 3; i++) {
        ctx.rotate(Math.PI / 3);
        ctx.beginPath();
        ctx.moveTo(-6.5, 0);
        ctx.lineTo(6.5, 0);
        ctx.stroke();
      }
    });
    this.texSpark = this.texCache.getOrCreate('hd2d_spark_diamond', 32, 32, 1, false, (ctx, w, h) => {
      const c = w * 0.5;
      ctx.fillStyle = addStops(ctx.createRadialGradient(c, c, 0, c, c, c), [
        [0, 'rgba(255,255,255,0.95)'],
        [0.35, 'rgba(255,244,196,0.45)'],
        [1, 'rgba(255,210,96,0)'],
      ]);
      ctx.fillRect(0, 0, w, h);
      ctx.translate(c, c);
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.moveTo(0, -12);
      ctx.quadraticCurveTo(2.2, -2.2, 12, 0);
      ctx.quadraticCurveTo(2.2, 2.2, 0, 12);
      ctx.quadraticCurveTo(-2.2, 2.2, -12, 0);
      ctx.quadraticCurveTo(-2.2, -2.2, 0, -12);
      ctx.fill();
    });
    this.texRing = this.texCache.getOrCreate('hd2d_shockwave_ring', 128, 128, 1, false, (ctx, w) => {
      const c = w * 0.5;
      ctx.fillStyle = addStops(ctx.createRadialGradient(c, c, c * 0.62, c, c, c), [
        [0, 'rgba(255,255,255,0)'],
        [0.45, 'rgba(255,244,196,0.32)'],
        [0.74, 'rgba(255,255,255,0.96)'],
        [0.88, 'rgba(255,232,150,0.40)'],
        [1, 'rgba(255,210,90,0)'],
      ]);
      ctx.beginPath();
      ctx.arc(c, c, c, 0, Math.PI * 2);
      ctx.fill();
    });

    this.stage.worldLayer.filters = null;
    this.seasonalTintSprite = new PIXI.Sprite(PIXI.Texture.WHITE);
    this.seasonalTintSprite.name = 'hd2dSeasonalTintOverlay';
    this.seasonalTintSprite.blendMode = PIXI.BLEND_MODES.SCREEN;
    this.seasonalTintSprite.tint = rgbHex(...TINT_SPRING);
    this.seasonalTintSprite.alpha = 0.08;
    this.seasonalTintSprite.visible = this.colorGradingEnabled;

    this.vignetteSprite = new PIXI.Sprite(this.texVignette);
    this.vignetteSprite.name = 'hd2dTiltShiftVignette';
    this.vignetteSprite.alpha = 0.65;

    this.lightingRoot.name = 'hd2dLightingRig';
    this.hearthGroup.name = 'hd2dCityHearths';
    this.sunbeamGroup.name = 'hd2dSunbeams';
    this.lightingRoot.addChild(this.seasonalTintSprite, this.hearthGroup, this.vignetteSprite, this.sunbeamGroup);
    this.stage.worldLightingLayer.addChild(this.lightingRoot);

    for (const c of BEAM_CFGS) {
      const sp = new PIXI.Sprite(this.texSunbeam);
      sp.anchor.set(0.5, 0.08);
      sp.blendMode = PIXI.BLEND_MODES.ADD;
      const rad = (c.deg * Math.PI) / 180;
      sp.rotation = rad;
      this.sunbeamGroup.addChild(sp);
      this.sunbeams.push({ sp, nx: c.nx, ws: c.ws, rad, sway: c.sway, sSpd: c.sSpd, bSpd: c.bSpd, ph: c.ph, a: c.a });
    }

    for (let i = 0; i < HEARTH_POOL; i++) {
      const sp = this.mkAddSprite(this.texRadialGlow);
      sp.visible = false;
      this.hearthGroup.addChild(sp);
      this.hearthSprites.push(sp);
    }
    this.capitalCrownHalo = this.mkAddSprite(this.texRadialGlow);
    this.capitalCrownHalo.tint = 0xffcf5c;
    this.capitalCrownHalo.visible = false;
    this.hearthGroup.addChild(this.capitalCrownHalo);

    this.particleRoot.name = 'hd2dParticles';
    this.particleRoot.addChild(this.titleEmberGroup, this.realmDustGroup, this.weatherGroup, this.skyPillarGroup);
    this.stage.worldParticleLayer.addChild(this.particleRoot);

    this.initPools();
    this.resize(this.logicalW, this.logicalH);
    this.unsubResize = this.stage.onResize((w, h) => this.resize(w, h));
  }

  private mkRadial(key: string, size: number, stops: readonly (readonly [number, string])[]): PIXI.Texture {
    return this.texCache.getOrCreate(key, size, size, 1, false, (ctx, w, h) => {
      const c = w * 0.5;
      ctx.fillStyle = addStops(ctx.createRadialGradient(c, c, 0, c, c, c), stops);
      ctx.fillRect(0, 0, w, h);
    });
  }

  private mkAddSprite(tex: PIXI.Texture): PIXI.Sprite {
    const sp = new PIXI.Sprite(tex);
    sp.anchor.set(0.5);
    sp.blendMode = PIXI.BLEND_MODES.ADD;
    return sp;
  }

  private initPools(): void {
    const tints = [0xfff3b0, 0xfde047, 0xfbbf24, 0xffb347];
    for (let i = 0; i < TITLE_EMBERS; i++) {
      const sp = this.mkAddSprite(i % 4 === 0 ? this.texSpark : this.texEmber);
      sp.tint = tints[i % tints.length];
      this.titleEmberGroup.addChild(sp);
      const seed = (i * 37 + 19) % 100;
      this.titleEmbers.push({
        sp,
        nx: 0.04 + ((i * 67 + seed * 3) % 92) / 100,
        ph: (i * 0.71) % 8.5,
        dur: 5.2 + (i % 6) * 1.15,
        sway: 10 + (i % 5) * 6.5,
        freq: 0.85 + (i % 4) * 0.32,
        sc: (i % 4 === 0 ? 0.24 : 0.28) + (i % 5) * 0.08,
        a: 0.56 + (i % 3) * 0.16,
      });
    }

    for (let i = 0; i < REALM_DUST; i++) {
      const sp = this.mkAddSprite(this.texEmber);
      sp.tint = i % 3 === 0 ? 0xfff8dc : 0xfde68a;
      this.realmDustGroup.addChild(sp);
      this.realmDust.push({
        sp,
        x: (((i * 53 + 17) % 100) / 100) * this.logicalW,
        y: (((i * 79 + 29) % 100) / 100) * this.logicalH,
        vx: -8 - (i % 4) * 3.5,
        vy: -5 - (i % 3) * 2.5,
        ph: i * 1.37,
        tw: 1.4 + (i % 5) * 0.45,
        sc: 0.2 + (i % 4) * 0.07,
        a: 0.34 + (i % 3) * 0.11,
      });
    }

    for (let i = 0; i < WEATHER_COUNT; i++) {
      const sp = new PIXI.Sprite(this.texPetal);
      sp.anchor.set(0.5);
      this.weatherGroup.addChild(sp);
      this.weatherParticles.push({
        sp,
        x: (((i * 43 + 11) % 100) / 100) * this.logicalW,
        y: (((i * 67 + 23) % 100) / 100) * this.logicalH,
        spd: 0.72 + (i % 7) * 0.11,
        ph: i * 0.93,
        freq: 1.1 + (i % 5) * 0.34,
        amp: 12 + (i % 4) * 6,
        rot: (i % 2 === 0 ? 1 : -1) * (0.8 + (i % 5) * 0.38),
        sz: 0.38 + (i % 5) * 0.1,
        v: ((i * 29) % 100) / 100,
      });
    }

    for (let p = 0; p < PILLAR_POOL; p++) {
      const root = new PIXI.Container();
      root.visible = false;
      const flare = this.mkAddSprite(this.texRadialGlow);
      root.addChild(flare);
      const rings: PIXI.Sprite[] = [];
      for (let r = 0; r < PILLAR_RINGS; r++) {
        const ring = this.mkAddSprite(this.texRing);
        root.addChild(ring);
        rings.push(ring);
      }
      const sparks: PIXI.Sprite[] = [];
      const seeds: PillarSlot['seeds'] = [];
      for (let s = 0; s < PILLAR_SPARKS; s++) {
        const sp = this.mkAddSprite(this.texSpark);
        root.addChild(sp);
        sparks.push(sp);
        seeds.push({ a: (s / PILLAR_SPARKS) * Math.PI * 2, r: 14 + (s % 4) * 9, ph: (s * 0.27) % 1, sc: 0.26 + (s % 4) * 0.11 });
      }
      this.skyPillarGroup.addChild(root);
      this.skyPillarSlots.push({ root, flare, rings, sparks, seeds });
    }
  }

  public setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    const vis = enabled && this.lastMode !== 'hidden';
    this.lightingRoot.visible = vis;
    this.particleRoot.visible = vis;
    this.seasonalTintSprite.visible = vis && this.colorGradingEnabled;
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
    for (const sp of [this.seasonalTintSprite, this.vignetteSprite]) {
      sp.position.set(0, 0);
      sp.width = this.logicalW;
      sp.height = this.logicalH;
    }
  }

  public update(
    dt: number,
    mode: Hd2dLightingMode,
    seasonProgress = 0,
    cityAnchors: readonly Hd2dCityAnchor[] = [],
    skyPillars: readonly Hd2dSkyPillarInput[] = []
  ): void {
    if (this.destroyed) return;
    const cDt = clamp(Number.isFinite(dt) ? dt : 0, 0, 0.05);
    this.timeSec += cDt;
    this.lastMode = mode;

    const active = this.enabled && mode !== 'hidden';
    this.lightingRoot.visible = active;
    this.particleRoot.visible = active;
    if (!active) return;

    const w = getSeasonWeights(this.seasonsEnabled ? seasonProgress : 1);

    this.seasonalTintSprite.visible = this.colorGradingEnabled;
    if (this.colorGradingEnabled) {
      if (mode === 'title') {
        this.seasonalTintSprite.blendMode = PIXI.BLEND_MODES.SCREEN;
        this.seasonalTintSprite.tint = rgbHex(...TINT_TITLE);
        this.seasonalTintSprite.alpha = 0.08;
      } else if (w.winter > 0.52) {
        const winterFade = clamp((w.winter - 0.52) / 0.48, 0, 1);
        this.seasonalTintSprite.blendMode = PIXI.BLEND_MODES.MULTIPLY;
        this.seasonalTintSprite.tint = rgbHex(...TINT_WINTER_MULTIPLY);
        this.seasonalTintSprite.alpha = 0.06 + winterFade * 0.08;
      } else {
        const warm = Math.max(0.001, w.spring + w.summer + w.autumn);
        const r = (TINT_SPRING[0] * w.spring + TINT_SUMMER[0] * w.summer + TINT_AUTUMN[0] * w.autumn) / warm;
        const g = (TINT_SPRING[1] * w.spring + TINT_SUMMER[1] * w.summer + TINT_AUTUMN[1] * w.autumn) / warm;
        const b = (TINT_SPRING[2] * w.spring + TINT_SUMMER[2] * w.summer + TINT_AUTUMN[2] * w.autumn) / warm;
        const baseA = (0.07 * w.spring + 0.11 * w.summer + 0.12 * w.autumn) / warm;
        const atten = w.winter > 0.25 ? clamp((0.52 - w.winter) / 0.27, 0, 1) : 1;
        this.seasonalTintSprite.blendMode = PIXI.BLEND_MODES.SCREEN;
        this.seasonalTintSprite.tint = rgbHex(r, g, b);
        this.seasonalTintSprite.alpha = baseA * atten;
      }
    }

    this.vignetteSprite.visible = true;
    this.vignetteSprite.alpha = mode === 'title' ? 0.36 : 0.64;
    this.updateSunbeams(mode, w);
    this.updateCityHearths(mode, w, cityAnchors);

    this.titleEmberGroup.visible = mode === 'title';
    this.realmDustGroup.visible = mode === 'realm';
    this.weatherGroup.visible = mode === 'realm' && this.seasonsEnabled;
    this.skyPillarGroup.visible = mode === 'realm' && skyPillars.length > 0;

    if (mode === 'title') {
      this.updateTitleEmbers();
    } else {
      this.updateRealmDust(cDt, w);
      if (this.seasonsEnabled) this.updateWeather(cDt, w);
      this.updateSkyPillars(skyPillars);
    }
  }

  private updateSunbeams(mode: Hd2dLightingMode, w: SeasonWeights): void {
    const tint =
      mode === 'title'
        ? rgbHex(...SUN_TITLE)
        : rgbHex(
            SUN_SPRING[0] * w.spring + SUN_SUMMER[0] * w.summer + SUN_AUTUMN[0] * w.autumn + SUN_WINTER[0] * w.winter,
            SUN_SPRING[1] * w.spring + SUN_SUMMER[1] * w.summer + SUN_AUTUMN[1] * w.autumn + SUN_WINTER[1] * w.winter,
            SUN_SPRING[2] * w.spring + SUN_SUMMER[2] * w.summer + SUN_AUTUMN[2] * w.autumn + SUN_WINTER[2] * w.winter
          );
    const alphaMul =
      mode === 'title' ? 1.08 : 0.92 * w.spring + 1.08 * w.summer + 1.02 * w.autumn + 0.74 * w.winter;
    const shaftH = Math.max(this.logicalH * 0.92, 540);
    const widthUnit = Math.max(72, this.logicalW * 0.22);

    for (const b of this.sunbeams) {
      const sway = Math.sin(this.timeSec * b.sSpd + b.ph) * b.sway;
      const breath = 0.72 + 0.28 * Math.sin(this.timeSec * b.bSpd + b.ph * 1.3);
      b.sp.position.set(b.nx * this.logicalW + sway, -this.logicalH * 0.06);
      b.sp.width = widthUnit * b.ws;
      b.sp.height = shaftH;
      b.sp.rotation = b.rad + Math.sin(this.timeSec * 0.18 + b.ph) * 0.025;
      b.sp.tint = tint;
      b.sp.alpha = clamp(b.a * breath * alphaMul, 0, 0.36);
    }
  }

  private updateCityHearths(mode: Hd2dLightingMode, w: SeasonWeights, anchors: readonly Hd2dCityAnchor[]): void {
    const show = mode === 'realm' && anchors.length > 0;
    this.hearthGroup.visible = show;
    if (!show) return;

    const boost = 0.86 * w.spring + 0.82 * w.summer + 1.08 * w.autumn + 1.22 * w.winter;
    let capital: Hd2dCityAnchor | null = null;
    const count = Math.min(anchors.length, this.hearthSprites.length);

    for (let i = 0; i < this.hearthSprites.length; i++) {
      const sp = this.hearthSprites[i];
      if (i >= count) {
        sp.visible = false;
        continue;
      }
      const a = anchors[i];
      if (a.isCapital) capital = a;
      const flick = 0.84 + 0.11 * Math.sin(this.timeSec * 2.6 + i * 1.91) + 0.05 * Math.sin(this.timeSec * 5.9 + i * 3.17);
      const diam = (a.radius ?? (a.isCapital ? 68 : 44)) * 2 * (0.95 + 0.08 * flick);
      sp.visible = true;
      sp.position.set(a.x, a.y + 4);
      sp.width = diam * 0.78;
      sp.height = diam * 0.54;
      sp.tint = parseColorHex(a.color, a.isCapital ? 0xf5b841 : 0xe89b38);
      sp.alpha = clamp((a.isCapital ? 0.14 : 0.11) * flick * boost * (a.intensity ?? 1), 0, 0.24);
    }

    if (capital) {
      const pulse = 0.85 + 0.15 * Math.sin(this.timeSec * 1.9);
      const r = capital.radius ?? 68;
      this.capitalCrownHalo.visible = true;
      this.capitalCrownHalo.position.set(capital.x, capital.y - 6);
      this.capitalCrownHalo.width = r * 2.1 * (0.96 + 0.04 * pulse);
      this.capitalCrownHalo.height = r * 1.5 * (0.96 + 0.04 * pulse);
      this.capitalCrownHalo.alpha = clamp(0.11 * pulse * boost, 0, 0.18);
    } else {
      this.capitalCrownHalo.visible = false;
    }
  }

  private updateTitleEmbers(): void {
    const t = this.timeSec;
    for (const p of this.titleEmbers) {
      const prog = ((t + p.ph) % p.dur) / p.dur;
      const fade = prog < 0.14 ? prog / 0.14 : prog > 0.78 ? Math.max(0, (1 - prog) / 0.22) : 1;
      const tw = 0.72 + 0.28 * Math.sin(t * 4.2 + p.ph * 2.1);
      p.sp.position.set(p.nx * this.logicalW + Math.sin(t * p.freq + p.ph) * p.sway, this.logicalH * (1.04 - prog * 1.1));
      p.sp.scale.set(p.sc * (0.85 + 0.25 * tw));
      p.sp.alpha = p.a * fade * tw;
      p.sp.rotation = t * 0.45 + p.ph;
    }
  }

  private updateRealmDust(dt: number, w: SeasonWeights): void {
    const tint = rgbHex(
      255 * (w.spring + w.summer + w.autumn) + 210 * w.winter,
      240 * w.spring + 228 * w.summer + 196 * w.autumn + 235 * w.winter,
      195 * w.spring + 150 * w.summer + 128 * w.autumn + 255 * w.winter
    );
    const t = this.timeSec;
    for (const m of this.realmDust) {
      m.x += (m.vx + Math.sin(t * 0.7 + m.ph) * 5) * dt;
      m.y += (m.vy + Math.cos(t * 0.55 + m.ph) * 4) * dt;
      if (m.x < -16) m.x = this.logicalW + 16;
      else if (m.x > this.logicalW + 16) m.x = -16;
      if (m.y < -16) m.y = this.logicalH + 16;
      else if (m.y > this.logicalH + 16) m.y = -16;
      const tw = 0.45 + 0.55 * Math.sin(t * m.tw + m.ph);
      m.sp.position.set(m.x, m.y);
      m.sp.scale.set(m.sc * (0.82 + 0.24 * tw));
      m.sp.tint = tint;
      m.sp.alpha = m.a * tw;
    }
  }

  private updateWeather(dt: number, w: SeasonWeights): void {
    const dom =
      w.summer >= w.spring && w.summer >= w.autumn && w.summer >= w.winter ? 'summer'
      : w.autumn >= w.spring && w.autumn >= w.winter ? 'autumn'
      : w.winter >= w.spring ? 'winter' : 'spring';
    const fade = clamp((w[dom] - 0.35) / 0.45, 0, 1);
    const t = this.timeSec;

    for (const p of this.weatherParticles) {
      const sp = p.sp;
      const sway = Math.sin(t * p.freq + p.ph) * p.amp;
      if (dom === 'spring') {
        if (sp.texture !== this.texPetal) sp.texture = this.texPetal;
        sp.blendMode = PIXI.BLEND_MODES.NORMAL;
        sp.tint = p.v < 0.35 ? 0xffe4ec : p.v < 0.72 ? 0xfbcfe8 : 0xf9a8d4;
        p.x += (-20 * p.spd + sway) * dt;
        p.y += 28 * p.spd * dt;
        sp.rotation += p.rot * dt;
        sp.scale.set(p.sz * (0.62 + 0.38 * Math.cos(t * 2.4 + p.ph)), p.sz);
        sp.alpha = 0.78 * fade;
      } else if (dom === 'summer') {
        if (sp.texture !== this.texSpark) sp.texture = this.texSpark;
        sp.blendMode = PIXI.BLEND_MODES.ADD;
        sp.tint = p.v < 0.5 ? 0xfef08a : 0xfbbf24;
        p.x += (-12 * p.spd + sway * 0.7) * dt;
        p.y += -14 * p.spd * dt;
        const gl = 0.45 + 0.55 * Math.sin(t * 3.1 + p.ph);
        sp.rotation = t * 0.6 + p.ph;
        sp.scale.set(p.sz * 0.65 * (0.7 + 0.35 * gl));
        sp.alpha = 0.58 * gl * fade;
      } else if (dom === 'autumn') {
        if (sp.texture !== this.texLeaf) sp.texture = this.texLeaf;
        sp.blendMode = PIXI.BLEND_MODES.NORMAL;
        sp.tint = p.v < 0.36 ? 0xf59e0b : p.v < 0.7 ? 0xea580c : 0xdc2626;
        p.x += (-28 * p.spd + sway * 1.15) * dt;
        p.y += 34 * p.spd * dt;
        sp.rotation += p.rot * 1.25 * dt;
        sp.scale.set(p.sz * 0.92 * (0.52 + 0.48 * Math.sin(t * 2.8 + p.ph)), p.sz * 0.92);
        sp.alpha = 0.82 * fade;
      } else {
        if (sp.texture !== this.texSnow) sp.texture = this.texSnow;
        sp.blendMode = PIXI.BLEND_MODES.SCREEN;
        sp.tint = p.v < 0.5 ? 0xffffff : 0xdbeafe;
        p.x += (-10 * p.spd + Math.sin(t * p.freq * 0.8 + p.ph) * p.amp * 0.8) * dt;
        p.y += 32 * p.spd * dt;
        sp.rotation += p.rot * 0.35 * dt;
        sp.scale.set(p.sz * 0.86);
        sp.alpha = 0.78 * fade;
      }
      if (p.x < -24) p.x = this.logicalW + 24;
      else if (p.x > this.logicalW + 24) p.x = -24;
      if (p.y < -24) p.y = this.logicalH + 24;
      else if (p.y > this.logicalH + 24) p.y = -24;
      sp.position.set(p.x, p.y);
    }
  }

  private updateSkyPillars(pillars: readonly Hd2dSkyPillarInput[]): void {
    const count = Math.min(pillars.length, this.skyPillarSlots.length);
    for (let i = 0; i < this.skyPillarSlots.length; i++) {
      const slot = this.skyPillarSlots[i];
      if (i >= count) {
        slot.root.visible = false;
        continue;
      }
      const pl = pillars[i];
      const p = clamp(pl.elapsed / Math.max(0.2, pl.duration || 2), 0, 1);
      if (p >= 1) {
        slot.root.visible = false;
        continue;
      }
      slot.root.visible = true;
      slot.root.position.set(pl.x, pl.y);
      const tint = parseColorHex(pl.color, 0xfbbf24);
      const env = p < 0.1 ? p / 0.1 : p > 0.7 ? Math.max(0, (1 - p) / 0.3) : 1;
      const sz = 96 * (0.92 + 0.1 * (0.88 + 0.12 * Math.sin(this.timeSec * 18 + i * 2.1))) * (0.65 + 0.35 * env);

      slot.flare.position.set(0, 6);
      slot.flare.width = sz;
      slot.flare.height = sz * 0.54;
      slot.flare.tint = tint;
      slot.flare.alpha = clamp(0.22 * env, 0, 0.28);

      slot.rings.forEach((ring, r) => {
        const rp = (pl.elapsed * 1.05 + r * 0.33) % 1;
        const rad = 26 + (1 - Math.pow(1 - rp, 2.2)) * 88;
        ring.position.set(0, 4);
        ring.width = rad * 2;
        ring.height = rad * 1.08;
        ring.tint = r === 0 ? 0xfffbeb : tint;
        ring.alpha = clamp((1 - rp) * 0.44 * env, 0, 0.52);
      });

      const maxRise = Math.min(this.logicalH * 0.24, 150);
      slot.sparks.forEach((sp, s) => {
        const sd = slot.seeds[s];
        const spP = (pl.elapsed * 1.1 + sd.ph) % 1;
        const theta = sd.a + pl.elapsed * 2.8;
        const fade = spP < 0.15 ? spP / 0.15 : spP > 0.72 ? Math.max(0, (1 - spP) / 0.28) : 1;
        sp.position.set(Math.cos(theta) * (24 + sd.r * 0.65), -spP * maxRise);
        sp.scale.set(sd.sc * 0.68 * (0.8 + 0.25 * (1 - spP)));
        sp.rotation = theta * 0.4;
        sp.tint = s % 3 === 0 ? 0xfffdf2 : tint;
        sp.alpha = clamp(0.62 * fade * env, 0, 0.68);
      });
    }
  }

  public destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    this.unsubResize();
    this.stage.worldLayer.filters = null;
    this.lightingRoot.parent?.removeChild(this.lightingRoot);
    this.particleRoot.parent?.removeChild(this.particleRoot);
    try { this.lightingRoot.destroy({ children: true }); } catch { /* noop */ }
    try { this.particleRoot.destroy({ children: true }); } catch { /* noop */ }
    this.texCache.destroy();
  }
}
