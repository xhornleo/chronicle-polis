import { create2DCanvas, get2DContext, isDrawableImage } from './canvas2d';
import { SPIRIT_DOCTRINES } from './gameData';
import { t, tr } from './i18n';
import {
  drawAnimatedSquadUnit, drawArticulatedHeroPuppet, drawBlenderVfxStrip,
  mapSkillVfxToBlenderKey, resolveUnitAnimStrip,
} from './pixelSkeletonRig';
import { FormationId, Lang, LiveBattleState, SkillVfxType } from './types';
import { WarPixelSpriteMap } from './warMapRenderer';

export const DIORAMA_BATTLE_W = 560;
let generalFlashCanvas: HTMLCanvasElement | null = null;
export const DIORAMA_BATTLE_H = 260;

export interface BattleGeneralVisuals {
  allyFullBody?: HTMLImageElement | HTMLCanvasElement | null;
  enemyPortrait?: HTMLImageElement | HTMLCanvasElement | null;
  enemyFullBody?: HTMLImageElement | HTMLCanvasElement | null;
  comboPartnerPortrait?: HTMLImageElement | HTMLCanvasElement | null;
}

type UnitSpriteKind = 'shield' | 'cavalry' | 'archer' | 'boss';
const fallbackUnitCache: Partial<Record<`${UnitSpriteKind}_${'ally' | 'foe'}`, HTMLCanvasElement>> = {};
const tintedEnemyCache = new WeakMap<HTMLImageElement | HTMLCanvasElement, HTMLCanvasElement>();

// Offscreen static arena cache avoids rescaling full-res arena + recreating gradients every frame
let arenaCacheCanvas: HTMLCanvasElement | null = null;
let arenaCacheImgRef: HTMLImageElement | null = null;

function ensureArenaBackdropCache(arenaImg: HTMLImageElement | null): HTMLCanvasElement {
  const valid = isDrawableImage(arenaImg) ? arenaImg : null;
  if (arenaCacheCanvas && arenaCacheImgRef === valid) return arenaCacheCanvas;
  const cw = DIORAMA_BATTLE_W + 12, ch = DIORAMA_BATTLE_H + 12;
  const scale = 2;
  if (!arenaCacheCanvas) arenaCacheCanvas = create2DCanvas(cw * scale, ch * scale);
  const actx = get2DContext(arenaCacheCanvas);
  actx.save();
  actx.setTransform(scale, 0, 0, scale, 0, 0);
  actx.imageSmoothingEnabled = true;
  if (valid) {
    actx.drawImage(valid, 0, 0, cw, ch);
  } else {
    actx.fillStyle = '#475569'; actx.fillRect(0, 0, cw, 78);
    actx.fillStyle = '#8b6f47'; actx.fillRect(0, 78, cw, 58);
    actx.fillStyle = '#b08b57'; actx.fillRect(0, 136, cw, ch - 136);
  }
  const ray = actx.createLinearGradient(6, 6, 6 + DIORAMA_BATTLE_W * 0.65, 6 + DIORAMA_BATTLE_H * 0.85);
  ray.addColorStop(0, 'rgba(254,240,138,0.20)'); ray.addColorStop(0.55, 'rgba(254,215,130,0.05)'); ray.addColorStop(1, 'rgba(254,215,130,0)');
  actx.fillStyle = ray;
  actx.beginPath(); actx.moveTo(6 + DIORAMA_BATTLE_W * 0.06, 6); actx.lineTo(6 + DIORAMA_BATTLE_W * 0.44, 6);
  actx.lineTo(6 + DIORAMA_BATTLE_W * 0.76, ch - 6); actx.lineTo(6 + DIORAMA_BATTLE_W * 0.24, ch - 6); actx.closePath(); actx.fill();
  const vig = actx.createRadialGradient(cw * 0.5, ch * 0.54, 86, cw * 0.5, ch * 0.54, DIORAMA_BATTLE_W * 0.66);
  vig.addColorStop(0, 'rgba(255,248,225,0)'); vig.addColorStop(1, 'rgba(20,12,8,0.36)');
  actx.fillStyle = vig; actx.fillRect(0, 0, cw, ch);
  actx.restore();
  arenaCacheImgRef = valid;
  return arenaCacheCanvas;
}

const formationToUnitKind = (f: FormationId): UnitSpriteKind => f === 'cavalry' ? 'cavalry' : f === 'volley' ? 'archer' : 'shield';

function getFallbackUnitSprite(kind: UnitSpriteKind, isAlly: boolean): HTMLCanvasElement {
  const key = `${kind}_${isAlly ? 'ally' : 'foe'}` as const;
  if (fallbackUnitCache[key]) return fallbackUnitCache[key]!;
  const canvas = create2DCanvas(24, 24), ctx = get2DContext(canvas);
  ctx.imageSmoothingEnabled = false;
  const out = '#1a120b', skin = '#f2c49b', wood = '#78350f';
  const cloth = isAlly ? '#2563eb' : kind === 'boss' ? '#991b1b' : '#dc2626';
  const hi = isAlly ? '#60a5fa' : kind === 'boss' ? '#f59e0b' : '#f87171';
  const metal = kind === 'boss' ? '#475569' : '#e2e8f0', trim = isAlly ? '#fbbf24' : '#f59e0b';
  const px = (x: number, y: number, w: number, h: number, col: string) => { ctx.fillStyle = col; ctx.fillRect(x, y, w, h); };

  if (kind === 'cavalry') {
    const horse = isAlly ? '#8b5a2b' : '#3d281f', hHi = isAlly ? '#b47b44' : '#5e4032';
    px(4, 13, 13, 6, out); px(5, 14, 11, 4, horse); px(6, 14, 7, 2, hHi);
    px(5, 19, 2, 4, out); px(8, 19, 2, 3, out); px(13, 19, 2, 4, out); px(15, 19, 2, 3, out);
    px(15, 9, 4, 6, out); px(16, 10, 2, 4, horse); px(18, 10, 3, 3, out); px(18, 11, 2, 1, hHi);
    px(7, 13, 7, 4, cloth); px(8, 13, 5, 1, trim); px(8, 7, 5, 6, out); px(9, 8, 3, 4, cloth); px(9, 8, 2, 2, hi);
    px(9, 3, 4, 4, out); px(10, 4, 2, 2, skin); px(9, 2, 4, 2, metal); px(8, 1, 3, 1, trim);
    px(12, 9, 11, 2, out); px(12, 9, 10, 1, trim); px(17, 6, 4, 3, cloth);
  } else {
    const dy = kind === 'boss' ? -1 : 0;
    if (kind === 'boss') { px(3, 9 + dy, 5, 11, out); px(4, 10 + dy, 3, 9, cloth); px(4, 10 + dy, 2, 4, hi); }
    px(8, 18, 3, 4, out); px(12, 18, 3, 4, out); px(9, 19, 1, 2, '#334155'); px(13, 19, 1, 2, '#334155');
    px(7, 10 + dy, 9, 9, out); px(8, 11 + dy, 7, 7, cloth); px(8, 11 + dy, 3, 5, hi); px(8, 15 + dy, 7, 1, trim);
    px(8, 5 + dy, 7, 6, out); px(9, 7 + dy, 5, 3, skin); px(8, 4 + dy, 7, 3, metal); px(9, 3 + dy, 5, 1, kind === 'boss' ? '#fde047' : trim);
    if (kind === 'boss') { px(7, 2, 2, 2, '#fde047'); px(14, 2, 2, 2, '#fde047'); px(10, 1, 3, 2, '#ef4444'); px(16, 4, 3, 13, out); px(17, 5, 1, 10, '#f8fafc'); px(15, 13, 5, 2, trim); }
    else if (kind === 'shield') { px(14, 9, 5, 10, out); px(15, 10, 3, 8, trim); px(16, 11, 1, 6, cloth); px(11, 9, 11, 2, out); px(12, 9, 9, 1, metal); }
    else { px(16, 7, 2, 10, out); px(17, 8, 1, 8, wood); px(15, 7, 1, 1, wood); px(15, 16, 1, 1, wood); px(13, 11, 9, 2, out); px(14, 11, 7, 1, '#fef08a'); }
  }
  return (fallbackUnitCache[key] = canvas);
}

function getEnemyTintedSprite(src: HTMLImageElement | HTMLCanvasElement): HTMLImageElement | HTMLCanvasElement {
  const cached = tintedEnemyCache.get(src);
  if (cached) return cached;
  try {
    const sw = (src as HTMLImageElement).naturalWidth || src.width || 0, sh = (src as HTMLImageElement).naturalHeight || src.height || 0;
    if (sw <= 0 || sh <= 0) return src;
    const off = create2DCanvas(sw, sh, true), octx = get2DContext(off, true);
    octx.imageSmoothingEnabled = false; octx.drawImage(src, 0, 0, sw, sh);
    const imgData = octx.getImageData(0, 0, sw, sh), d = imgData.data;
    for (let i = 0; i < d.length; i += 4) {
      if (d[i + 3] >= 24 && d[i + 2] > d[i] + 14 && d[i + 2] > 52) {
        const r = d[i], g = d[i + 1], b = d[i + 2];
        d[i] = Math.min(255, Math.round(b * 0.96 + 22)); d[i + 1] = Math.round(g * 0.44); d[i + 2] = Math.round(r * 0.65 + 14);
      }
    }
    octx.putImageData(imgData, 0, 0); tintedEnemyCache.set(src, off);
    return off;
  } catch { return src; }
}

function resolveUnitSprite(kind: UnitSpriteKind, isAlly: boolean, pixelSprites?: WarPixelSpriteMap): HTMLImageElement | HTMLCanvasElement {
  const key = kind === 'shield' ? 'pixel_unit_shield' : kind === 'cavalry' ? 'pixel_unit_cavalry' : kind === 'archer' ? 'pixel_unit_archer' : 'pixel_unit_boss';
  const raw = pixelSprites?.[key];
  if (isDrawableImage(raw)) return (!isAlly && kind !== 'boss') ? getEnemyTintedSprite(raw) : raw;
  return getFallbackUnitSprite(kind, isAlly);
}

interface GeneralAnimState {
  lungeX: number; hopY: number; leanRad: number; scaleX: number; scaleY: number;
  attackSwingProg: number; impactSparkProg: number; hitFlash: boolean;
}

function computeGeneralAnimState(timeSec: number, phaseOffset: number, finished: boolean, stunned: boolean, castingUlt: boolean, hitTimer: number): GeneralAnimState {
  if (finished) return { lungeX: 0, hopY: 0, leanRad: 0, scaleX: 1, scaleY: 1, attackSwingProg: 0, impactSparkProg: 0, hitFlash: false };
  if (castingUlt) return { lungeX: 24, hopY: -15 + Math.sin(timeSec * 14) * 2.5, leanRad: 0.1, scaleX: 1.07, scaleY: 1.07, attackSwingProg: 0, impactSparkProg: 0, hitFlash: false };
  if (stunned) return { lungeX: Math.round(Math.sin(timeSec * 42) * 3), hopY: 0, leanRad: -0.08, scaleX: 0.96, scaleY: 1.04, attackSwingProg: 0, impactSparkProg: 0, hitFlash: false };
  if (hitTimer > 0) {
    const hf = Math.min(1, hitTimer / 0.35);
    return { lungeX: -Math.round(hf * 11), hopY: -Math.round(Math.sin(hf * Math.PI) * 7), leanRad: -0.14 * hf, scaleX: 0.92, scaleY: 1.08, attackSwingProg: 0, impactSparkProg: 0, hitFlash: hitTimer > 0.14 };
  }
  const breath = Math.sin(timeSec * 7 + phaseOffset), cyc = ((timeSec + phaseOffset) % 1.35) / 1.35;
  if (cyc < 0.15) {
    const p = cyc / 0.15;
    return { lungeX: -Math.round(p * 7), hopY: Math.round(p * 2), leanRad: -0.1 * p, scaleX: 1.05, scaleY: 0.94, attackSwingProg: 0, impactSparkProg: 0, hitFlash: false };
  }
  if (cyc < 0.42) {
    const p = (cyc - 0.15) / 0.27, ease = Math.sin(p * Math.PI * 0.5);
    return { lungeX: Math.round(-7 + ease * 35), hopY: -Math.round(Math.sin(p * Math.PI) * 9), leanRad: 0.16 * ease, scaleX: 1.09, scaleY: 0.93, attackSwingProg: p, impactSparkProg: p >= 0.45 ? (p - 0.45) / 0.55 : 0, hitFlash: false };
  }
  if (cyc < 0.64) {
    const p = (cyc - 0.42) / 0.22;
    return { lungeX: Math.round(28 * (1 - p)), hopY: -Math.round(Math.sin(p * Math.PI) * 6), leanRad: 0.08 * (1 - p), scaleX: 0.97 + p * 0.03, scaleY: 1.03 - p * 0.03, attackSwingProg: 0, impactSparkProg: p < 0.35 ? 1 - p / 0.35 : 0, hitFlash: false };
  }
  return { lungeX: 0, hopY: Math.round(breath * 2.5), leanRad: breath * 0.03, scaleX: 1 + breath * 0.025, scaleY: 1 - breath * 0.025, attackSwingProg: 0, impactSparkProg: 0, hitFlash: false };
}

export function renderDioramaBattlefield(
  ctx: CanvasRenderingContext2D, bgImg: HTMLImageElement | null, battle: LiveBattleState, ageIndex: number,
  timeSec: number, spiritPortraitImg: HTMLImageElement | HTMLCanvasElement | null = null, lang: Lang = 'en',
  pixelSprites?: WarPixelSpriteMap, generalVisuals?: BattleGeneralVisuals
): void {
  const w = DIORAMA_BATTLE_W, h = DIORAMA_BATTLE_H;
  let shakeX = 0, shakeY = 0;
  if (!battle.finished) {
    const amp = battle.shakeTimer > 0 ? 5.8 * Math.min(1, battle.shakeTimer * 2.2) : (battle.skillCutinTimer > 0.35 || battle.enemyUltFxTimer > 0.3) ? 4.2 : 0.7;
    shakeX = Math.round(Math.sin(timeSec * 46) * amp);
    shakeY = Math.round(Math.cos(timeSec * 39) * amp * 0.6);
  }

  ctx.save();
  ctx.translate(shakeX, shakeY);

  // 1. Cached Full-Retina Static Arena + Sunbeams + Vignette (smooth bilinear scaling, zero shake shimmer)
  const arenaImg = (pixelSprites && isDrawableImage(pixelSprites.pixel_battle_arena)) ? (pixelSprites.pixel_battle_arena as HTMLImageElement) : bgImg;
  const arenaCache = ensureArenaBackdropCache(arenaImg);
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(arenaCache, 0, 0, arenaCache.width, arenaCache.height, -6, -6, w + 12, h + 12);
  ctx.imageSmoothingEnabled = false;

  if ((battle.wave === 2 || battle.isGreatEmpire) && !battle.finished) {
    ctx.fillStyle = `rgba(185,28,28,${((battle.wave === 2 ? 0.08 : 0.04) + Math.sin(timeSec * 5) * 0.025).toFixed(3)})`;
    ctx.fillRect(0, 0, w, h);
  }
  const allyUltActive = battle.skillCutinTimer > 0 && Boolean(battle.activeSpiritCard);
  const enemyUltActive = battle.enemyUltFxTimer > 0 && battle.isGreatEmpire;
  if (allyUltActive || enemyUltActive) {
    const dimA = Math.min(0.46, (allyUltActive ? battle.skillCutinTimer / 1.85 : battle.enemyUltFxTimer / 1.6) * 0.55);
    ctx.fillStyle = allyUltActive ? `rgba(14,16,30,${dimA.toFixed(2)})` : `rgba(34,8,12,${dimA.toFixed(2)})`;
    ctx.fillRect(0, 0, w, h);
  }

  // 2. Frontline Momentum & Dust/Embers
  const yourPct = Math.max(0, battle.yourHp / Math.max(1, battle.yourMaxHp));
  const enemyPct = Math.max(0, battle.enemyHp / Math.max(1, battle.enemyMaxHp));
  const frontX = Math.max(182, Math.min(380, Math.round(280 + (yourPct - enemyPct) * 84)));

  if (!battle.finished) {
    for (let i = 0; i < 10; i++) {
      const p = (timeSec * 1.2 + i * 0.19) % 1;
      ctx.fillStyle = `rgba(232,206,158,${((1 - p) * 0.45).toFixed(2)})`;
      ctx.fillRect(Math.round((frontX + Math.sin(i * 2.3) * 44 + (i % 2 === 0 ? -1 : 1) * p * 28) / 2) * 2, Math.round((142 + (i % 4) * 16 - p * 22) / 2) * 2, p < 0.5 ? 6 : 4, p < 0.5 ? 6 : 4);
    }
    for (let i = 0; i < 8; i++) {
      const ep = (timeSec * 0.55 + i * 0.17) % 1;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(254,240,138,0.72)' : 'rgba(251,146,60,0.65)';
      ctx.fillRect(Math.round(((i * 73 + timeSec * 18) % w) / 2) * 2, Math.round((h - 24 - ep * (h - 50)) / 2) * 2, 2, 2);
    }
  }

  // 3. Depth-Sorted Squads & Animated Generals
  const units: { y: number; draw: () => void }[] = [];
  const allyKind = formationToUnitKind(battle.formation), enemyForm = battle.enemyFormation ?? battle.rival.formation, enemyKind = formationToUnitKind(enemyForm);
  const allySprite = resolveUnitSprite(allyKind, true, pixelSprites), enemySprite = resolveUnitSprite(enemyKind, false, pixelSprites), bossSprite = resolveUnitSprite('boss', false, pixelSprites);
  const allyStrip = resolveUnitAnimStrip(allyKind, true, pixelSprites), enemyStrip = resolveUnitAnimStrip(enemyKind, false, pixelSprites);
  const hasAllySpirit = Boolean(battle.activeSpiritCard);

  const pushSquad = (isAlly: boolean, count: number, kind: UnitSpriteKind, sprite: HTMLImageElement | HTMLCanvasElement, strip: ReturnType<typeof resolveUnitAnimStrip>) => {
    const stunned = !isAlly && battle.enemyStunTimer > 0;
    const stunShake = stunned ? Math.round(Math.sin(timeSec * 36) * 2) : 0;
    for (let i = 0; i < count; i++) {
      const row = i % 3, col = Math.floor(i / 3);
      const stride = (battle.finished || stunned) ? 0 : Math.round(Math.sin(timeSec * 11 + i * (isAlly ? 1.3 : 1.5) + (isAlly ? 0 : 1)) * 2);
      const lunge = (!battle.finished && !stunned && col === 0) ? Math.round(Math.max(0, Math.sin(timeSec * 8.5 + i + (isAlly ? 0 : 2))) * 6) : 0;
      const ux = isAlly ? Math.round(frontX - (hasAllySpirit ? 48 : 28) - col * 36 - (row === 1 ? 10 : 0) + lunge) : Math.round(frontX + 54 + col * 36 + (row === 1 ? 10 : 0) - lunge + stunShake);
      const uy = Math.round(138 + row * 28 + stride * 0.5), isLead = isAlly && !hasAllySpirit && i === 0;
      const phaseOff = isAlly ? i * 0.63 : i * 0.71 + 1.2;
      units.push({
        y: uy,
        draw: () => strip
          ? drawAnimatedSquadUnit(ctx, { kind, strip, x: ux, y: uy, isAlly, isCommander: isLead, size: isLead ? 54 : 44, counterGlow: isAlly && battle.counterState === 'advantage', timeSec, phaseOffset: phaseOff, finished: battle.finished, stunned })
          : drawPixelSoldier(ctx, sprite, ux, uy, isAlly, isLead, isLead ? 50 : 40, isAlly && battle.counterState === 'advantage'),
      });
    }
  };
  pushSquad(true, Math.max(1, Math.min(8, Math.ceil(yourPct * 8))), allyKind, allySprite, allyStrip);
  pushSquad(false, Math.max(0, Math.min(8, Math.ceil(enemyPct * 8))), enemyKind, enemySprite, enemyStrip);

  const allyGenBaseX = frontX - 52, enemyGenBaseX = frontX + 54, genBaseY = 172;
  const allyAnim = computeGeneralAnimState(timeSec, 0.1, battle.finished, false, allyUltActive, battle.allyGeneralHitTimer);
  if (hasAllySpirit && battle.activeSpiritCard) {
    const isModularFull = Boolean(generalVisuals?.allyFullBody && isDrawableImage(generalVisuals.allyFullBody));
    units.push({
      y: genBaseY + 6,
      draw: () => drawAnimatedBattleGeneral(ctx, {
        sprite: isModularFull ? generalVisuals!.allyFullBody! : allySprite, isModularFull,
        x: Math.round(allyGenBaseX + allyAnim.lungeX), y: Math.round(genBaseY + allyAnim.hopY), baseY: genBaseY,
        isAlly: true, isGreatEmpire: false, vfxType: battle.allySkillVfxType, timeSec, phaseOffset: 0.1, anim: allyAnim,
        windupFrac: 0, stunned: false, castingUlt: allyUltActive, finished: battle.finished,
        nameLabel: t(battle.activeSpiritCard!.name, lang), pixelSprites,
      }),
    });
  }

  const windupFrac = battle.enemyWindupTimer > 0 && battle.enemyWindupMax > 0 ? Math.max(0, Math.min(1, 1 - battle.enemyWindupTimer / battle.enemyWindupMax)) : 0;
  const enemyAnim = computeGeneralAnimState(timeSec, 0.68, battle.finished, battle.enemyStunTimer > 0, enemyUltActive, battle.enemyGeneralHitTimer);
  if (enemyPct > 0 || battle.finished) {
    const useMod = Boolean(battle.isGreatEmpire && generalVisuals?.enemyFullBody && isDrawableImage(generalVisuals.enemyFullBody));
    const enemyName = battle.rival.enemyGeneralName ? t(battle.rival.enemyGeneralName, lang) : battle.enemyGeneralCard ? t(battle.enemyGeneralCard.name, lang) : '';
    units.push({
      y: genBaseY + 6,
      draw: () => drawAnimatedBattleGeneral(ctx, {
        sprite: useMod ? generalVisuals!.enemyFullBody! : bossSprite, isModularFull: useMod,
        x: Math.round(enemyGenBaseX - enemyAnim.lungeX), y: Math.round(genBaseY + enemyAnim.hopY), baseY: genBaseY,
        isAlly: false, isGreatEmpire: battle.isGreatEmpire, vfxType: battle.enemySkillVfxType, timeSec, phaseOffset: 0.68, anim: enemyAnim,
        windupFrac, stunned: battle.enemyStunTimer > 0, castingUlt: enemyUltActive, finished: battle.finished, nameLabel: enemyName, pixelSprites,
      }),
    });
  }
  units.sort((a, b) => a.y - b.y);
  for (const u of units) u.draw();

  // 4. Projectiles, Clash Sparks & Flashes
  if (!battle.finished) {
    const projCount = battle.formation === 'volley' || enemyForm === 'volley' ? 7 : 4;
    for (let i = 0; i < projCount; i++) {
      const tp = (timeSec * 1.55 + i / projCount) % 1, fromAlly = i % 2 === 0;
      const sx = fromAlly ? frontX - 122 : frontX + 122, ex = fromAlly ? frontX + 46 + (i % 3) * 16 : frontX - 46 - (i % 3) * 16;
      const px = Math.round((sx + (ex - sx) * tp) / 2) * 2, py = Math.round((136 + (i % 3) * 18 - Math.sin(tp * Math.PI) * 56) / 2) * 2;
      ctx.fillStyle = '#1c120a'; ctx.fillRect(px - (fromAlly ? 6 : 2), py - 2, 10, 4);
      ctx.fillStyle = fromAlly ? '#fef08a' : '#fca5a5'; ctx.fillRect(px - (fromAlly ? 5 : 1), py - 1, 8, 2);
      if (ageIndex >= 4) { ctx.fillStyle = '#f97316'; ctx.fillRect(px - 2, py - 2, 4, 4); }
    }
    for (let i = 0; i < 3; i++) {
      const cyc = (timeSec * 3.2 + i * 0.37) % 1;
      if (cyc < 0.42) {
        const sx = Math.round(frontX + (i - 1) * 14), sy = Math.round(138 + i * 24);
        if (!drawBlenderVfxStrip(ctx, pixelSprites, 'vfx_hit_clash', cyc / 0.42, sx, sy, 64, { flipX: i % 2 === 1, alpha: 0.94, additive: false })) {
          const r = Math.round(6 + cyc * 20); ctx.fillStyle = '#fef9c3'; ctx.fillRect(sx - r, sy - 1, r * 2, 2); ctx.fillRect(sx - 1, sy - r, 2, r * 2);
        }
      }
    }
  }
  if (battle.counterFlashTimer > 0) {
    const cf = Math.min(1, battle.counterFlashTimer), cProg = 1 - cf;
    ctx.fillStyle = `rgba(254,240,138,${(cf * 0.22).toFixed(2)})`; ctx.fillRect(0, 0, w, h);
    drawBlenderVfxStrip(ctx, pixelSprites, 'vfx_slash_arc', cProg, frontX + 38, 148, 176, { alpha: Math.min(1, cf * 1.15), additive: false });
    drawBlenderVfxStrip(ctx, pixelSprites, 'vfx_hit_clash', cProg, frontX + 50, 152, 132, { alpha: Math.min(1, cf * 1.05), additive: false });
  }
  if (battle.enemyStrikeFlashTimer > 0 && !enemyUltActive) {
    const ef = Math.min(1, battle.enemyStrikeFlashTimer / 0.55);
    ctx.fillStyle = `rgba(220,38,38,${(ef * 0.30).toFixed(2)})`; ctx.fillRect(0, 0, w, h);
    drawBlenderVfxStrip(ctx, pixelSprites, 'vfx_slash_arc', 1 - ef, frontX - 38, 150, 152, { flipX: true, alpha: ef, additive: false });
  }

  // 5. Signature Skill VFX
  if (enemyUltActive) {
    const prog = Math.max(0, Math.min(1, 1 - battle.enemyUltFxTimer / 1.6));
    renderSignatureSkillVfx(ctx, battle.enemySkillVfxType, prog, Math.max(0, 1 - Math.pow(prog, 2.3)), false, frontX, enemyGenBaseX - 24, genBaseY - 14, generalVisuals?.enemyFullBody ?? bossSprite, pixelSprites);
  }
  if (allyUltActive) {
    const prog = Math.max(0, Math.min(1, 1 - battle.skillCutinTimer / 1.85)), alpha = Math.max(0, 1 - Math.pow(prog, 2.3));
    if (battle.comboPartnerCard) drawBlenderVfxStrip(ctx, pixelSprites, 'vfx_golden_aura', prog, allyGenBaseX + 10, 146, 210, { alpha: Math.min(1, alpha * 1.08), additive: false });
    renderSignatureSkillVfx(ctx, battle.allySkillVfxType, prog, alpha, true, frontX, allyGenBaseX + 24, genBaseY - 14, generalVisuals?.allyFullBody ?? allySprite, pixelSprites);
  }

  // 6. Floating Damage Popups
  if (battle.popups?.length) {
    ctx.save(); ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    for (const pop of battle.popups) {
      const p = Math.min(1, pop.age / Math.max(0.01, pop.maxAge)), px = Math.round(pop.x), py = Math.round(pop.y - p * 34);
      ctx.globalAlpha = Math.max(0, 1 - Math.pow(p, 1.8));
      ctx.font = `900 ${Math.round(13 * pop.scale)}px Inter, -apple-system, sans-serif`;
      ctx.fillStyle = '#18100a'; ctx.fillText(pop.text, px + 2, py + 2); ctx.fillText(pop.text, px - 1, py);
      ctx.fillStyle = pop.color; ctx.fillText(pop.text, px, py);
    }
    ctx.restore();
  }

  // 7. HUD Pills, Tactical Banner & Cut-In Banners
  drawBattleHudPills(ctx, battle, lang);
  if (battle.bannerText && battle.bannerTimer > 0 && !allyUltActive && !enemyUltActive) drawTacticalAlertBanner(ctx, t(battle.bannerText, lang), battle.bannerTone, battle.bannerTimer);
  if (enemyUltActive && !allyUltActive) drawUltimateCutinBanner(ctx, battle, frontX, false, generalVisuals?.enemyPortrait ?? null, null, lang);
  if (allyUltActive) drawUltimateCutinBanner(ctx, battle, frontX, true, spiritPortraitImg, generalVisuals?.comboPartnerPortrait ?? null, lang);

  ctx.restore();
}

function drawPixelSoldier(ctx: CanvasRenderingContext2D, sprite: HTMLImageElement | HTMLCanvasElement, x: number, y: number, isAlly: boolean, isCommander: boolean, size: number, counterGlow: boolean): void {
  ctx.save(); ctx.imageSmoothingEnabled = false; ctx.translate(x, y);
  const sw = Math.round(size * 0.56);
  ctx.fillStyle = 'rgba(18,12,8,0.45)'; ctx.fillRect(-Math.round(sw * 0.5), 4, sw, 6);
  if (isCommander || counterGlow) { const aw = Math.round(size * 0.72); ctx.fillStyle = counterGlow ? '#fde047' : '#60a5fa'; ctx.fillRect(-Math.round(aw * 0.5), 7, aw, 2); }
  if (!isAlly) ctx.scale(-1, 1);
  ctx.drawImage(sprite, -Math.round(size * 0.5), -size + 10, size, size);
  ctx.restore();
}

function drawAnimatedBattleGeneral(ctx: CanvasRenderingContext2D, opts: {
  sprite: HTMLImageElement | HTMLCanvasElement; isModularFull: boolean; x: number; y: number; baseY: number;
  isAlly: boolean; isGreatEmpire: boolean; vfxType: SkillVfxType; timeSec: number; phaseOffset: number;
  anim: GeneralAnimState; windupFrac: number; stunned: boolean; castingUlt: boolean; finished: boolean;
  nameLabel: string; pixelSprites?: WarPixelSpriteMap;
}): void {
  const { sprite, isModularFull, x, y, baseY, isAlly, isGreatEmpire, vfxType, timeSec, phaseOffset, anim, windupFrac, stunned, castingUlt, finished, nameLabel, pixelSprites } = opts;
  const dir = isAlly ? 1 : -1, drawW = isModularFull ? 78 : isGreatEmpire ? 70 : 64, drawH = isModularFull ? 88 : isGreatEmpire ? 70 : 64;
  ctx.save(); ctx.imageSmoothingEnabled = false;

  const shW = Math.round(drawW * 0.62);
  ctx.fillStyle = 'rgba(14,9,6,0.55)'; ctx.fillRect(x - Math.round(shW * 0.5), baseY + 2, shW, 8);

  if (castingUlt) {
    drawRotatingPixelMagicCircle(ctx, x, baseY + 4, 46, timeSec * (isAlly ? 4.2 : -4.2), isAlly);
  } else {
    const pulse = 0.72 + Math.sin(timeSec * 6 + (isAlly ? 0 : 2)) * 0.28;
    const g = ctx.createRadialGradient(x, baseY + 3, 4, x, baseY + 3, 38);
    if (isAlly) { g.addColorStop(0, `rgba(254,240,138,${(0.58 * pulse).toFixed(2)})`); g.addColorStop(0.55, `rgba(245,158,11,${(0.28 * pulse).toFixed(2)})`); g.addColorStop(1, 'rgba(245,158,11,0)'); }
    else if (isGreatEmpire) { g.addColorStop(0, `rgba(239,68,68,${(0.56 * pulse).toFixed(2)})`); g.addColorStop(0.55, `rgba(245,158,11,${(0.26 * pulse).toFixed(2)})`); g.addColorStop(1, 'rgba(220,38,38,0)'); }
    else { g.addColorStop(0, `rgba(192,132,252,${(0.45 * pulse).toFixed(2)})`); g.addColorStop(1, 'rgba(147,51,234,0)'); }
    ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(x, baseY + 3, 38, 13, 0, 0, Math.PI * 2); ctx.fill();
  }

  if (!isAlly && windupFrac > 0) {
    const r = Math.round(48 - windupFrac * 18);
    ctx.fillStyle = `rgba(220,38,38,${(0.24 + windupFrac * 0.28).toFixed(2)})`;
    ctx.beginPath(); ctx.ellipse(x, baseY - 12, r, Math.round(r * 0.56), 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = windupFrac > 0.65 ? '#fef08a' : '#ef4444'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.ellipse(x, baseY - 12, r, Math.round(r * 0.56), 0, 0, Math.PI * 2); ctx.stroke();
    for (let k = 0; k < 6; k++) {
      const ang = timeSec * 8 + (k * Math.PI) / 3, rad = (1 - windupFrac) * 44 + 10;
      ctx.fillStyle = k % 2 === 0 ? '#fef08a' : '#ef4444';
      ctx.fillRect(Math.round(x + Math.cos(ang) * rad) - 2, Math.round(y - 30 + Math.sin(ang) * rad * 0.6) - 2, 4, 4);
    }
  }

  // Cape flutter & orbiting wisps
  for (let c = 0; c < 4; c++) {
    ctx.fillStyle = isAlly ? (c % 2 === 0 ? 'rgba(253,224,71,0.72)' : 'rgba(245,158,11,0.52)') : isGreatEmpire ? (c % 2 === 0 ? 'rgba(220,38,38,0.78)' : 'rgba(251,191,36,0.55)') : 'rgba(168,85,247,0.62)';
    ctx.fillRect(Math.round(x - dir * (14 + c * 6)) - 3, Math.round(y - drawH * 0.52 + c * 5 + Math.sin(timeSec * 12 - c * 0.9) * (3 + c)), 8 - c, 6);
  }
  for (let wIdx = 0; wIdx < 3; wIdx++) {
    const a = timeSec * 4.5 + (wIdx * Math.PI * 2) / 3, wx = Math.round(x + Math.cos(a) * 26), wy = Math.round(y - 32 + Math.sin(a * 1.4) * 16);
    ctx.fillStyle = isAlly ? '#fef9c3' : isGreatEmpire ? '#fca5a5' : '#e9d5ff'; ctx.fillRect(wx - 2, wy - 2, 4, 4);
    ctx.fillStyle = isAlly ? '#f59e0b' : isGreatEmpire ? '#ef4444' : '#a855f7'; ctx.fillRect(wx - 1, wy - 4, 2, 2);
  }

  const rigAtlas = (pixelSprites?.pixel_hero_rig_parts && isDrawableImage(pixelSprites.pixel_hero_rig_parts)) ? (pixelSprites.pixel_hero_rig_parts as HTMLImageElement) : null;
  const bossAnimStrip = !isModularFull && !isAlly ? resolveUnitAnimStrip('boss', false, pixelSprites) : null;
  if (castingUlt) drawBlenderVfxStrip(ctx, pixelSprites, 'vfx_golden_aura', (timeSec * 1.4) % 1, x, baseY - 26, 136, { alpha: 0.9, additive: true });

  if (isModularFull) {
    drawArticulatedHeroPuppet(ctx, { fullBodySprite: sprite, rigAtlas, x, y, drawW, drawH, dir, isAlly, isGreatEmpire, vfxType, timeSec, phaseOffset, lungeX: anim.lungeX, leanRad: anim.leanRad, scaleX: anim.scaleX, scaleY: anim.scaleY, attackSwingProg: anim.attackSwingProg, castingUlt, stunned, hitFlash: anim.hitFlash, finished });
  } else if (bossAnimStrip) {
    drawAnimatedSquadUnit(ctx, { kind: 'boss', strip: bossAnimStrip, x, y: y - 4, isAlly: false, isCommander: true, size: Math.round(drawW * 1.25), counterGlow: false, timeSec, phaseOffset, finished, stunned });
  } else {
    if (anim.hitFlash) {
      if (!generalFlashCanvas) generalFlashCanvas = create2DCanvas(160, 160);
      const fctx = get2DContext(generalFlashCanvas);
      fctx.clearRect(0, 0, 160, 160);
      fctx.save(); fctx.translate(80, 136); fctx.rotate(dir * anim.leanRad); fctx.scale(dir * anim.scaleX, anim.scaleY);
      if (stunned) fctx.globalAlpha = 0.78;
      fctx.drawImage(sprite, -Math.round(drawW * 0.5), -drawH, drawW, drawH);
      fctx.globalCompositeOperation = 'source-atop'; fctx.fillStyle = 'rgba(255,255,255,0.72)'; fctx.fillRect(-Math.round(drawW * 0.5), -drawH, drawW, drawH);
      fctx.restore();
      ctx.drawImage(generalFlashCanvas, Math.round(x - 80), Math.round(y + 6 - 136));
    } else {
      ctx.save(); ctx.translate(x, y + 6); ctx.rotate(dir * anim.leanRad); ctx.scale(dir * anim.scaleX, anim.scaleY);
      if (stunned) ctx.globalAlpha = 0.78;
      ctx.drawImage(sprite, -Math.round(drawW * 0.5), -drawH, drawW, drawH);
      ctx.restore();
    }
  }

  if (anim.attackSwingProg > 0) {
    const sp = anim.attackSwingProg, scx = x + dir * Math.round(28 + sp * 24), scy = y - 34;
    if (!drawBlenderVfxStrip(ctx, pixelSprites, 'vfx_slash_arc', sp, scx, scy, 118, { flipX: !isAlly, alpha: 0.96, additive: false })) {
      ctx.fillStyle = isAlly ? '#fef9c3' : '#fecaca';
      for (let step = -4; step <= 4; step++) {
        const ang = (step / 4) * 1.15 - (1 - sp) * 0.5, th = 6 - Math.abs(step);
        ctx.fillRect(Math.round(scx + dir * Math.cos(ang) * 26) - 2, Math.round(scy + Math.sin(ang) * 30) - 2, th + 2, th + 2);
      }
    }
  }
  if (anim.impactSparkProg > 0) {
    const ip = anim.impactSparkProg, ix = x + dir * 56, iy = y - 30;
    if (!drawBlenderVfxStrip(ctx, pixelSprites, 'vfx_hit_clash', ip, ix, iy, 82, { flipX: !isAlly, alpha: 0.95, additive: false })) {
      const r = Math.round(6 + ip * 18); ctx.fillStyle = isAlly ? '#fef08a' : '#fca5a5'; ctx.fillRect(ix - r, iy - 1, r * 2, 2); ctx.fillRect(ix - 1, iy - r, 2, r * 2);
    }
  }

  // Overhead status / crown / ground nameplate
  const topY = y - drawH + 4;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  if (!isAlly && stunned) {
    for (let s = 0; s < 3; s++) {
      const a = timeSec * 7 + (s * Math.PI * 2) / 3, sx = Math.round(x + Math.cos(a) * 18), sy = Math.round(topY - 4 + Math.sin(a) * 5);
      ctx.fillStyle = '#1c120a'; ctx.fillRect(sx - 3, sy - 3, 6, 6); ctx.fillStyle = '#fde047'; ctx.fillRect(sx - 2, sy - 2, 4, 4);
    }
    ctx.fillStyle = '#1c120a'; ctx.fillRect(x - 19, topY - 19, 38, 12);
    ctx.fillStyle = '#fde047'; ctx.font = '900 8px Inter, -apple-system, sans-serif'; ctx.fillText('STUN!', x, topY - 13);
  } else if (!isAlly && windupFrac > 0) {
    ctx.fillStyle = '#1c0a0a'; ctx.fillRect(x - 24, topY - 17, 48, 12);
    ctx.fillStyle = Math.floor(timeSec * 12) % 2 === 0 ? '#ef4444' : '#fde047'; ctx.fillRect(x - 23, topY - 16, 46, 10);
    ctx.fillStyle = '#1c0a0a'; ctx.font = '900 8.5px Inter, -apple-system, sans-serif'; ctx.fillText('⚠ ULT!', x, topY - 11);
    ctx.fillStyle = '#1c0a0a'; ctx.fillRect(x - 24, topY - 3, 48, 5);
    ctx.fillStyle = '#ef4444'; ctx.fillRect(x - 23, topY - 2, Math.round(46 * windupFrac), 3);
  } else if (isAlly || isGreatEmpire) {
    ctx.fillStyle = '#1c1008'; ctx.fillRect(x - 6, topY - 12, 12, 6);
    ctx.fillStyle = isAlly ? '#fde047' : '#f59e0b';
    ctx.fillRect(x - 5, topY - 9, 10, 2); ctx.fillRect(x - 5, topY - 11, 2, 2); ctx.fillRect(x - 1, topY - 12, 2, 3); ctx.fillRect(x + 3, topY - 11, 2, 2);
  }
  if (nameLabel) {
    ctx.font = '900 8.5px Inter, -apple-system, sans-serif';
    const str = nameLabel.length > 10 ? `${nameLabel.slice(0, 9)}…` : nameLabel, nw = Math.round(ctx.measureText(str).width + 10), ny = baseY + 12;
    ctx.fillStyle = '#140c06'; ctx.fillRect(x - Math.round(nw * 0.5) - 1, ny - 1, nw + 2, 13);
    ctx.fillStyle = isAlly ? '#78350f' : isGreatEmpire ? '#7f1d1d' : '#3b0764'; ctx.fillRect(x - Math.round(nw * 0.5), ny, nw, 11);
    ctx.fillStyle = isAlly ? '#fef08a' : '#fecaca'; ctx.fillText(str, x, ny + 5.8);
  }
  ctx.restore();
}

function drawRotatingPixelMagicCircle(ctx: CanvasRenderingContext2D, cx: number, cy: number, radius: number, angle: number, isAlly: boolean): void {
  ctx.save();
  const mainCol = isAlly ? '#fde047' : '#ef4444', hiCol = isAlly ? '#ffffff' : '#fde047';
  ctx.fillStyle = isAlly ? 'rgba(251,191,36,0.24)' : 'rgba(220,38,38,0.28)';
  ctx.beginPath(); ctx.ellipse(cx, cy, radius, radius * 0.34, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = mainCol; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.ellipse(cx, cy, radius, radius * 0.34, 0, 0, Math.PI * 2); ctx.stroke();
  ctx.strokeStyle = hiCol; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.ellipse(cx, cy, radius * 0.7, radius * 0.23, 0, 0, Math.PI * 2); ctx.stroke();
  for (let i = 0; i < 8; i++) {
    const a = angle + (i * Math.PI) / 4;
    ctx.fillStyle = i % 2 === 0 ? hiCol : mainCol; ctx.fillRect(Math.round(cx + Math.cos(a) * radius * 0.86) - 2, Math.round(cy + Math.sin(a) * radius * 0.29) - 2, 4, 4);
  }
  ctx.fillStyle = isAlly ? 'rgba(254,240,138,0.48)' : 'rgba(252,165,165,0.48)';
  for (let i = 0; i < 4; i++) ctx.fillRect(Math.round(cx + Math.cos(angle * 1.3 + (i * Math.PI) / 2) * radius * 0.65) - 1, cy - 58, 2, 58);
  ctx.restore();
}

function renderSignatureSkillVfx(
  ctx: CanvasRenderingContext2D, vfxType: SkillVfxType, prog: number, alpha: number, isAlly: boolean,
  frontX: number, casterX: number, casterY: number, casterSprite: HTMLImageElement | HTMLCanvasElement | null, pixelSprites?: WarPixelSpriteMap
): void {
  const w = DIORAMA_BATTLE_W, h = DIORAMA_BATTLE_H, dir = isAlly ? 1 : -1;
  const targetX = isAlly ? Math.min(w - 90, frontX + 86) : Math.max(90, frontX - 86);
  const allyX = isAlly ? Math.max(90, frontX - 74) : Math.min(w - 90, frontX + 74);

  if (vfxType === 'aegis_sanctuary') {
    drawBlenderVfxStrip(ctx, pixelSprites, 'vfx_aegis_shield', prog, allyX, 152, 210, { alpha: Math.min(1, alpha * 1.05), additive: false });
    drawBlenderVfxStrip(ctx, pixelSprites, 'vfx_hit_clash', Math.min(0.99, prog * 1.25), targetX, 152, 180, { flipX: !isAlly, alpha: Math.min(1, alpha * 0.96), additive: false });
  } else if (vfxType === 'meteor_barrage') {
    drawBlenderVfxStrip(ctx, pixelSprites, 'vfx_meteor_impact', prog, targetX - 38, 142, 185, { flipX: !isAlly, alpha: Math.min(1, alpha * 1.05), additive: false });
    drawBlenderVfxStrip(ctx, pixelSprites, 'vfx_meteor_impact', Math.max(0, prog - 0.16), targetX + 32, 166, 175, { flipX: !isAlly, alpha: Math.min(1, alpha), additive: false });
  } else {
    drawBlenderVfxStrip(ctx, pixelSprites, mapSkillVfxToBlenderKey(vfxType), prog, targetX, 148, 224, { flipX: !isAlly, alpha: Math.min(1, alpha * 1.08), additive: false });
    drawBlenderVfxStrip(ctx, pixelSprites, 'vfx_hit_clash', Math.min(0.99, prog * 1.35), targetX, 156, 148, { flipX: !isAlly, alpha: alpha * 0.9, additive: false });
  }

  const pal = isAlly
    ? { core: '#ffffff', bright: '#fef08a', main: '#f59e0b', deep: '#ea580c', flash: 'rgba(255,251,214,' }
    : { core: '#ffffff', bright: '#fde047', main: '#ef4444', deep: '#991b1b', flash: 'rgba(254,202,202,' };

  ctx.save(); ctx.imageSmoothingEnabled = false;
  if (prog < 0.14) { ctx.fillStyle = `${pal.flash}${((1 - prog / 0.14) * 0.62).toFixed(2)})`; ctx.fillRect(0, 0, w, h); }

  if (vfxType === 'meteor_barrage') {
    const meteors = [[-56, 158, 0], [-18, 184, 0.08], [26, 150, 0.14], [60, 178, 0.2], [-34, 204, 0.26], [12, 196, 0.32]];
    for (let i = 0; i < meteors.length; i++) {
      const tx = targetX + meteors[i][0], ty = meteors[i][1], mp = (prog - meteors[i][2]) / 0.56;
      if (mp < 0) continue;
      if (mp < 0.52) {
        const fp = mp / 0.52, mx = Math.round(tx - dir * 135 * (1 - fp)), my = Math.round(ty - 175 * (1 - fp));
        for (let tStep = 1; tStep <= 9; tStep++) {
          const sz = Math.max(4, 16 - tStep);
          ctx.fillStyle = tStep < 3 ? pal.bright : tStep < 6 ? pal.main : pal.deep;
          ctx.globalAlpha = Math.max(0.15, alpha * (1 - tStep * 0.09));
          ctx.fillRect(Math.round(mx - dir * tStep * 7 - sz / 2), Math.round(my - tStep * 9 - sz / 2), sz, sz);
        }
        ctx.globalAlpha = alpha;
        ctx.fillStyle = '#1c0e08'; ctx.fillRect(mx - 10, my - 10, 20, 20);
        ctx.fillStyle = pal.main; ctx.fillRect(mx - 8, my - 8, 16, 16);
        ctx.fillStyle = pal.bright; ctx.fillRect(mx - 5, my - 5, 10, 10);
        ctx.fillStyle = pal.core; ctx.fillRect(mx - 2, my - 2, 5, 5);
      } else {
        const ep = Math.min(1, (mp - 0.52) / 0.48), eA = Math.max(0, (1 - ep) * alpha), ringR = Math.round(14 + ep * 48), colH = Math.round((1 - ep * 0.5) * 44);
        ctx.globalAlpha = eA * 0.7; ctx.fillStyle = '#1c0c08'; ctx.fillRect(tx - 18, ty - 4, 36, 10);
        ctx.globalAlpha = eA; ctx.strokeStyle = ep < 0.35 ? pal.core : pal.bright; ctx.lineWidth = Math.max(2, 6 * (1 - ep));
        ctx.beginPath(); ctx.ellipse(tx, ty, ringR, Math.round(ringR * 0.42), 0, 0, Math.PI * 2); ctx.stroke();
        ctx.fillStyle = pal.deep; ctx.fillRect(tx - 12, ty - colH, 24, colH);
        ctx.fillStyle = pal.main; ctx.fillRect(tx - 8, ty - Math.round(colH * 0.8), 16, Math.round(colH * 0.8));
        ctx.fillStyle = pal.core; ctx.fillRect(tx - 4, ty - Math.round(colH * 0.5), 8, Math.round(colH * 0.5));
        for (let k = 0; k < 5; k++) { ctx.fillStyle = k % 2 === 0 ? pal.bright : '#57534e'; ctx.fillRect(Math.round(tx + Math.sin(k * 2.1 + i) * (12 + ep * 32)) - 3, Math.round(ty - 8 - ep * (34 + k * 8)) - 3, 6, 6); }
      }
    }
  } else if (vfxType === 'arrow_tempest') {
    for (let i = 0; i < 24; i++) {
      const ap = (prog - (i % 8) * 0.045) / 0.65;
      if (ap < 0 || ap > 1.15) continue;
      const laneX = targetX - 78 + (i % 8) * 22 + Math.floor(i / 8) * 5, laneY = 140 + Math.floor(i / 8) * 26;
      if (ap < 0.34) {
        const lp = ap / 0.34, lx = Math.round(casterX + dir * (16 + lp * 70) + ((i % 8) - 3.5) * 9 * lp), ly = Math.round(casterY - 12 - lp * 135);
        ctx.globalAlpha = alpha; ctx.fillStyle = pal.main; ctx.fillRect(lx - 2, ly - 10, 4, 22); ctx.fillStyle = pal.core; ctx.fillRect(lx - 1, ly - 12, 2, 16);
      } else if (ap < 0.72) {
        const rp = (ap - 0.34) / 0.38, ax = Math.round(laneX - dir * 75 * (1 - rp)), ay = Math.round(laneY - 140 * (1 - rp));
        ctx.globalAlpha = alpha;
        for (let seg = 0; seg < 6; seg++) { ctx.fillStyle = seg === 0 ? pal.core : seg < 3 ? pal.bright : pal.main; ctx.fillRect(Math.round(ax - dir * seg * 4) - 2, Math.round(ay - seg * 7) - 2, 4, 5); }
        ctx.fillStyle = pal.core; ctx.fillRect(ax - 3, ay - 3, 6, 6);
      } else {
        const ip = Math.min(1, (ap - 0.72) / 0.35), spikeH = Math.round((1 - ip * 0.45) * 52), rw = Math.round(10 + ip * 22);
        ctx.globalAlpha = Math.max(0, (1 - ip) * alpha);
        ctx.fillStyle = pal.main; ctx.fillRect(laneX - 4, laneY - spikeH, 8, spikeH);
        ctx.fillStyle = pal.core; ctx.fillRect(laneX - 2, laneY - Math.round(spikeH * 0.85), 4, Math.round(spikeH * 0.85));
        ctx.fillStyle = pal.bright; ctx.fillRect(laneX - Math.round(rw / 2), laneY - 2, rw, 4);
      }
    }
  } else if (vfxType === 'dragon_slash') {
    if (prog < 0.65 && casterSprite && isDrawableImage(casterSprite)) {
      const dp = Math.min(1, prog / 0.42);
      for (let g = 0; g < 3; g++) {
        const gp = Math.max(0, dp - g * 0.16), gx = Math.round(casterX + (targetX - casterX) * gp), gy = Math.round(casterY - Math.sin(gp * Math.PI) * 18);
        ctx.save(); ctx.globalAlpha = Math.max(0, (0.52 - g * 0.14) * alpha); ctx.translate(gx, gy + 16); ctx.scale(dir, 1); ctx.drawImage(casterSprite, -34, -78, 68, 78); ctx.restore();
        ctx.globalAlpha = alpha * 0.75; ctx.fillStyle = g === 0 ? pal.core : pal.bright; ctx.fillRect(Math.min(casterX, gx), gy - 20 + g * 10, Math.abs(gx - casterX), 3);
      }
    }
    for (const [ox, cy, ang, del] of [[-18, 146, -0.45, 0.12], [16, 162, 0.48, 0.24], [0, 152, -0.12, 0.36]]) {
      const sp = Math.max(0, Math.min(1, (prog - del) / 0.48)); if (sp <= 0) continue;
      const hs = Math.round(45 + sp * 78);
      ctx.save(); ctx.globalAlpha = Math.max(0, (1 - sp * sp) * alpha); ctx.translate(targetX + ox, cy); ctx.rotate(ang * dir);
      ctx.fillStyle = pal.deep; ctx.fillRect(-hs, -9, hs * 2, 18); ctx.fillStyle = pal.main; ctx.fillRect(-hs + 6, -6, (hs - 6) * 2, 12);
      ctx.fillStyle = pal.bright; ctx.fillRect(-hs + 12, -3, (hs - 12) * 2, 6); ctx.fillStyle = pal.core; ctx.fillRect(-hs + 16, -1, (hs - 16) * 2, 3);
      ctx.restore();
    }
    if (prog > 0.22) {
      const lp = Math.min(1, (prog - 0.22) / 0.65), lA = Math.max(0, (1 - lp * 0.85) * alpha), sr = Math.round(20 + lp * 78);
      ctx.globalAlpha = lA * 0.9; ctx.strokeStyle = pal.bright; ctx.lineWidth = Math.max(2, 4 * (1 - lp * 0.5));
      ctx.beginPath(); ctx.ellipse(targetX, 182, sr, Math.round(sr * 0.34), 0, 0, Math.PI * 2); ctx.stroke();
      ctx.strokeStyle = pal.core; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.ellipse(targetX, 182, Math.round(sr * 0.68), Math.round(sr * 0.22), 0, 0, Math.PI * 2); ctx.stroke();
      ctx.globalAlpha = lA;
      for (let ly = 36; ly < 192; ly += 14) { const zig = ((Math.floor(ly / 14 + prog * 18) % 3) - 1) * 14; ctx.fillStyle = pal.main; ctx.fillRect(targetX + zig - 3, ly, 6, 12); ctx.fillStyle = pal.core; ctx.fillRect(targetX + zig - 1, ly + 1, 2, 10); }
      for (let d = 0; d < 16; d++) { const ang = (d / 16) * Math.PI * 2, dist = 16 + lp * 96; ctx.fillStyle = d % 3 === 0 ? pal.core : d % 2 === 0 ? pal.bright : pal.main; ctx.fillRect(Math.round(targetX + Math.cos(ang) * dist) - 3, Math.round(176 + Math.sin(ang) * dist * 0.6 - lp * 28) - 3, 6, 6); }
    }
  } else if (vfxType === 'aegis_sanctuary') {
    const domeR = Math.round(42 + Math.min(1, prog * 1.6) * 76), domeCy = 166;
    ctx.globalAlpha = alpha * 0.42;
    const g = ctx.createRadialGradient(allyX, domeCy, 8, allyX, domeCy, domeR);
    g.addColorStop(0, pal.bright); g.addColorStop(0.55, isAlly ? '#3b82f6' : '#dc2626'); g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(allyX, domeCy, domeR, 0, Math.PI * 2); ctx.fill();
    for (const [sides, rMul, ryMul, rot, col, lw] of [[8, 1, 0.72, prog * 0.6, pal.bright, 3.5], [6, 0.66, 0.48, -prog * 0.9, pal.core, 1.5]] as const) {
      ctx.globalAlpha = alpha * 0.92; ctx.strokeStyle = col; ctx.lineWidth = lw; ctx.beginPath();
      for (let v = 0; v <= sides; v++) { const a = (v / sides) * Math.PI * 2 + rot, vx = Math.round(allyX + Math.cos(a) * domeR * rMul), vy = Math.round(domeCy + Math.sin(a) * domeR * ryMul); if (v === 0) ctx.moveTo(vx, vy); else ctx.lineTo(vx, vy); }
      ctx.stroke();
    }
    for (let i = 0; i < 8; i++) {
      const hx = Math.round(allyX - 64 + i * 18), hy = Math.round(186 - prog * 68 - (i % 3) * 16);
      ctx.fillStyle = isAlly ? '#4ade80' : '#fde047'; ctx.fillRect(hx - 2, hy - 6, 4, 12); ctx.fillRect(hx - 6, hy - 2, 12, 4);
      ctx.fillStyle = '#ffffff'; ctx.fillRect(hx - 1, hy - 1, 2, 2);
    }
    for (const [li, off] of [[-42, 0], [0, 1], [42, 2]].map((x, idx) => [idx, x[0]] as const)) {
      const bx = targetX + off, lp = Math.max(0, Math.min(1, (prog - li * 0.06) / 0.78)); if (lp <= 0) continue;
      const tipY = Math.round(48 + Math.min(1, lp * 2.2) * 142), sH = Math.round(44 * (1 - lp * 0.45));
      ctx.globalAlpha = alpha * (1 - lp * 0.45);
      ctx.fillStyle = pal.main; ctx.fillRect(bx - 3, Math.max(24, tipY - sH), 6, sH);
      ctx.fillStyle = pal.bright; ctx.fillRect(bx - 2, Math.max(24, tipY - sH + 4), 4, Math.max(8, sH - 4));
      ctx.fillStyle = pal.core; ctx.fillRect(bx - 1, Math.max(24, tipY - sH + 8), 2, Math.max(6, sH - 8));
      if (lp > 0.35) {
        const ip = (lp - 0.35) / 0.65, rr = Math.round(14 + ip * 44);
        ctx.globalAlpha = alpha * (1 - ip * 0.85); ctx.strokeStyle = ip < 0.35 ? pal.core : pal.bright; ctx.lineWidth = Math.max(1.5, 3.2 * (1 - ip));
        ctx.beginPath(); ctx.ellipse(bx, 186, rr, Math.round(rr * 0.34), 0, 0, Math.PI * 2); ctx.stroke();
        for (let k = 0; k < 4; k++) { const a = k * Math.PI * 0.5 + ip * 1.4; ctx.fillStyle = k % 2 === 0 ? pal.core : pal.bright; ctx.fillRect(Math.round(bx + Math.cos(a) * (10 + ip * 28)) - 2, Math.round(182 - ip * 32 + Math.sin(a) * 10) - 2, 4, 4); }
      }
    }
  } else {
    const runeCol = isAlly ? '#22d3ee' : '#f97316', runeCore = isAlly ? '#e0f2fe' : '#fef08a', runeDeep = isAlly ? '#1d4ed8' : '#b91c1c';
    ctx.globalAlpha = alpha;
    const mainR = Math.round(48 + Math.min(1, prog * 1.8) * 58);
    ctx.fillStyle = isAlly ? 'rgba(34,211,238,0.22)' : 'rgba(239,68,68,0.26)';
    ctx.beginPath(); ctx.ellipse(targetX, 182, mainR, Math.round(mainR * 0.34), 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = runeCol; ctx.lineWidth = 3; ctx.beginPath(); ctx.ellipse(targetX, 182, mainR, Math.round(mainR * 0.34), 0, 0, Math.PI * 2); ctx.stroke();
    [-64, -32, 0, 32, 64].forEach((off, i) => {
      const px = targetX + off, py = 186 - Math.abs(off) * 0.16, pp = Math.max(0, Math.min(1, (prog - Math.abs(i - 2) * 0.06) / 0.72));
      if (pp <= 0) return;
      const pH = Math.round(Math.sin(Math.min(1, pp * 1.4) * Math.PI * 0.5) * 112);
      ctx.globalAlpha = alpha * (1 - pp * 0.5) * 0.75;
      ctx.fillStyle = runeDeep; ctx.fillRect(px - 3, py - pH, 6, pH); ctx.fillStyle = runeCol; ctx.fillRect(px - 2, py - pH, 4, pH); ctx.fillStyle = runeCore; ctx.fillRect(px - 1, py - pH, 2, pH);
      ctx.globalAlpha = alpha * (1 - pp * 0.35); ctx.fillRect(px - 6, py - 2, 12, 4); ctx.fillRect(px - 2, py - 6, 4, 12);
    });
    ctx.globalAlpha = alpha;
    for (let s = 0; s < 18; s++) {
      const ang = prog * 11 + (s * Math.PI * 2) / 18, r = 18 + (s % 5) * 18;
      ctx.fillStyle = s % 2 === 0 ? runeCore : runeCol;
      ctx.fillRect(Math.round(targetX + Math.cos(ang) * r) - 2, Math.round(190 - ((prog * 1.5 + s * 0.08) % 1) * 170) - 2, 4, 4);
    }
  }
  ctx.restore();
}

function drawHudPill(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, rim: string, fill: string, textCol: string, text: string, align: 'left' | 'center'): void {
  ctx.fillStyle = '#1a120a'; ctx.fillRect(x, y, w, 18);
  ctx.fillStyle = rim; ctx.fillRect(x + 1, y + 1, w - 2, 1); ctx.fillRect(x + 1, y + 16, w - 2, 1);
  ctx.fillStyle = fill; ctx.fillRect(x + 1, y + 2, w - 2, 14);
  ctx.fillStyle = textCol; ctx.textAlign = align; ctx.textBaseline = 'middle';
  ctx.fillText(text, align === 'left' ? x + 8 : x + w * 0.5, y + 9.5);
}

function drawBattleHudPills(ctx: CanvasRenderingContext2D, battle: LiveBattleState, lang: Lang): void {
  ctx.save(); ctx.imageSmoothingEnabled = false; ctx.font = '900 9.5px Inter, -apple-system, sans-serif';
  const waveTxt = battle.isGreatEmpire ? `★ ${tr('war.great_empire_tag', undefined, lang)} · ${battle.wave === 2 ? 'II' : 'I'}` : battle.wave === 2 ? tr('war.wave_2', undefined, lang) : tr('war.wave_1', undefined, lang);
  drawHudPill(ctx, 10, 8, Math.round(ctx.measureText(waveTxt).width + 16), battle.isGreatEmpire ? '#fde047' : battle.wave === 2 ? '#ef4444' : '#d97706', battle.isGreatEmpire ? '#5c1116' : battle.wave === 2 ? '#450a0a' : '#1e1b2e', battle.wave === 2 && !battle.isGreatEmpire ? '#fecaca' : '#fef08a', waveTxt, 'left');
  const cTxt = battle.counterState === 'advantage' ? tr('war.counter_win', { pct: battle.counterPct ?? 35 }, lang) : battle.counterState === 'disadvantage' ? tr('war.counter_lose', undefined, lang) : tr('war.counter_even', undefined, lang);
  const cw = Math.round(ctx.measureText(cTxt).width + 16);
  drawHudPill(ctx, DIORAMA_BATTLE_W - 10 - cw, 8, cw, battle.counterState === 'advantage' ? '#eab308' : battle.counterState === 'disadvantage' ? '#ef4444' : '#64748b', battle.counterState === 'advantage' ? '#14532d' : battle.counterState === 'disadvantage' ? '#450a0a' : '#1e293b', battle.counterState === 'advantage' ? '#fef08a' : battle.counterState === 'disadvantage' ? '#fecaca' : '#e2e8f0', cTxt, 'center');
  ctx.restore();
}

function drawTacticalAlertBanner(ctx: CanvasRenderingContext2D, text: string, tone: 'gold' | 'crimson' | 'cyan', timer: number): void {
  ctx.save(); ctx.imageSmoothingEnabled = false; ctx.globalAlpha = Math.min(1, timer * 3);
  ctx.font = '900 11.5px Inter, -apple-system, sans-serif';
  const tw = Math.min(DIORAMA_BATTLE_W - 32, Math.round(ctx.measureText(text).width + 28)), bx = Math.round((DIORAMA_BATTLE_W - tw) * 0.5);
  ctx.fillStyle = '#120a06'; ctx.fillRect(bx - 2, 32, tw + 4, 30);
  ctx.fillStyle = tone === 'gold' ? '#fde047' : tone === 'crimson' ? '#f87171' : '#38bdf8'; ctx.fillRect(bx, 34, tw, 26);
  ctx.fillStyle = tone === 'gold' ? '#422006' : tone === 'crimson' ? '#450a0a' : '#0c2340'; ctx.fillRect(bx + 2, 36, tw - 4, 22);
  ctx.fillStyle = '#fffbeb'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(text, DIORAMA_BATTLE_W * 0.5, 47.5);
  ctx.restore();
}

function drawUltimateCutinBanner(
  ctx: CanvasRenderingContext2D, battle: LiveBattleState, frontX: number, isAlly: boolean,
  portraitImg: HTMLImageElement | HTMLCanvasElement | null, comboPortraitImg: HTMLImageElement | HTMLCanvasElement | null, lang: Lang
): void {
  if (isAlly && !battle.activeSpiritCard) return;
  const w = DIORAMA_BATTLE_W, cutY = 30;
  const prog = Math.max(0, Math.min(1, 1 - (isAlly ? battle.skillCutinTimer / 1.85 : battle.enemyUltFxTimer / 1.6)));
  const alpha = Math.max(0, 1 - Math.pow(prog, 2.3)), slideIn = Math.min(1, prog / 0.14), barW = Math.round(w * slideIn);
  const hasCombo = isAlly && Boolean(battle.comboPartnerCard && battle.comboBondName);

  ctx.save(); ctx.imageSmoothingEnabled = false; ctx.globalAlpha = Math.min(1, alpha * 1.45);
  const barG = ctx.createLinearGradient(isAlly ? 0 : w, cutY, isAlly ? w : 0, cutY);
  if (isAlly) {
    barG.addColorStop(0, battle.lastSkillWasPerfect ? 'rgba(202,138,4,0.97)' : hasCombo ? 'rgba(180,83,9,0.97)' : 'rgba(146,64,14,0.96)');
    barG.addColorStop(0.62, 'rgba(24,18,12,0.94)'); barG.addColorStop(1, 'rgba(24,18,12,0)');
  } else {
    barG.addColorStop(0, 'rgba(153,27,27,0.97)'); barG.addColorStop(0.62, 'rgba(28,10,14,0.94)'); barG.addColorStop(1, 'rgba(28,10,14,0)');
  }
  ctx.fillStyle = barG; ctx.beginPath();
  if (isAlly) { ctx.moveTo(0, cutY); ctx.lineTo(barW, cutY); ctx.lineTo(Math.max(0, barW - 24), cutY + 58); ctx.lineTo(0, cutY + 58); }
  else { const sx = w - barW; ctx.moveTo(w, cutY); ctx.lineTo(sx, cutY); ctx.lineTo(Math.min(w, sx + 24), cutY + 58); ctx.lineTo(w, cutY + 58); }
  ctx.closePath(); ctx.fill();

  for (let i = 0; i < 6; i++) {
    const off = Math.round((prog * 420 + i * 87) % Math.max(40, barW - 20));
    ctx.fillStyle = isAlly ? 'rgba(254,240,138,0.35)' : 'rgba(252,165,165,0.35)';
    ctx.fillRect(isAlly ? off : w - off - 46, cutY + 8 + i * 8, 46, 2);
  }
  const rx = isAlly ? 0 : w - barW, bx = isAlly ? 0 : Math.min(w, rx + 22), bw2 = Math.max(0, barW - 22);
  ctx.fillStyle = isAlly ? '#1c1208' : '#1c070a'; ctx.fillRect(rx, cutY - 2, barW, 2); ctx.fillRect(bx, cutY + 58, bw2, 2);
  ctx.fillStyle = isAlly ? '#fde047' : '#f87171'; ctx.fillRect(rx, cutY, barW, 2); ctx.fillRect(bx, cutY + 56, bw2, 2);

  let textStartX = 72;
  if (isDrawableImage(portraitImg)) {
    const px = isAlly ? Math.round(-46 + slideIn * 58) : Math.round(w - slideIn * 58);
    ctx.fillStyle = isAlly ? '#1c1208' : '#1c070a'; ctx.fillRect(px - 2, cutY + 2, 52, 54);
    ctx.fillStyle = isAlly ? '#fde047' : '#f59e0b'; ctx.fillRect(px - 1, cutY + 3, 50, 52);
    ctx.drawImage(portraitImg, px + 1, cutY + 5, 46, 48);
  }
  if (hasCombo && isDrawableImage(comboPortraitImg)) {
    const px2 = Math.round(-46 + slideIn * 114);
    ctx.fillStyle = '#1c1208'; ctx.fillRect(px2 - 2, cutY + 6, 44, 46);
    ctx.fillStyle = '#38bdf8'; ctx.fillRect(px2 - 1, cutY + 7, 42, 44);
    ctx.drawImage(comboPortraitImg, px2 + 1, cutY + 9, 38, 40);
    textStartX = 122;
  }

  ctx.textAlign = isAlly ? 'left' : 'right'; ctx.textBaseline = 'middle';
  if (isAlly) {
    const heroName = t(battle.activeSpiritCard!.name, lang);
    const skillName = battle.allyDoctrine
      ? t(SPIRIT_DOCTRINES[battle.allyDoctrine].skillName, lang)
      : battle.activeSpiritCard!.activeSkill
        ? t(battle.activeSpiritCard!.activeSkill.name, lang)
        : tr('war.ult_fired', undefined, lang);
    const badge = battle.lastSkillWasPerfect ? tr('war.perfect_counter_tag', undefined, lang) : (hasCombo && battle.comboBondName) ? `✦ ${t(battle.comboBondName, lang)} (+${Math.round((battle.comboBonusPct ?? 0.3) * 100)}%)` : tr('war.ult_fired', undefined, lang);
    ctx.fillStyle = '#fef08a'; ctx.font = '900 13.5px Inter, -apple-system, sans-serif'; ctx.fillText(`✦ ${heroName} · ${badge}`, textStartX, cutY + 21);
    ctx.fillStyle = '#ffffff'; ctx.font = '800 12px Inter, -apple-system, sans-serif';
    ctx.fillText(hasCombo && battle.comboPartnerCard ? `${skillName}  ×  ${t(battle.comboPartnerCard.name, lang)}` : skillName, textStartX, cutY + 42);
  } else {
    const genName = battle.rival.enemyGeneralName ? t(battle.rival.enemyGeneralName, lang) : t(battle.rival.name, lang);
    const skillName = battle.rival.enemySkillName ? t(battle.rival.enemySkillName, lang) : tr('war.enemy_ult_fired', undefined, lang);
    ctx.fillStyle = '#fca5a5'; ctx.font = '900 14px Inter, -apple-system, sans-serif'; ctx.fillText(`★ ${genName} · ${tr('war.enemy_ult_fired', undefined, lang)}`, w - 72, cutY + 21);
    ctx.fillStyle = '#fef08a'; ctx.font = '800 12px Inter, -apple-system, sans-serif'; ctx.fillText(skillName, w - 72, cutY + 42);
  }
  ctx.restore();

  // Giant Impact Damage & Heal Callouts
  ctx.save(); ctx.globalAlpha = Math.min(1, alpha * 1.4); ctx.textAlign = 'center';
  if (isAlly && battle.skillDamageDealt > 0) {
    const dy = Math.round(122 - prog * 34);
    ctx.font = `900 ${battle.lastSkillWasPerfect ? 26 : 22}px Inter, -apple-system, sans-serif`;
    ctx.fillStyle = '#290707'; ctx.fillText(`-${battle.skillDamageDealt}!`, frontX + 64, dy + 2);
    ctx.fillStyle = battle.lastSkillWasPerfect ? '#fef08a' : '#fde047'; ctx.fillText(`-${battle.skillDamageDealt}!`, frontX + 62, dy);
  }
  if (isAlly && battle.skillHealDone > 0) {
    const hy = Math.round(128 - prog * 28);
    ctx.font = '900 18px Inter, -apple-system, sans-serif';
    ctx.fillStyle = '#052e16'; ctx.fillText(`+${battle.skillHealDone}`, frontX - 68, hy + 2);
    ctx.fillStyle = '#4ade80'; ctx.fillText(`+${battle.skillHealDone}`, frontX - 70, hy);
  }
  if (!isAlly && battle.enemyUltDamageDealt > 0) {
    const dy = Math.round(122 - prog * 34);
    ctx.font = '900 24px Inter, -apple-system, sans-serif';
    ctx.fillStyle = '#1c070a'; ctx.fillText(`-${battle.enemyUltDamageDealt}!`, frontX - 62, dy + 2);
    ctx.fillStyle = '#f87171'; ctx.fillText(`-${battle.enemyUltDamageDealt}!`, frontX - 64, dy);
  }
  ctx.restore();
}
