import { create2DCanvas, get2DContext, isDrawableImage } from './canvas2d';
import { t, tr } from './i18n';
import {
  drawAnimatedSquadUnit,
  drawArticulatedHeroPuppet,
  drawBlenderVfxStrip,
  mapSkillVfxToBlenderKey,
  resolveUnitAnimStrip,
} from './pixelSkeletonRig';
import { FormationId, Lang, LiveBattleState, SkillVfxType } from './types';
import { WarPixelSpriteMap } from './warMapRenderer';

export const DIORAMA_BATTLE_W = 560;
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

function formationToUnitKind(formation: FormationId): UnitSpriteKind {
  if (formation === 'cavalry') return 'cavalry';
  if (formation === 'volley') return 'archer';
  return 'shield';
}

/**
 * Generates an authentic 24×24 integer-grid Octopath pixel soldier sprite fallback
 * (used only when `pixel_unit_*` PNGs have not finished loading yet).
 */
function getFallbackUnitSprite(kind: UnitSpriteKind, isAlly: boolean): HTMLCanvasElement {
  const cacheKey = `${kind}_${isAlly ? 'ally' : 'foe'}` as const;
  const cached = fallbackUnitCache[cacheKey];
  if (cached) return cached;

  const canvas = create2DCanvas(24, 24);
  const ctx = get2DContext(canvas);
  ctx.imageSmoothingEnabled = false;

  const out = '#1a120b';
  const skin = '#f2c49b';
  const cloth = isAlly ? '#2563eb' : kind === 'boss' ? '#991b1b' : '#dc2626';
  const clothHi = isAlly ? '#60a5fa' : kind === 'boss' ? '#f59e0b' : '#f87171';
  const metal = kind === 'boss' ? '#475569' : '#e2e8f0';
  const trim = isAlly ? '#fbbf24' : '#f59e0b';
  const wood = '#78350f';

  const px = (x: number, y: number, w: number, h: number, col: string) => {
    ctx.fillStyle = col;
    ctx.fillRect(x, y, w, h);
  };

  if (kind === 'cavalry') {
    const horse = isAlly ? '#8b5a2b' : '#3d281f';
    const horseHi = isAlly ? '#b47b44' : '#5e4032';
    px(4, 13, 13, 6, out);
    px(5, 14, 11, 4, horse);
    px(6, 14, 7, 2, horseHi);
    px(5, 19, 2, 4, out);
    px(8, 19, 2, 3, out);
    px(13, 19, 2, 4, out);
    px(15, 19, 2, 3, out);
    px(15, 9, 4, 6, out);
    px(16, 10, 2, 4, horse);
    px(18, 10, 3, 3, out);
    px(18, 11, 2, 1, horseHi);
    px(7, 13, 7, 4, cloth);
    px(8, 13, 5, 1, trim);
    px(8, 7, 5, 6, out);
    px(9, 8, 3, 4, cloth);
    px(9, 8, 2, 2, clothHi);
    px(9, 3, 4, 4, out);
    px(10, 4, 2, 2, skin);
    px(9, 2, 4, 2, metal);
    px(8, 1, 3, 1, trim);
    px(12, 9, 11, 2, out);
    px(12, 9, 10, 1, trim);
    px(17, 6, 4, 3, cloth);
  } else {
    const dy = kind === 'boss' ? -1 : 0;
    if (kind === 'boss') {
      px(3, 9 + dy, 5, 11, out);
      px(4, 10 + dy, 3, 9, cloth);
      px(4, 10 + dy, 2, 4, clothHi);
    }
    px(8, 18, 3, 4, out);
    px(12, 18, 3, 4, out);
    px(9, 19, 1, 2, '#334155');
    px(13, 19, 1, 2, '#334155');
    px(7, 10 + dy, 9, 9, out);
    px(8, 11 + dy, 7, 7, cloth);
    px(8, 11 + dy, 3, 5, clothHi);
    px(8, 15 + dy, 7, 1, trim);
    px(8, 5 + dy, 7, 6, out);
    px(9, 7 + dy, 5, 3, skin);
    px(8, 4 + dy, 7, 3, metal);
    px(9, 3 + dy, 5, 1, kind === 'boss' ? '#fde047' : trim);
    if (kind === 'boss') {
      px(7, 2, 2, 2, '#fde047');
      px(14, 2, 2, 2, '#fde047');
      px(10, 1, 3, 2, '#ef4444');
    }

    if (kind === 'shield') {
      px(14, 9, 5, 10, out);
      px(15, 10, 3, 8, trim);
      px(16, 11, 1, 6, cloth);
      px(11, 9, 11, 2, out);
      px(12, 9, 9, 1, metal);
    } else if (kind === 'archer') {
      px(16, 7, 2, 10, out);
      px(17, 8, 1, 8, wood);
      px(15, 7, 1, 1, wood);
      px(15, 16, 1, 1, wood);
      px(13, 11, 9, 2, out);
      px(14, 11, 7, 1, '#fef08a');
    } else {
      px(16, 4, 3, 13, out);
      px(17, 5, 1, 10, '#f8fafc');
      px(15, 13, 5, 2, trim);
    }
  }

  fallbackUnitCache[cacheKey] = canvas;
  return canvas;
}

/**
 * Produces a crimson/iron faction-shifted version of a loaded ally pixel unit sprite for enemy squads.
 */
function getEnemyTintedSprite(src: HTMLImageElement | HTMLCanvasElement): HTMLImageElement | HTMLCanvasElement {
  const cached = tintedEnemyCache.get(src);
  if (cached) return cached;

  try {
    const sw = (src as HTMLImageElement).naturalWidth || src.width || 0;
    const sh = (src as HTMLImageElement).naturalHeight || src.height || 0;
    if (sw <= 0 || sh <= 0) return src;
    const off = create2DCanvas(sw, sh);
    const octx = get2DContext(off);
    octx.imageSmoothingEnabled = false;
    octx.drawImage(src, 0, 0, sw, sh);
    const imgData = octx.getImageData(0, 0, sw, sh);
    const d = imgData.data;
    for (let i = 0; i < d.length; i += 4) {
      const a = d[i + 3];
      if (a < 24) continue;
      const r = d[i];
      const g = d[i + 1];
      const b = d[i + 2];
      if (b > r + 14 && b > 52) {
        d[i] = Math.min(255, Math.round(b * 0.96 + 22));
        d[i + 1] = Math.round(g * 0.44);
        d[i + 2] = Math.round(r * 0.65 + 14);
      }
    }
    octx.putImageData(imgData, 0, 0);
    tintedEnemyCache.set(src, off);
    return off;
  } catch {
    return src;
  }
}

function resolveUnitSprite(
  kind: UnitSpriteKind,
  isAlly: boolean,
  pixelSprites?: WarPixelSpriteMap
): HTMLImageElement | HTMLCanvasElement {
  if (pixelSprites) {
    const key =
      kind === 'shield'
        ? 'pixel_unit_shield'
        : kind === 'cavalry'
        ? 'pixel_unit_cavalry'
        : kind === 'archer'
        ? 'pixel_unit_archer'
        : 'pixel_unit_boss';
    const raw = pixelSprites[key];
    if (isDrawableImage(raw)) {
      if (!isAlly && kind !== 'boss') {
        return getEnemyTintedSprite(raw);
      }
      return raw;
    }
  }
  return getFallbackUnitSprite(kind, isAlly);
}

/** Computes continuous lively general attack choreography (every 1.35s: windup -> dash lunge + slash -> crisp return hop) */
function computeGeneralAnimState(
  timeSec: number,
  phaseOffset: number,
  finished: boolean,
  stunned: boolean,
  castingUlt: boolean,
  hitTimer: number
): {
  lungeX: number;
  hopY: number;
  leanRad: number;
  scaleX: number;
  scaleY: number;
  attackSwingProg: number; // 0 when not swinging, (0..1] during active blade/orb strike
  impactSparkProg: number; // (0..1] right on strike contact
  hitFlash: boolean;
} {
  if (finished) {
    return { lungeX: 0, hopY: 0, leanRad: 0, scaleX: 1, scaleY: 1, attackSwingProg: 0, impactSparkProg: 0, hitFlash: false };
  }

  // Ultimate Cast Pose: heroic forward leap & levitation!
  if (castingUlt) {
    const hover = Math.sin(timeSec * 14) * 2.5;
    return {
      lungeX: 24,
      hopY: -15 + hover,
      leanRad: 0.1,
      scaleX: 1.07,
      scaleY: 1.07,
      attackSwingProg: 0,
      impactSparkProg: 0,
      hitFlash: false,
    };
  }

  // Stunned shake
  if (stunned) {
    return {
      lungeX: Math.round(Math.sin(timeSec * 42) * 3),
      hopY: 0,
      leanRad: -0.08,
      scaleX: 0.96,
      scaleY: 1.04,
      attackSwingProg: 0,
      impactSparkProg: 0,
      hitFlash: false,
    };
  }

  // Hit recoil hop + brief white flash!
  if (hitTimer > 0) {
    const hf = Math.min(1, hitTimer / 0.35);
    return {
      lungeX: -Math.round(hf * 11),
      hopY: -Math.round(Math.sin(hf * Math.PI) * 7),
      leanRad: -0.14 * hf,
      scaleX: 0.92,
      scaleY: 1.08,
      attackSwingProg: 0,
      impactSparkProg: 0,
      hitFlash: hitTimer > 0.14,
    };
  }

  // Rhythmic breathing + war-march bobbing + 1.35s active attack lunge cycle!
  const breath = Math.sin(timeSec * 7 + phaseOffset);
  const cyc = ((timeSec + phaseOffset) % 1.35) / 1.35;

  let lungeX = 0;
  let hopY = Math.round(breath * 2.5);
  let leanRad = breath * 0.03;
  let scaleX = 1 + breath * 0.025;
  let scaleY = 1 - breath * 0.025;
  let attackSwingProg = 0;
  let impactSparkProg = 0;

  if (cyc < 0.15) {
    // Anticipation coil back
    const p = cyc / 0.15;
    lungeX = -Math.round(p * 7);
    hopY = Math.round(p * 2);
    leanRad = -0.1 * p;
    scaleX = 1.05;
    scaleY = 0.94;
  } else if (cyc < 0.42) {
    // Explosive forward dash (+28px) & active weapon slash / spirit orb strike!
    const p = (cyc - 0.15) / 0.27;
    const ease = Math.sin(p * Math.PI * 0.5);
    lungeX = Math.round(-7 + ease * 35); // reaches +28px forward!
    hopY = -Math.round(Math.sin(p * Math.PI) * 9);
    leanRad = 0.16 * ease;
    scaleX = 1.09;
    scaleY = 0.93;
    attackSwingProg = p;
    if (p >= 0.45) {
      impactSparkProg = (p - 0.45) / 0.55;
    }
  } else if (cyc < 0.64) {
    // Crisp recoil hop back to vanguard stance
    const p = (cyc - 0.42) / 0.22;
    lungeX = Math.round(28 * (1 - p));
    hopY = -Math.round(Math.sin(p * Math.PI) * 6);
    leanRad = 0.08 * (1 - p);
    scaleX = 0.97 + p * 0.03;
    scaleY = 1.03 - p * 0.03;
    if (p < 0.35) {
      impactSparkProg = 1 - p / 0.35;
    }
  }

  return { lungeX, hopY, leanRad, scaleX, scaleY, attackSwingProg, impactSparkProg, hitFlash: false };
}

/**
 * Renders the Octopath Traveler HD-2D Pixel Art Diorama Battlefield:
 * - Living animated Allied SS Spirit General & Great Empire Enemy General (breathing, cape flutter,
 *   periodic +28px dash/lunge + crescent blade/orb strikes, hit recoil, Ultimate leap + rotating magic circles!)
 * - 5 bespoke multi-element HD-2D Signature Skill VFX (`meteor_barrage`, `arrow_tempest`, `dragon_slash`,
 *   `aegis_sanctuary`, `arcane_nova`) for BOTH Allied SS Spirit & Great Empire Enemy General!
 * - Diagonal Octopath HD-2D Pixel Portrait Cut-In Banners (Gold for Ally Spirit, Crimson for Enemy General)!
 */
export function renderDioramaBattlefield(
  ctx: CanvasRenderingContext2D,
  bgImg: HTMLImageElement | null,
  battle: LiveBattleState,
  ageIndex: number,
  timeSec: number,
  spiritPortraitImg: HTMLImageElement | HTMLCanvasElement | null = null,
  lang: Lang = 'en',
  pixelSprites?: WarPixelSpriteMap,
  generalVisuals?: BattleGeneralVisuals
): void {
  const w = DIORAMA_BATTLE_W;
  const h = DIORAMA_BATTLE_H;

  // Dynamic camera shake (amplified during Ally/Enemy Ultimates, Strikes, and Perfect Counter!)
  let shakeX = 0;
  let shakeY = 0;
  if (!battle.finished) {
    const shakeAmp =
      battle.shakeTimer > 0
        ? 5.8 * Math.min(1, battle.shakeTimer * 2.2)
        : battle.skillCutinTimer > 0.35 || battle.enemyUltFxTimer > 0.3
        ? 4.2
        : 0.7;
    shakeX = Math.round(Math.sin(timeSec * 46) * shakeAmp);
    shakeY = Math.round(Math.cos(timeSec * 39) * shakeAmp * 0.6);
  }

  ctx.save();
  ctx.imageSmoothingEnabled = false;
  ctx.translate(shakeX, shakeY);

  // 1. Crisp HD-2D Pixel Battlefield Vista (`pixel_battle_arena` -> `bgImg` fallback)
  const arenaImg =
    pixelSprites && isDrawableImage(pixelSprites.pixel_battle_arena)
      ? pixelSprites.pixel_battle_arena
      : bgImg;

  if (isDrawableImage(arenaImg)) {
    ctx.drawImage(arenaImg, -6, -6, w + 12, h + 12);
  } else {
    ctx.fillStyle = '#475569';
    ctx.fillRect(0, 0, w, 72);
    ctx.fillStyle = '#8b6f47';
    ctx.fillRect(0, 72, w, 58);
    ctx.fillStyle = '#b08b57';
    ctx.fillRect(0, 130, w, h - 130);
  }

  // Warm HD-2D diagonal sunlit god-rays & subtle depth vignette
  const rayGrad = ctx.createLinearGradient(0, 0, w * 0.65, h * 0.85);
  rayGrad.addColorStop(0, 'rgba(254, 240, 138, 0.20)');
  rayGrad.addColorStop(0.55, 'rgba(254, 215, 130, 0.05)');
  rayGrad.addColorStop(1, 'rgba(254, 215, 130, 0)');
  ctx.fillStyle = rayGrad;
  ctx.beginPath();
  ctx.moveTo(w * 0.06, 0);
  ctx.lineTo(w * 0.44, 0);
  ctx.lineTo(w * 0.76, h);
  ctx.lineTo(w * 0.24, h);
  ctx.closePath();
  ctx.fill();

  const vig = ctx.createRadialGradient(w * 0.5, h * 0.54, 86, w * 0.5, h * 0.54, w * 0.66);
  vig.addColorStop(0, 'rgba(255, 248, 225, 0)');
  vig.addColorStop(1, 'rgba(20, 12, 8, 0.36)');
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, w, h);

  // Wave 2 / Great Empire Atmospheric Surge Tint
  if ((battle.wave === 2 || battle.isGreatEmpire) && !battle.finished) {
    const surgeAlpha = (battle.wave === 2 ? 0.08 : 0.04) + Math.sin(timeSec * 5) * 0.025;
    ctx.fillStyle = `rgba(185, 28, 28, ${surgeAlpha.toFixed(3)})`;
    ctx.fillRect(0, 0, w, h);
  }

  // Darkened battlefield spotlight during Ally or Enemy Ultimate!
  const allyUltActive = battle.skillCutinTimer > 0 && Boolean(battle.activeSpiritCard);
  const enemyUltActive = battle.enemyUltFxTimer > 0 && battle.isGreatEmpire;
  if (allyUltActive || enemyUltActive) {
    const dimA = allyUltActive
      ? Math.min(0.46, (battle.skillCutinTimer / 1.85) * 0.55)
      : Math.min(0.46, (battle.enemyUltFxTimer / 1.6) * 0.55);
    ctx.fillStyle = allyUltActive
      ? `rgba(14, 16, 30, ${dimA.toFixed(2)})`
      : `rgba(34, 8, 12, ${dimA.toFixed(2)})`;
    ctx.fillRect(0, 0, w, h);
  }

  // 2. Dynamic Frontline Position Driven by HP Momentum
  const yourPct = Math.max(0, battle.yourHp / Math.max(1, battle.yourMaxHp));
  const enemyPct = Math.max(0, battle.enemyHp / Math.max(1, battle.enemyMaxHp));
  const push = (yourPct - enemyPct) * 84;
  const frontX = Math.max(182, Math.min(380, Math.round(280 + push)));

  // 3. Pixel-Grid Kicked-Up Battlefield Dust & Drifting Golden Embers
  if (!battle.finished) {
    for (let i = 0; i < 10; i++) {
      const p = (timeSec * 1.2 + i * 0.19) % 1;
      const dx = Math.round((frontX + Math.sin(i * 2.3) * 44 + (i % 2 === 0 ? -1 : 1) * p * 28) / 2) * 2;
      const dy = Math.round((142 + (i % 4) * 16 - p * 22) / 2) * 2;
      const sz = p < 0.5 ? 6 : 4;
      ctx.fillStyle = `rgba(232, 206, 158, ${((1 - p) * 0.45).toFixed(2)})`;
      ctx.fillRect(dx, dy, sz, sz);
    }
    for (let i = 0; i < 8; i++) {
      const ep = (timeSec * 0.55 + i * 0.17) % 1;
      const ex = Math.round(((i * 73 + timeSec * 18) % w) / 2) * 2;
      const ey = Math.round((h - 24 - ep * (h - 50)) / 2) * 2;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(254, 240, 138, 0.72)' : 'rgba(251, 146, 60, 0.65)';
      ctx.fillRect(ex, ey, 2, 2);
    }
  }

  // 4. Depth-Sorted HD-2D Pixel Soldier Squads + Animated Allied SS Spirit General & Enemy General!
  interface UnitDraw {
    y: number;
    draw: () => void;
  }
  const units: UnitDraw[] = [];

  const allyKind = formationToUnitKind(battle.formation);
  const allySprite = resolveUnitSprite(allyKind, true, pixelSprites);
  const allyAnimStrip = resolveUnitAnimStrip(allyKind, true, pixelSprites);
  const hasAllySpirit = Boolean(battle.activeSpiritCard);
  const allySoldierCount = Math.max(1, Math.min(8, Math.ceil(yourPct * 8)));

  for (let i = 0; i < allySoldierCount; i++) {
    const row = i % 3;
    const col = Math.floor(i / 3);
    const stride = battle.finished ? 0 : Math.round(Math.sin(timeSec * 11 + i * 1.3) * 2);
    const lunge = !battle.finished && col === 0 ? Math.round(Math.max(0, Math.sin(timeSec * 8.5 + i)) * 6) : 0;
    const offsetBack = hasAllySpirit ? 48 : 28;
    const ux = Math.round(frontX - offsetBack - col * 36 - (row === 1 ? 10 : 0) + lunge);
    const uy = Math.round(138 + row * 28 + stride * 0.5);
    const isSoldierLead = !hasAllySpirit && i === 0;
    const sz = isSoldierLead ? 54 : 44;
    const phaseOff = i * 0.63;
    units.push({
      y: uy,
      draw: () =>
        allyAnimStrip
          ? drawAnimatedSquadUnit(ctx, {
              kind: allyKind,
              strip: allyAnimStrip,
              x: ux,
              y: uy,
              isAlly: true,
              isCommander: isSoldierLead,
              size: sz,
              counterGlow: battle.counterState === 'advantage',
              timeSec,
              phaseOffset: phaseOff,
              finished: battle.finished,
              stunned: false,
            })
          : drawPixelSoldier(ctx, {
              sprite: allySprite,
              x: ux,
              y: uy,
              isAlly: true,
              isCommander: isSoldierLead,
              size: isSoldierLead ? 50 : 40,
              counterGlow: battle.counterState === 'advantage',
            }),
    });
  }

  // Allied SS Eternal Spirit Battle General (Left Vanguard — Articulated Multi-Joint Hero Puppet!)
  const allyGenBaseX = frontX - 52;
  const allyGenBaseY = 172;
  const allyAnim = computeGeneralAnimState(
    timeSec,
    0.1,
    battle.finished,
    false,
    allyUltActive,
    battle.allyGeneralHitTimer
  );
  if (hasAllySpirit && battle.activeSpiritCard) {
    const agx = Math.round(allyGenBaseX + allyAnim.lungeX);
    const agy = Math.round(allyGenBaseY + allyAnim.hopY);
    const allyGenSprite =
      generalVisuals?.allyFullBody && isDrawableImage(generalVisuals.allyFullBody)
        ? generalVisuals.allyFullBody
        : allySprite;
    const isModularFull = Boolean(generalVisuals?.allyFullBody && isDrawableImage(generalVisuals.allyFullBody));
    units.push({
      y: allyGenBaseY + 6,
      draw: () =>
        drawAnimatedBattleGeneral(ctx, {
          sprite: allyGenSprite,
          isModularFull,
          x: agx,
          y: agy,
          baseY: allyGenBaseY,
          isAlly: true,
          isGreatEmpire: false,
          vfxType: battle.allySkillVfxType,
          timeSec,
          phaseOffset: 0.1,
          anim: allyAnim,
          windupFrac: 0,
          stunned: false,
          castingUlt: allyUltActive,
          finished: battle.finished,
          nameLabel: t(battle.activeSpiritCard!.name, lang),
          pixelSprites,
        }),
    });
  }

  const enemyForm = battle.enemyFormation ?? battle.rival.formation;
  const enemyKind = formationToUnitKind(enemyForm);
  const enemySprite = resolveUnitSprite(enemyKind, false, pixelSprites);
  const enemyAnimStrip = resolveUnitAnimStrip(enemyKind, false, pixelSprites);
  const bossSprite = resolveUnitSprite('boss', false, pixelSprites);
  const enemySoldierCount = Math.max(0, Math.min(8, Math.ceil(enemyPct * 8)));

  for (let i = 0; i < enemySoldierCount; i++) {
    const row = i % 3;
    const col = Math.floor(i / 3);
    const stunShake = battle.enemyStunTimer > 0 ? Math.round(Math.sin(timeSec * 36) * 2) : 0;
    const stride =
      battle.finished || battle.enemyStunTimer > 0
        ? 0
        : Math.round(Math.sin(timeSec * 11 + i * 1.5 + 1) * 2);
    const lunge =
      !battle.finished && battle.enemyStunTimer <= 0 && col === 0
        ? Math.round(Math.max(0, Math.sin(timeSec * 8.5 + i + 2)) * 6)
        : 0;
    const ux = Math.round(frontX + 54 + col * 36 + (row === 1 ? 10 : 0) - lunge + stunShake);
    const uy = Math.round(138 + row * 28 + stride * 0.5);
    const phaseOff = i * 0.71 + 1.2;
    units.push({
      y: uy,
      draw: () =>
        enemyAnimStrip
          ? drawAnimatedSquadUnit(ctx, {
              kind: enemyKind,
              strip: enemyAnimStrip,
              x: ux,
              y: uy,
              isAlly: false,
              isCommander: false,
              size: 44,
              counterGlow: false,
              timeSec,
              phaseOffset: phaseOff,
              finished: battle.finished,
              stunned: battle.enemyStunTimer > 0,
            })
          : drawPixelSoldier(ctx, {
              sprite: enemySprite,
              x: ux,
              y: uy,
              isAlly: false,
              isCommander: false,
              size: 40,
              counterGlow: false,
            }),
    });
  }

  // Animated Enemy General (Right Vanguard — Articulated Hero Puppet for Great Empires, 4-Frame Boss for Frontier!)
  const windupFrac =
    battle.enemyWindupTimer > 0 && battle.enemyWindupMax > 0
      ? Math.max(0, Math.min(1, 1 - battle.enemyWindupTimer / battle.enemyWindupMax))
      : 0;
  const enemyGenBaseX = frontX + 54;
  const enemyGenBaseY = 172;
  const enemyAnim = computeGeneralAnimState(
    timeSec,
    0.68,
    battle.finished,
    battle.enemyStunTimer > 0,
    enemyUltActive,
    battle.enemyGeneralHitTimer
  );
  if (enemyPct > 0 || battle.finished) {
    const egx = Math.round(enemyGenBaseX - enemyAnim.lungeX);
    const egy = Math.round(enemyGenBaseY + enemyAnim.hopY);
    const useModularEnemy = Boolean(
      battle.isGreatEmpire &&
        generalVisuals?.enemyFullBody &&
        isDrawableImage(generalVisuals.enemyFullBody)
    );
    const enemyGenSprite = useModularEnemy ? generalVisuals!.enemyFullBody! : bossSprite;
    const enemyGenName = battle.rival.enemyGeneralName
      ? t(battle.rival.enemyGeneralName, lang)
      : battle.enemyGeneralCard
      ? t(battle.enemyGeneralCard.name, lang)
      : '';
    units.push({
      y: enemyGenBaseY + 6,
      draw: () =>
        drawAnimatedBattleGeneral(ctx, {
          sprite: enemyGenSprite,
          isModularFull: useModularEnemy,
          x: egx,
          y: egy,
          baseY: enemyGenBaseY,
          isAlly: false,
          isGreatEmpire: battle.isGreatEmpire,
          vfxType: battle.enemySkillVfxType,
          timeSec,
          phaseOffset: 0.68,
          anim: enemyAnim,
          windupFrac,
          stunned: battle.enemyStunTimer > 0,
          castingUlt: enemyUltActive,
          finished: battle.finished,
          nameLabel: enemyGenName,
          pixelSprites,
        }),
    });
  }

  units.sort((a, b) => a.y - b.y);
  for (const u of units) u.draw();

  // 5. Pixel Projectiles, Steel Clash Sparks & Counter / Strike Slash Bursts
  if (!battle.finished) {
    const projCount = battle.formation === 'volley' || enemyForm === 'volley' ? 7 : 4;
    for (let i = 0; i < projCount; i++) {
      const tp = (timeSec * 1.55 + i * (1 / projCount)) % 1;
      const fromAlly = i % 2 === 0;
      const sx = fromAlly ? frontX - 122 : frontX + 122;
      const ex = fromAlly ? frontX + 46 + (i % 3) * 16 : frontX - 46 - (i % 3) * 16;
      const px = Math.round((sx + (ex - sx) * tp) / 2) * 2;
      const py = Math.round((136 + (i % 3) * 18 - Math.sin(tp * Math.PI) * 56) / 2) * 2;

      ctx.fillStyle = '#1c120a';
      ctx.fillRect(px - (fromAlly ? 6 : 2), py - 2, 10, 4);
      ctx.fillStyle = fromAlly ? '#fef08a' : '#fca5a5';
      ctx.fillRect(px - (fromAlly ? 5 : 1), py - 1, 8, 2);
      if (ageIndex >= 4) {
        ctx.fillStyle = '#f97316';
        ctx.fillRect(px - 2, py - 2, 4, 4);
      }
    }

    // Crisp Blender 3D steel clash sparks at frontline (falls back to pixel starburst)
    for (let i = 0; i < 3; i++) {
      const cyc = (timeSec * 3.2 + i * 0.37) % 1;
      if (cyc < 0.42) {
        const sx = Math.round(frontX + (i - 1) * 14);
        const sy = Math.round(138 + i * 24);
        const drewBlender = drawBlenderVfxStrip(
          ctx,
          pixelSprites,
          'vfx_hit_clash',
          cyc / 0.42,
          sx,
          sy,
          64,
          { flipX: i % 2 === 1, alpha: 0.94, additive: false }
        );
        if (!drewBlender) {
          const r = Math.round(6 + cyc * 20);
          ctx.fillStyle = '#fef9c3';
          ctx.fillRect(sx - r, sy - 1, r * 2, 2);
          ctx.fillRect(sx - 1, sy - r, 2, r * 2);
        }
      }
    }
  }

  // Golden Blender 3D Slash & Clash Explosion on Tactical Counter / Perfect Counter!
  if (battle.counterFlashTimer > 0) {
    const cf = Math.min(1, battle.counterFlashTimer);
    const cProg = 1 - cf;
    ctx.save();
    ctx.fillStyle = `rgba(254, 240, 138, ${(cf * 0.22).toFixed(2)})`;
    ctx.fillRect(0, 0, w, h);
    const cx = frontX + 38;
    const cy = 148;
    drawBlenderVfxStrip(ctx, pixelSprites, 'vfx_slash_arc', cProg, cx, cy, 176, {
      alpha: Math.min(1, cf * 1.15),
      additive: false,
    });
    drawBlenderVfxStrip(ctx, pixelSprites, 'vfx_hit_clash', cProg, cx + 12, cy + 4, 132, {
      alpha: Math.min(1, cf * 1.05),
      additive: false,
    });
    ctx.restore();
  }

  // Red Enemy Special Strike Cleave Flash (for non-Great-Empire standard boss hits)
  if (battle.enemyStrikeFlashTimer > 0 && !enemyUltActive) {
    const ef = Math.min(1, battle.enemyStrikeFlashTimer / 0.55);
    const eProg = 1 - ef;
    ctx.save();
    ctx.fillStyle = `rgba(220, 38, 38, ${(ef * 0.30).toFixed(2)})`;
    ctx.fillRect(0, 0, w, h);
    drawBlenderVfxStrip(ctx, pixelSprites, 'vfx_slash_arc', eProg, frontX - 38, 150, 152, {
      flipX: true,
      alpha: ef,
      additive: false,
    });
    ctx.restore();
  }

  // 6. Full-Arena Bespoke 5-Element HD-2D + Blender 3D Volumetric Signature Skill VFX!
  if (enemyUltActive) {
    const prog = Math.max(0, Math.min(1, 1 - battle.enemyUltFxTimer / 1.6));
    const alpha = Math.max(0, 1 - Math.pow(prog, 2.3));
    renderSignatureSkillVfx(
      ctx,
      battle.enemySkillVfxType,
      prog,
      alpha,
      false,
      frontX,
      enemyGenBaseX - 24,
      enemyGenBaseY - 14,
      generalVisuals?.enemyFullBody ?? bossSprite,
      pixelSprites
    );
  }

  if (allyUltActive) {
    const prog = Math.max(0, Math.min(1, 1 - battle.skillCutinTimer / 1.85));
    const alpha = Math.max(0, 1 - Math.pow(prog, 2.3));
    if (battle.comboPartnerCard) {
      drawBlenderVfxStrip(ctx, pixelSprites, 'vfx_golden_aura', prog, allyGenBaseX + 10, 146, 210, {
        alpha: Math.min(1, alpha * 1.08),
        additive: false,
      });
    }
    renderSignatureSkillVfx(
      ctx,
      battle.allySkillVfxType,
      prog,
      alpha,
      true,
      frontX,
      allyGenBaseX + 24,
      allyGenBaseY - 14,
      generalVisuals?.allyFullBody ?? allySprite,
      pixelSprites
    );
  }

  // 7. Floating Crisp Pixel Damage & Counter Popups
  if (battle.popups && battle.popups.length > 0) {
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const pop of battle.popups) {
      const p = Math.min(1, pop.age / Math.max(0.01, pop.maxAge));
      const alpha = Math.max(0, 1 - Math.pow(p, 1.8));
      const px = Math.round(pop.x);
      const py = Math.round(pop.y - p * 34);
      const sz = Math.round(13 * pop.scale);
      ctx.globalAlpha = alpha;
      ctx.font = `900 ${sz}px Inter, -apple-system, sans-serif`;
      ctx.fillStyle = '#18100a';
      ctx.fillText(pop.text, px + 2, py + 2);
      ctx.fillText(pop.text, px - 1, py);
      ctx.fillStyle = pop.color;
      ctx.fillText(pop.text, px, py);
    }
    ctx.restore();
  }

  // 8. Top Tactical HUD Badges (Wave Pill on Left, Live Counter Pill on Right)
  drawBattleHudPills(ctx, battle, lang);

  // 9. Center-Top Mid-Battle Tactical Alert Banner (Wave 2 Shift / Enemy Charge / Counter!)
  if (battle.bannerText && battle.bannerTimer > 0 && !allyUltActive && !enemyUltActive) {
    drawTacticalAlertBanner(ctx, t(battle.bannerText, lang), battle.bannerTone, battle.bannerTimer);
  }

  // 10. Dramatic Octopath HD-2D Diagonal Pixel Portrait Cut-In Banners!
  if (enemyUltActive && !allyUltActive) {
    drawEnemyUltimateCutinBanner(
      ctx,
      battle,
      frontX,
      generalVisuals?.enemyPortrait ?? null,
      lang
    );
  }
  if (allyUltActive) {
    drawHeroUltimateCutinBanner(
      ctx,
      battle,
      frontX,
      spiritPortraitImg,
      generalVisuals?.comboPartnerPortrait ?? null,
      lang
    );
  }

  ctx.restore();
}

// ============================================================================
// Animated Battle General Renderer (ZERO Frozen Sprites!)
// ============================================================================

function drawPixelSoldier(
  ctx: CanvasRenderingContext2D,
  opts: {
    sprite: HTMLImageElement | HTMLCanvasElement;
    x: number;
    y: number;
    isAlly: boolean;
    isCommander: boolean;
    size: number;
    counterGlow: boolean;
  }
): void {
  const { sprite, x, y, isAlly, isCommander, size, counterGlow } = opts;

  ctx.save();
  ctx.imageSmoothingEnabled = false;
  ctx.translate(x, y);

  const sw = Math.round(size * 0.56);
  ctx.fillStyle = 'rgba(18, 12, 8, 0.45)';
  ctx.fillRect(-Math.round(sw * 0.5), 4, sw, 6);

  if (isCommander || counterGlow) {
    const auraCol = counterGlow ? '#fde047' : '#60a5fa';
    const aw = Math.round(size * 0.72);
    ctx.fillStyle = auraCol;
    ctx.fillRect(-Math.round(aw * 0.5), 7, aw, 2);
  }

  ctx.save();
  if (!isAlly) ctx.scale(-1, 1);
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(sprite, -Math.round(size * 0.5), -size + 10, size, size);
  ctx.restore();

  ctx.restore();
}

function drawAnimatedBattleGeneral(
  ctx: CanvasRenderingContext2D,
  opts: {
    sprite: HTMLImageElement | HTMLCanvasElement;
    isModularFull: boolean;
    x: number;
    y: number;
    baseY: number;
    isAlly: boolean;
    isGreatEmpire: boolean;
    vfxType: SkillVfxType;
    timeSec: number;
    phaseOffset: number;
    anim: ReturnType<typeof computeGeneralAnimState>;
    windupFrac: number;
    stunned: boolean;
    castingUlt: boolean;
    finished: boolean;
    nameLabel: string;
    pixelSprites?: WarPixelSpriteMap;
  }
): void {
  const {
    sprite,
    isModularFull,
    x,
    y,
    baseY,
    isAlly,
    isGreatEmpire,
    vfxType,
    timeSec,
    phaseOffset,
    anim,
    windupFrac,
    stunned,
    castingUlt,
    finished,
    nameLabel,
    pixelSprites,
  } = opts;

  const dir = isAlly ? 1 : -1;
  const drawW = isModularFull ? 78 : isGreatEmpire ? 70 : 64;
  const drawH = isModularFull ? 88 : isGreatEmpire ? 70 : 64;

  ctx.save();
  ctx.imageSmoothingEnabled = false;

  // 1. Ground Shadow (stays on ground plane `baseY` while general hops!)
  const shadowW = Math.round(drawW * 0.62);
  ctx.fillStyle = 'rgba(14, 9, 6, 0.55)';
  ctx.fillRect(x - Math.round(shadowW * 0.5), baseY + 2, shadowW, 8);

  // 2. Rotating Golden (Ally SS Spirit) or Crimson (Enemy General) Magic Circle beneath feet during Ultimate!
  if (castingUlt) {
    drawRotatingPixelMagicCircle(ctx, x, baseY + 4, 46, timeSec * (isAlly ? 4.2 : -4.2), isAlly);
  } else {
    // Continuous radiant ground aura beneath Battle General
    const pulse = 0.72 + Math.sin(timeSec * 6 + (isAlly ? 0 : 2)) * 0.28;
    const auraGrad = ctx.createRadialGradient(x, baseY + 3, 4, x, baseY + 3, 38);
    if (isAlly) {
      auraGrad.addColorStop(0, `rgba(254, 240, 138, ${(0.58 * pulse).toFixed(2)})`);
      auraGrad.addColorStop(0.55, `rgba(245, 158, 11, ${(0.28 * pulse).toFixed(2)})`);
      auraGrad.addColorStop(1, 'rgba(245, 158, 11, 0)');
    } else if (isGreatEmpire) {
      auraGrad.addColorStop(0, `rgba(239, 68, 68, ${(0.56 * pulse).toFixed(2)})`);
      auraGrad.addColorStop(0.55, `rgba(245, 158, 11, ${(0.26 * pulse).toFixed(2)})`);
      auraGrad.addColorStop(1, 'rgba(220, 38, 38, 0)');
    } else {
      auraGrad.addColorStop(0, `rgba(192, 132, 252, ${(0.45 * pulse).toFixed(2)})`);
      auraGrad.addColorStop(1, 'rgba(147, 51, 234, 0)');
    }
    ctx.fillStyle = auraGrad;
    ctx.beginPath();
    ctx.ellipse(x, baseY + 3, 38, 13, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // 3. Enemy 2.2s Red Telegraphed Windup Ring!
  if (!isAlly && windupFrac > 0) {
    const pulseR = Math.round(48 - windupFrac * 18);
    ctx.save();
    ctx.fillStyle = `rgba(220, 38, 38, ${(0.24 + windupFrac * 0.28).toFixed(2)})`;
    ctx.beginPath();
    ctx.ellipse(x, baseY - 12, pulseR, Math.round(pulseR * 0.56), 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = windupFrac > 0.65 ? '#fef08a' : '#ef4444';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.ellipse(x, baseY - 12, pulseR, Math.round(pulseR * 0.56), 0, 0, Math.PI * 2);
    ctx.stroke();
    // Swirling converging crimson energy particles during charge
    for (let k = 0; k < 6; k++) {
      const ang = timeSec * 8 + (k * Math.PI) / 3;
      const rad = (1 - windupFrac) * 44 + 10;
      const px = Math.round(x + Math.cos(ang) * rad);
      const py = Math.round(y - 30 + Math.sin(ang) * rad * 0.6);
      ctx.fillStyle = k % 2 === 0 ? '#fef08a' : '#ef4444';
      ctx.fillRect(px - 2, py - 2, 4, 4);
    }
    ctx.restore();
  }

  // 4. Fluttering Glowing Spirit Cape / Imperial Cloak Wisps trailing behind the General!
  const capeBaseX = x - dir * 14;
  const capeBaseY = y - Math.round(drawH * 0.52);
  for (let c = 0; c < 4; c++) {
    const wave = Math.round(Math.sin(timeSec * 12 - c * 0.9) * (3 + c));
    const cx = Math.round(capeBaseX - dir * (c * 6));
    const cy = Math.round(capeBaseY + c * 5 + wave);
    ctx.fillStyle = isAlly
      ? c % 2 === 0
        ? 'rgba(253, 224, 71, 0.72)'
        : 'rgba(245, 158, 11, 0.52)'
      : isGreatEmpire
      ? c % 2 === 0
        ? 'rgba(220, 38, 38, 0.78)'
        : 'rgba(251, 191, 36, 0.55)'
      : 'rgba(168, 85, 247, 0.62)';
    ctx.fillRect(cx - 3, cy, 8 - c, 6);
  }

  // Orbiting glowing spirit wisps around Allied SS Spirit or Great Empire General
  for (let wIdx = 0; wIdx < 3; wIdx++) {
    const a = timeSec * 4.5 + (wIdx * Math.PI * 2) / 3;
    const wx = Math.round(x + Math.cos(a) * 26);
    const wy = Math.round(y - 32 + Math.sin(a * 1.4) * 16);
    ctx.fillStyle = isAlly ? '#fef9c3' : isGreatEmpire ? '#fca5a5' : '#e9d5ff';
    ctx.fillRect(wx - 2, wy - 2, 4, 4);
    ctx.fillStyle = isAlly ? '#f59e0b' : isGreatEmpire ? '#ef4444' : '#a855f7';
    ctx.fillRect(wx - 1, wy - 4, 2, 2);
  }

  // 5. Draw Articulated Hero Puppet (Modular Generals) OR 4-Frame Boss Strip!
  const rigAtlas =
    pixelSprites?.pixel_hero_rig_parts && isDrawableImage(pixelSprites.pixel_hero_rig_parts)
      ? (pixelSprites.pixel_hero_rig_parts as HTMLImageElement)
      : null;
  const bossAnimStrip = !isModularFull && !isAlly ? resolveUnitAnimStrip('boss', false, pixelSprites) : null;

  if (castingUlt) {
    drawBlenderVfxStrip(ctx, pixelSprites, 'vfx_golden_aura', (timeSec * 1.4) % 1, x, baseY - 26, 136, {
      alpha: 0.9,
      additive: true,
    });
  }

  if (isModularFull) {
    drawArticulatedHeroPuppet(ctx, {
      fullBodySprite: sprite,
      rigAtlas,
      x,
      y,
      drawW,
      drawH,
      dir,
      isAlly,
      isGreatEmpire,
      vfxType,
      timeSec,
      phaseOffset,
      lungeX: anim.lungeX,
      leanRad: anim.leanRad,
      scaleX: anim.scaleX,
      scaleY: anim.scaleY,
      attackSwingProg: anim.attackSwingProg,
      castingUlt,
      stunned,
      hitFlash: anim.hitFlash,
      finished,
    });
  } else if (bossAnimStrip) {
    drawAnimatedSquadUnit(ctx, {
      kind: 'boss',
      strip: bossAnimStrip,
      x,
      y: y - 4,
      isAlly: false,
      isCommander: true,
      size: Math.round(drawW * 1.25),
      counterGlow: false,
      timeSec,
      phaseOffset,
      finished,
      stunned,
    });
  } else {
    ctx.save();
    ctx.translate(x, y + 6);
    ctx.rotate(dir * anim.leanRad);
    ctx.scale(dir * anim.scaleX, anim.scaleY);
    if (stunned) ctx.globalAlpha = 0.78;
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(sprite, -Math.round(drawW * 0.5), -drawH, drawW, drawH);
    if (anim.hitFlash) {
      ctx.globalCompositeOperation = 'source-atop';
      ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
      ctx.fillRect(-Math.round(drawW * 0.5), -drawH, drawW, drawH);
    }
    ctx.restore();
  }

  // 6. Active Periodic Attack Choreography: Blender 3D Crescent Slash + Hit Clash!
  if (anim.attackSwingProg > 0) {
    const sp = anim.attackSwingProg;
    const slashCx = x + dir * Math.round(28 + sp * 24);
    const slashCy = y - 34;
    const drew3dSlash = drawBlenderVfxStrip(ctx, pixelSprites, 'vfx_slash_arc', sp, slashCx, slashCy, 118, {
      flipX: !isAlly,
      alpha: 0.96,
      additive: false,
    });
    if (!drew3dSlash) {
      const arcR = 26;
      ctx.save();
      for (let step = -4; step <= 4; step++) {
        const ang = (step / 4) * 1.15 - (1 - sp) * 0.5;
        const sx = Math.round(slashCx + dir * Math.cos(ang) * arcR);
        const sy = Math.round(slashCy + Math.sin(ang) * arcR * 1.15);
        const thick = 6 - Math.abs(step);
        ctx.fillStyle = isAlly ? '#fef9c3' : '#fecaca';
        ctx.fillRect(sx - 2, sy - 2, thick + 2, thick + 2);
      }
      ctx.restore();
    }
  }

  // Impact Blender 3D starburst sparks on opposing frontline during strike contact
  if (anim.impactSparkProg > 0) {
    const ip = anim.impactSparkProg;
    const ix = x + dir * 56;
    const iy = y - 30;
    const drew3dHit = drawBlenderVfxStrip(ctx, pixelSprites, 'vfx_hit_clash', ip, ix, iy, 82, {
      flipX: !isAlly,
      alpha: 0.95,
      additive: false,
    });
    if (!drew3dHit) {
      const rad = Math.round(6 + ip * 18);
      ctx.fillStyle = isAlly ? '#fef08a' : '#fca5a5';
      ctx.fillRect(ix - rad, iy - 1, rad * 2, 2);
      ctx.fillRect(ix - 1, iy - rad, 2, rad * 2);
    }
  }

  // 7. Overhead Status / Crown / Nameplate Badge
  const topY = y - drawH + 4;
  if (!isAlly && stunned) {
    for (let s = 0; s < 3; s++) {
      const ang = timeSec * 7 + (s * Math.PI * 2) / 3;
      const sx = Math.round(x + Math.cos(ang) * 18);
      const sy = Math.round(topY - 4 + Math.sin(ang) * 5);
      ctx.fillStyle = '#1c120a';
      ctx.fillRect(sx - 3, sy - 3, 6, 6);
      ctx.fillStyle = '#fde047';
      ctx.fillRect(sx - 2, sy - 2, 4, 4);
    }
    ctx.fillStyle = '#1c120a';
    ctx.fillRect(x - 19, topY - 19, 38, 12);
    ctx.fillStyle = '#fde047';
    ctx.font = '900 8px Inter, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('STUN!', x, topY - 13);
  } else if (!isAlly && windupFrac > 0) {
    const flash = Math.floor(timeSec * 12) % 2 === 0;
    ctx.fillStyle = '#1c0a0a';
    ctx.fillRect(x - 24, topY - 17, 48, 12);
    ctx.fillStyle = flash ? '#ef4444' : '#fde047';
    ctx.fillRect(x - 23, topY - 16, 46, 10);
    ctx.fillStyle = '#1c0a0a';
    ctx.font = '900 8.5px Inter, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('⚠ ULT!', x, topY - 11);

    ctx.fillStyle = '#1c0a0a';
    ctx.fillRect(x - 24, topY - 3, 48, 5);
    ctx.fillStyle = '#ef4444';
    ctx.fillRect(x - 23, topY - 2, Math.round(46 * windupFrac), 3);
  } else if (isAlly || isGreatEmpire) {
    // Crisp mini crown + general nameplate pill
    ctx.fillStyle = '#1c1008';
    ctx.fillRect(x - 6, topY - 12, 12, 6);
    ctx.fillStyle = isAlly ? '#fde047' : '#f59e0b';
    ctx.fillRect(x - 5, topY - 9, 10, 2);
    ctx.fillRect(x - 5, topY - 11, 2, 2);
    ctx.fillRect(x - 1, topY - 12, 2, 3);
    ctx.fillRect(x + 3, topY - 11, 2, 2);
  }

  // Ground General Name Tag (crisp compact ribbon beneath feet)
  if (nameLabel) {
    ctx.font = '900 8.5px Inter, -apple-system, sans-serif';
    const labelStr = nameLabel.length > 10 ? `${nameLabel.slice(0, 9)}…` : nameLabel;
    const nw = Math.round(ctx.measureText(labelStr).width + 10);
    const ny = baseY + 12;
    ctx.fillStyle = '#140c06';
    ctx.fillRect(x - Math.round(nw * 0.5) - 1, ny - 1, nw + 2, 13);
    ctx.fillStyle = isAlly ? '#78350f' : isGreatEmpire ? '#7f1d1d' : '#3b0764';
    ctx.fillRect(x - Math.round(nw * 0.5), ny, nw, 11);
    ctx.fillStyle = isAlly ? '#fef08a' : '#fecaca';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(labelStr, x, ny + 5.8);
  }

  ctx.restore();
}

function drawRotatingPixelMagicCircle(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  angle: number,
  isAlly: boolean
): void {
  ctx.save();
  const mainCol = isAlly ? '#fde047' : '#ef4444';
  const hiCol = isAlly ? '#ffffff' : '#fde047';
  const fillCol = isAlly ? 'rgba(251, 191, 36, 0.24)' : 'rgba(220, 38, 38, 0.28)';

  ctx.fillStyle = fillCol;
  ctx.beginPath();
  ctx.ellipse(cx, cy, radius, radius * 0.34, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = mainCol;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.ellipse(cx, cy, radius, radius * 0.34, 0, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = hiCol;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.ellipse(cx, cy, radius * 0.7, radius * 0.23, 0, 0, Math.PI * 2);
  ctx.stroke();

  // 8 rotating pixel runes around the ellipse
  for (let i = 0; i < 8; i++) {
    const a = angle + (i * Math.PI) / 4;
    const rx = Math.round(cx + Math.cos(a) * radius * 0.86);
    const ry = Math.round(cy + Math.sin(a) * radius * 0.29);
    ctx.fillStyle = i % 2 === 0 ? hiCol : mainCol;
    ctx.fillRect(rx - 2, ry - 2, 4, 4);
  }

  // Rising light ring rays
  for (let i = 0; i < 4; i++) {
    const a = angle * 1.3 + (i * Math.PI) / 2;
    const rx = Math.round(cx + Math.cos(a) * radius * 0.65);
    ctx.fillStyle = isAlly ? 'rgba(254, 240, 138, 0.48)' : 'rgba(252, 165, 165, 0.48)';
    ctx.fillRect(rx - 1, cy - 58, 2, 58);
  }
  ctx.restore();
}

// ============================================================================
// 5 Bespoke Cinematic Multi-Element HD-2D Skill VFX
// ============================================================================

function renderSignatureSkillVfx(
  ctx: CanvasRenderingContext2D,
  vfxType: SkillVfxType,
  prog: number,
  alpha: number,
  isAlly: boolean,
  frontX: number,
  casterX: number,
  casterY: number,
  casterSprite: HTMLImageElement | HTMLCanvasElement | null,
  pixelSprites?: WarPixelSpriteMap
): void {
  const w = DIORAMA_BATTLE_W;
  const h = DIORAMA_BATTLE_H;
  const dir = isAlly ? 1 : -1;
  const targetCenterX = isAlly ? Math.min(w - 90, frontX + 86) : Math.max(90, frontX - 86);
  const allyCenterX = isAlly ? Math.max(90, frontX - 74) : Math.min(w - 90, frontX + 74);

  // Primary Blender 3D Volumetric HD-2D Spritesheet Burst layered over the arena!
  const bKey = mapSkillVfxToBlenderKey(vfxType);
  if (vfxType === 'aegis_sanctuary') {
    drawBlenderVfxStrip(ctx, pixelSprites, 'vfx_aegis_shield', prog, allyCenterX, 152, 210, {
      alpha: Math.min(1, alpha * 1.05),
      additive: false,
    });
    drawBlenderVfxStrip(ctx, pixelSprites, 'vfx_hit_clash', Math.min(0.99, prog * 1.25), targetCenterX, 152, 180, {
      flipX: !isAlly,
      alpha: Math.min(1, alpha * 0.96),
      additive: false,
    });
  } else if (vfxType === 'meteor_barrage') {
    drawBlenderVfxStrip(ctx, pixelSprites, 'vfx_meteor_impact', prog, targetCenterX - 38, 142, 185, {
      flipX: !isAlly,
      alpha: Math.min(1, alpha * 1.05),
      additive: false,
    });
    drawBlenderVfxStrip(ctx, pixelSprites, 'vfx_meteor_impact', Math.max(0, prog - 0.16), targetCenterX + 32, 166, 175, {
      flipX: !isAlly,
      alpha: Math.min(1, alpha * 1.0),
      additive: false,
    });
  } else {
    drawBlenderVfxStrip(ctx, pixelSprites, bKey, prog, targetCenterX, 148, 224, {
      flipX: !isAlly,
      alpha: Math.min(1, alpha * 1.08),
      additive: false,
    });
    drawBlenderVfxStrip(ctx, pixelSprites, 'vfx_hit_clash', Math.min(0.99, prog * 1.35), targetCenterX, 156, 148, {
      flipX: !isAlly,
      alpha: alpha * 0.9,
      additive: false,
    });
  }

  const pal = isAlly
    ? {
        core: '#ffffff',
        bright: '#fef08a',
        main: '#f59e0b',
        deep: '#ea580c',
        accent: '#38bdf8',
        flash: 'rgba(255, 251, 214,',
      }
    : {
        core: '#ffffff',
        bright: '#fde047',
        main: '#ef4444',
        deep: '#991b1b',
        accent: '#f97316',
        flash: 'rgba(254, 202, 202,',
      };

  ctx.save();
  ctx.imageSmoothingEnabled = false;

  // Initial cinematic impact flash
  if (prog < 0.14) {
    ctx.fillStyle = `${pal.flash} ${((1 - prog / 0.14) * 0.62).toFixed(2)})`;
    ctx.fillRect(0, 0, w, h);
  }

  if (vfxType === 'meteor_barrage') {
    // 1. METEOR BARRAGE: 6 diagonal blazing pixel meteors / siege cannonballs streaking down
    //    with glowing fire tails, impact craters, rising smoke & explosive rings!
    const meteors = [
      { tx: targetCenterX - 56, ty: 158, delay: 0.0 },
      { tx: targetCenterX - 18, ty: 184, delay: 0.08 },
      { tx: targetCenterX + 26, ty: 150, delay: 0.14 },
      { tx: targetCenterX + 60, ty: 178, delay: 0.2 },
      { tx: targetCenterX - 34, ty: 204, delay: 0.26 },
      { tx: targetCenterX + 12, ty: 196, delay: 0.32 },
    ];
    for (let i = 0; i < meteors.length; i++) {
      const m = meteors[i];
      const mp = (prog - m.delay) / 0.56;
      if (mp < 0) continue;

      if (mp < 0.52) {
        // Streaking blazing meteor from upper diagonal sky
        const fp = mp / 0.52;
        const startX = m.tx - dir * 135;
        const startY = m.ty - 175;
        const mx = Math.round(startX + (m.tx - startX) * fp);
        const my = Math.round(startY + (m.ty - startY) * fp);

        // Stepped fiery tail pixels
        for (let tStep = 1; tStep <= 9; tStep++) {
          const tx = Math.round(mx - dir * tStep * 7);
          const ty = Math.round(my - tStep * 9);
          const sz = Math.max(4, 16 - tStep);
          ctx.fillStyle = tStep < 3 ? pal.bright : tStep < 6 ? pal.main : pal.deep;
          ctx.globalAlpha = Math.max(0.15, alpha * (1 - tStep * 0.09));
          ctx.fillRect(tx - Math.round(sz / 2), ty - Math.round(sz / 2), sz, sz);
        }
        // Meteor core rock + white-hot front
        ctx.globalAlpha = alpha;
        ctx.fillStyle = '#1c0e08';
        ctx.fillRect(mx - 10, my - 10, 20, 20);
        ctx.fillStyle = pal.main;
        ctx.fillRect(mx - 8, my - 8, 16, 16);
        ctx.fillStyle = pal.bright;
        ctx.fillRect(mx - 5, my - 5, 10, 10);
        ctx.fillStyle = pal.core;
        ctx.fillRect(mx - 2, my - 2, 5, 5);
      } else {
        // Ground crater explosion + expanding shock ring + rising smoke & embers!
        const ep = Math.min(1, (mp - 0.52) / 0.48);
        const eAlpha = Math.max(0, (1 - ep) * alpha);
        const ringR = Math.round(14 + ep * 48);

        // Scorched pixel crater
        ctx.globalAlpha = eAlpha * 0.7;
        ctx.fillStyle = '#1c0c08';
        ctx.fillRect(m.tx - 18, m.ty - 4, 36, 10);

        // Expanding explosive ring
        ctx.globalAlpha = eAlpha;
        ctx.strokeStyle = ep < 0.35 ? pal.core : pal.bright;
        ctx.lineWidth = Math.max(2, 6 * (1 - ep));
        ctx.beginPath();
        ctx.ellipse(m.tx, m.ty, ringR, Math.round(ringR * 0.42), 0, 0, Math.PI * 2);
        ctx.stroke();

        // Fireball eruption column + rising pixel smoke
        const colH = Math.round((1 - ep * 0.5) * 44);
        ctx.fillStyle = pal.deep;
        ctx.fillRect(m.tx - 12, m.ty - colH, 24, colH);
        ctx.fillStyle = pal.main;
        ctx.fillRect(m.tx - 8, m.ty - Math.round(colH * 0.8), 16, Math.round(colH * 0.8));
        ctx.fillStyle = pal.core;
        ctx.fillRect(m.tx - 4, m.ty - Math.round(colH * 0.5), 8, Math.round(colH * 0.5));

        // Flying smoke & ember pixels
        for (let k = 0; k < 5; k++) {
          const sx = Math.round(m.tx + Math.sin(k * 2.1 + i) * (12 + ep * 32));
          const sy = Math.round(m.ty - 8 - ep * (34 + k * 8));
          ctx.fillStyle = k % 2 === 0 ? pal.bright : '#57534e';
          ctx.fillRect(sx - 3, sy - 3, 6, 6);
        }
      }
    }
  } else if (vfxType === 'arrow_tempest') {
    // 2. ARROW TEMPEST: Fan of 24 radiant pixel light-spears / flaming arrows launching upward
    //    and piercing diagonally across the entire target army with vertical light impact spikes!
    const count = 24;
    for (let i = 0; i < count; i++) {
      const delay = (i % 8) * 0.045;
      const ap = (prog - delay) / 0.65;
      if (ap < 0 || ap > 1.15) continue;

      const laneX = targetCenterX - 78 + (i % 8) * 22 + Math.floor(i / 8) * 5;
      const laneY = 140 + Math.floor(i / 8) * 26;

      if (ap < 0.34) {
        // Phase A: Fanning launch streaks shooting skyward from caster side!
        const lp = ap / 0.34;
        const spread = ((i % 8) - 3.5) * 9;
        const lx = Math.round(casterX + dir * (16 + lp * 70) + spread * lp);
        const ly = Math.round(casterY - 12 - lp * 135);
        ctx.globalAlpha = alpha;
        ctx.fillStyle = pal.main;
        ctx.fillRect(lx - 2, ly - 10, 4, 22);
        ctx.fillStyle = pal.core;
        ctx.fillRect(lx - 1, ly - 12, 2, 16);
      } else if (ap < 0.72) {
        // Phase B: Diagonal piercing rain of 24 radiant pixel light-spears!
        const rp = (ap - 0.34) / 0.38;
        const sx = laneX - dir * 75;
        const sy = laneY - 140;
        const ax = Math.round(sx + (laneX - sx) * rp);
        const ay = Math.round(sy + (laneY - sy) * rp);

        ctx.globalAlpha = alpha;
        // Glowing spear shaft (diagonal stepped pixels)
        for (let seg = 0; seg < 6; seg++) {
          const px = Math.round(ax - dir * seg * 4);
          const py = Math.round(ay - seg * 7);
          ctx.fillStyle = seg === 0 ? pal.core : seg < 3 ? pal.bright : pal.main;
          ctx.fillRect(px - 2, py - 2, 4, 5);
        }
        // Bright spear tip flare
        ctx.fillStyle = pal.core;
        ctx.fillRect(ax - 3, ay - 3, 6, 6);
      } else {
        // Phase C: Tall vertical light impact spikes + shock dust!
        const ip = Math.min(1, (ap - 0.72) / 0.35);
        const iAlpha = Math.max(0, (1 - ip) * alpha);
        const spikeH = Math.round((1 - ip * 0.45) * 52);
        ctx.globalAlpha = iAlpha;
        ctx.fillStyle = pal.main;
        ctx.fillRect(laneX - 4, laneY - spikeH, 8, spikeH);
        ctx.fillStyle = pal.core;
        ctx.fillRect(laneX - 2, laneY - Math.round(spikeH * 0.85), 4, Math.round(spikeH * 0.85));
        ctx.fillStyle = pal.bright;
        const ringW = Math.round(10 + ip * 22);
        ctx.fillRect(laneX - Math.round(ringW / 2), laneY - 2, ringW, 4);
      }
    }
  } else if (vfxType === 'dragon_slash') {
    // 3. DRAGON SLASH: 3 glowing translucent afterimages dashing through the battlefield
    //    + 3 colossal criss-crossing crescent blade waves + shattering vertical lightning pillar + pixel debris!
    // Afterimages dashing across battlefield
    if (prog < 0.65 && casterSprite && isDrawableImage(casterSprite)) {
      const dashProg = Math.min(1, prog / 0.42);
      for (let g = 0; g < 3; g++) {
        const gp = Math.max(0, dashProg - g * 0.16);
        const gx = Math.round(casterX + (targetCenterX - casterX) * gp);
        const gy = Math.round(casterY - Math.sin(gp * Math.PI) * 18);
        ctx.save();
        ctx.globalAlpha = Math.max(0, (0.52 - g * 0.14) * alpha);
        ctx.translate(gx, gy + 16);
        ctx.scale(dir, 1);
        ctx.drawImage(casterSprite, -34, -78, 68, 78);
        ctx.restore();
        // Horizontal golden/crimson speed streak behind afterimage
        ctx.globalAlpha = alpha * 0.75;
        ctx.fillStyle = g === 0 ? pal.core : pal.bright;
        ctx.fillRect(Math.min(casterX, gx), gy - 20 + g * 10, Math.abs(gx - casterX), 3);
      }
    }

    // 3 colossal criss-crossing crescent blade waves!
    const slashes = [
      { cx: targetCenterX - 18, cy: 146, angle: -0.45, delay: 0.12 },
      { cx: targetCenterX + 16, cy: 162, angle: 0.48, delay: 0.24 },
      { cx: targetCenterX, cy: 152, angle: -0.12, delay: 0.36 },
    ];
    for (let s = 0; s < slashes.length; s++) {
      const sl = slashes[s];
      const sp = Math.max(0, Math.min(1, (prog - sl.delay) / 0.48));
      if (sp <= 0) continue;
      const sAlpha = Math.max(0, (1 - Math.pow(sp, 2)) * alpha);
      const halfSpan = Math.round(45 + sp * 78);

      ctx.save();
      ctx.globalAlpha = sAlpha;
      ctx.translate(sl.cx, sl.cy);
      ctx.rotate(sl.angle * dir);
      // Outer fiery crescent aura
      ctx.fillStyle = pal.deep;
      ctx.fillRect(-halfSpan, -9, halfSpan * 2, 18);
      ctx.fillStyle = pal.main;
      ctx.fillRect(-halfSpan + 6, -6, (halfSpan - 6) * 2, 12);
      ctx.fillStyle = pal.bright;
      ctx.fillRect(-halfSpan + 12, -3, (halfSpan - 12) * 2, 6);
      ctx.fillStyle = pal.core;
      ctx.fillRect(-halfSpan + 16, -1, (halfSpan - 16) * 2, 3);
      ctx.restore();
    }

    // Crisp HD-2D impact shockwave ring + jagged pixel lightning arcs & flying sparks (no blocky solid pillar!)
    if (prog > 0.22) {
      const lp = Math.min(1, (prog - 0.22) / 0.65);
      const lAlpha = Math.max(0, (1 - lp * 0.85) * alpha);
      const shockR = Math.round(20 + lp * 78);
      ctx.globalAlpha = lAlpha * 0.9;
      ctx.strokeStyle = pal.bright;
      ctx.lineWidth = Math.max(2, 4 * (1 - lp * 0.5));
      ctx.beginPath();
      ctx.ellipse(targetCenterX, 182, shockR, Math.round(shockR * 0.34), 0, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = pal.core;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.ellipse(targetCenterX, 182, Math.round(shockR * 0.68), Math.round(shockR * 0.22), 0, 0, Math.PI * 2);
      ctx.stroke();

      // Crisp stepped pixel lightning crackle arcing downward
      ctx.globalAlpha = lAlpha;
      for (let ly = 36; ly < 192; ly += 14) {
        const zig = ((Math.floor(ly / 14 + prog * 18) % 3) - 1) * 14;
        ctx.fillStyle = pal.main;
        ctx.fillRect(targetCenterX + zig - 3, ly, 6, 12);
        ctx.fillStyle = pal.core;
        ctx.fillRect(targetCenterX + zig - 1, ly + 1, 2, 10);
      }

      // Flying pixel debris & sparks
      for (let d = 0; d < 16; d++) {
        const ang = (d / 16) * Math.PI * 2;
        const dist = 16 + lp * 96;
        const dx = Math.round(targetCenterX + Math.cos(ang) * dist);
        const dy = Math.round(176 + Math.sin(ang) * dist * 0.6 - lp * 28);
        ctx.fillStyle = d % 3 === 0 ? pal.core : d % 2 === 0 ? pal.bright : pal.main;
        ctx.fillRect(dx - 3, dy - 3, 6, 6);
      }
    }
  } else if (vfxType === 'aegis_sanctuary') {
    // 4. AEGIS SANCTUARY: Expanding geometric golden hex/octagon shield dome over caster's allies (+HP shimmer)
    //    + twin vertical heavenly judgment beams blasting enemy lines!
    const domeR = Math.round(42 + Math.min(1, prog * 1.6) * 76);
    const domeCx = allyCenterX;
    const domeCy = 166;

    // Translucent radiant sanctuary dome fill
    ctx.globalAlpha = alpha * 0.42;
    const g = ctx.createRadialGradient(domeCx, domeCy, 8, domeCx, domeCy, domeR);
    g.addColorStop(0, pal.bright);
    g.addColorStop(0.55, isAlly ? '#3b82f6' : '#dc2626');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(domeCx, domeCy, domeR, 0, Math.PI * 2);
    ctx.fill();

    // Geometric pixel octagon shield frame + inner hex lattice!
    ctx.globalAlpha = alpha * 0.92;
    ctx.strokeStyle = pal.bright;
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    for (let v = 0; v <= 8; v++) {
      const a = (v / 8) * Math.PI * 2 + prog * 0.6;
      const vx = Math.round(domeCx + Math.cos(a) * domeR);
      const vy = Math.round(domeCy + Math.sin(a) * domeR * 0.72);
      if (v === 0) ctx.moveTo(vx, vy);
      else ctx.lineTo(vx, vy);
    }
    ctx.stroke();

    ctx.strokeStyle = pal.core;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    for (let v = 0; v <= 6; v++) {
      const a = (v / 6) * Math.PI * 2 - prog * 0.9;
      const vx = Math.round(domeCx + Math.cos(a) * domeR * 0.66);
      const vy = Math.round(domeCy + Math.sin(a) * domeR * 0.48);
      if (v === 0) ctx.moveTo(vx, vy);
      else ctx.lineTo(vx, vy);
    }
    ctx.stroke();

    // Floating +HP healing shimmer pixel crosses over allies
    for (let i = 0; i < 8; i++) {
      const hx = Math.round(domeCx - 64 + i * 18);
      const hy = Math.round(186 - prog * 68 - (i % 3) * 16);
      ctx.fillStyle = isAlly ? '#4ade80' : '#fde047';
      ctx.fillRect(hx - 2, hy - 6, 4, 12);
      ctx.fillRect(hx - 6, hy - 2, 12, 4);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(hx - 1, hy - 1, 2, 2);
    }

    // Refined HD-2D radiant shockwave & falling pixel star-lances striking enemy ranks (zero chunky vertical bars!)
    const lanceOffsets = [-42, 0, 42];
    for (let li = 0; li < lanceOffsets.length; li++) {
      const bx = targetCenterX + lanceOffsets[li];
      const lp = Math.max(0, Math.min(1, (prog - li * 0.06) / 0.78));
      if (lp <= 0) continue;
      const tipY = Math.round(48 + Math.min(1, lp * 2.2) * 142);
      const streakH = Math.round(44 * (1 - lp * 0.45));

      ctx.globalAlpha = alpha * (1 - lp * 0.45);
      // Thin crisp pixel spear streak
      ctx.fillStyle = pal.main;
      ctx.fillRect(bx - 3, Math.max(24, tipY - streakH), 6, streakH);
      ctx.fillStyle = pal.bright;
      ctx.fillRect(bx - 2, Math.max(24, tipY - streakH + 4), 4, Math.max(8, streakH - 4));
      ctx.fillStyle = pal.core;
      ctx.fillRect(bx - 1, Math.max(24, tipY - streakH + 8), 2, Math.max(6, streakH - 8));

      // Expanding crisp impact shockwave ellipse + pixel sparks on touchdown
      if (lp > 0.35) {
        const ip = (lp - 0.35) / 0.65;
        const ringR = Math.round(14 + ip * 44);
        ctx.globalAlpha = alpha * (1 - ip * 0.85);
        ctx.strokeStyle = ip < 0.35 ? pal.core : pal.bright;
        ctx.lineWidth = Math.max(1.5, 3.2 * (1 - ip));
        ctx.beginPath();
        ctx.ellipse(bx, 186, ringR, Math.round(ringR * 0.34), 0, 0, Math.PI * 2);
        ctx.stroke();

        // Crisp 4-point pixel burst sparks
        for (let k = 0; k < 4; k++) {
          const ang = k * (Math.PI * 0.5) + ip * 1.4;
          const sx = Math.round(bx + Math.cos(ang) * (10 + ip * 28));
          const sy = Math.round(182 - ip * 32 + Math.sin(ang) * 10);
          ctx.fillStyle = k % 2 === 0 ? pal.core : pal.bright;
          ctx.fillRect(sx - 2, sy - 2, 4, 4);
        }
      }
    }
  } else {
    // 5. ARCANE NOVA: Spinning luminous pixel rune circles under enemy troops
    //    erupting into 5 rising arcane fire/starlight pillars and swirling vortex sparks!
    const runeCol = isAlly ? '#22d3ee' : '#f97316';
    const runeCore = isAlly ? '#e0f2fe' : '#fef08a';
    const runeDeep = isAlly ? '#1d4ed8' : '#b91c1c';

    // Master spinning rune circle under enemy army
    ctx.globalAlpha = alpha;
    const mainR = Math.round(48 + Math.min(1, prog * 1.8) * 58);
    ctx.fillStyle = isAlly ? 'rgba(34, 211, 238, 0.22)' : 'rgba(239, 68, 68, 0.26)';
    ctx.beginPath();
    ctx.ellipse(targetCenterX, 182, mainR, Math.round(mainR * 0.34), 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = runeCol;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.ellipse(targetCenterX, 182, mainR, Math.round(mainR * 0.34), 0, 0, Math.PI * 2);
    ctx.stroke();

    // 5 crisp rising starlight rune sparks & thin translucent threads (zero chunky vertical blocks!)
    const pillars = [-64, -32, 0, 32, 64];
    for (let i = 0; i < pillars.length; i++) {
      const px = targetCenterX + pillars[i];
      const py = 186 - Math.abs(pillars[i]) * 0.16;
      const pDelay = Math.abs(i - 2) * 0.06;
      const pp = Math.max(0, Math.min(1, (prog - pDelay) / 0.72));
      if (pp <= 0) continue;

      const pH = Math.round(Math.sin(Math.min(1, pp * 1.4) * Math.PI * 0.5) * 112);
      ctx.globalAlpha = alpha * (1 - pp * 0.5) * 0.75;
      ctx.fillStyle = runeDeep;
      ctx.fillRect(px - 3, py - pH, 6, pH);
      ctx.fillStyle = runeCol;
      ctx.fillRect(px - 2, py - pH, 4, pH);
      ctx.fillStyle = runeCore;
      ctx.fillRect(px - 1, py - pH, 2, pH);
      // Base pixel star glyph
      ctx.globalAlpha = alpha * (1 - pp * 0.35);
      ctx.fillStyle = runeCore;
      ctx.fillRect(px - 6, py - 2, 12, 4);
      ctx.fillRect(px - 2, py - 6, 4, 12);
    }

    // Swirling vortex sparks rising skyward
    for (let s = 0; s < 18; s++) {
      const ang = prog * 11 + (s * Math.PI * 2) / 18;
      const r = 18 + (s % 5) * 18;
      const sx = Math.round(targetCenterX + Math.cos(ang) * r);
      const sy = Math.round(190 - ((prog * 1.5 + s * 0.08) % 1) * 170);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = s % 2 === 0 ? runeCore : runeCol;
      ctx.fillRect(sx - 2, sy - 2, 4, 4);
    }
  }

  ctx.restore();
}

// ============================================================================
// HUD Pills, Tactical Alert Banners & Octopath Diagonal Cut-In Banners
// ============================================================================

function drawBattleHudPills(
  ctx: CanvasRenderingContext2D,
  battle: LiveBattleState,
  lang: Lang
): void {
  ctx.save();
  ctx.imageSmoothingEnabled = false;

  // Top-left Wave / Great Empire Badge
  const waveTxt = battle.isGreatEmpire
    ? `★ ${tr('war.great_empire_tag', undefined, lang)} · ${battle.wave === 2 ? 'II' : 'I'}`
    : battle.wave === 2
    ? tr('war.wave_2', undefined, lang)
    : tr('war.wave_1', undefined, lang);
  ctx.font = '900 9.5px Inter, -apple-system, sans-serif';
  const ww = Math.round(ctx.measureText(waveTxt).width + 16);
  ctx.fillStyle = '#1a120a';
  ctx.fillRect(10, 8, ww, 18);
  ctx.fillStyle = battle.isGreatEmpire ? '#fde047' : battle.wave === 2 ? '#ef4444' : '#d97706';
  ctx.fillRect(11, 9, ww - 2, 1);
  ctx.fillRect(11, 24, ww - 2, 1);
  ctx.fillStyle = battle.isGreatEmpire ? '#5c1116' : battle.wave === 2 ? '#450a0a' : '#1e1b2e';
  ctx.fillRect(11, 10, ww - 2, 14);
  ctx.fillStyle = battle.isGreatEmpire ? '#fef08a' : battle.wave === 2 ? '#fecaca' : '#fef08a';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(waveTxt, 18, 17.5);

  // Top-right Live Formation Counter Badge
  const cTxt =
    battle.counterState === 'advantage'
      ? tr('war.counter_win', { pct: 35 }, lang)
      : battle.counterState === 'disadvantage'
      ? tr('war.counter_lose', undefined, lang)
      : tr('war.counter_even', undefined, lang);
  const cw = Math.round(ctx.measureText(cTxt).width + 16);
  const cx = DIORAMA_BATTLE_W - 10 - cw;
  ctx.fillStyle = '#1a120a';
  ctx.fillRect(cx, 8, cw, 18);
  ctx.fillStyle =
    battle.counterState === 'advantage'
      ? '#eab308'
      : battle.counterState === 'disadvantage'
      ? '#ef4444'
      : '#64748b';
  ctx.fillRect(cx + 1, 9, cw - 2, 1);
  ctx.fillRect(cx + 1, 24, cw - 2, 1);
  ctx.fillStyle =
    battle.counterState === 'advantage'
      ? '#14532d'
      : battle.counterState === 'disadvantage'
      ? '#450a0a'
      : '#1e293b';
  ctx.fillRect(cx + 1, 10, cw - 2, 14);
  ctx.fillStyle =
    battle.counterState === 'advantage'
      ? '#fef08a'
      : battle.counterState === 'disadvantage'
      ? '#fecaca'
      : '#e2e8f0';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(cTxt, cx + cw * 0.5, 17.5);

  ctx.restore();
}

function drawTacticalAlertBanner(
  ctx: CanvasRenderingContext2D,
  text: string,
  tone: 'gold' | 'crimson' | 'cyan',
  timer: number
): void {
  const alpha = Math.min(1, timer * 3);
  ctx.save();
  ctx.imageSmoothingEnabled = false;
  ctx.globalAlpha = alpha;
  ctx.font = '900 11.5px Inter, -apple-system, sans-serif';
  const tw = Math.min(DIORAMA_BATTLE_W - 32, Math.round(ctx.measureText(text).width + 28));
  const bx = Math.round((DIORAMA_BATTLE_W - tw) * 0.5);
  const by = 34;
  const bh = 26;

  const rim = tone === 'gold' ? '#fde047' : tone === 'crimson' ? '#f87171' : '#38bdf8';
  const fill = tone === 'gold' ? '#422006' : tone === 'crimson' ? '#450a0a' : '#0c2340';

  ctx.fillStyle = '#120a06';
  ctx.fillRect(bx - 2, by - 2, tw + 4, bh + 4);
  ctx.fillStyle = rim;
  ctx.fillRect(bx, by, tw, bh);
  ctx.fillStyle = fill;
  ctx.fillRect(bx + 2, by + 2, tw - 4, bh - 4);

  ctx.fillStyle = '#fffbeb';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, DIORAMA_BATTLE_W * 0.5, by + bh * 0.5 + 0.5);
  ctx.restore();
}

/** Octopath-Style Golden Diagonal Cut-In Banner for Allied SS Eternal Spirit Ultimate! */
function drawHeroUltimateCutinBanner(
  ctx: CanvasRenderingContext2D,
  battle: LiveBattleState,
  frontX: number,
  spiritPortraitImg: HTMLImageElement | HTMLCanvasElement | null,
  comboPortraitImg: HTMLImageElement | HTMLCanvasElement | null,
  lang: Lang
): void {
  if (!battle.activeSpiritCard) return;
  const w = DIORAMA_BATTLE_W;
  const prog = Math.max(0, Math.min(1, 1 - battle.skillCutinTimer / 1.85));
  const alpha = Math.max(0, 1 - Math.pow(prog, 2.3));
  const slideIn = Math.min(1, prog / 0.14);
  const cutY = 30;
  const heroName = t(battle.activeSpiritCard.name, lang);
  const skillName = battle.activeSpiritCard.activeSkill
    ? t(battle.activeSpiritCard.activeSkill.name, lang)
    : tr('war.ult_fired', undefined, lang);
  const hasCombo = Boolean(battle.comboPartnerCard && battle.comboBondName);

  ctx.save();
  ctx.imageSmoothingEnabled = false;
  ctx.globalAlpha = Math.min(1, alpha * 1.45);
  const barW = Math.round(w * slideIn);

  // Diagonal Octopath slanted golden banner ribbon
  const barG = ctx.createLinearGradient(0, cutY, w, cutY);
  barG.addColorStop(
    0,
    battle.lastSkillWasPerfect
      ? 'rgba(202, 138, 4, 0.97)'
      : hasCombo
      ? 'rgba(180, 83, 9, 0.97)'
      : 'rgba(146, 64, 14, 0.96)'
  );
  barG.addColorStop(0.62, 'rgba(24, 18, 12, 0.94)');
  barG.addColorStop(1, 'rgba(24, 18, 12, 0)');
  ctx.fillStyle = barG;
  ctx.beginPath();
  ctx.moveTo(0, cutY);
  ctx.lineTo(barW, cutY);
  ctx.lineTo(Math.max(0, barW - 24), cutY + 58);
  ctx.lineTo(0, cutY + 58);
  ctx.closePath();
  ctx.fill();

  // Horizontal golden speed lines inside cut-in
  for (let i = 0; i < 6; i++) {
    const lx = Math.round(((prog * 420 + i * 87) % Math.max(40, barW - 20)));
    ctx.fillStyle = 'rgba(254, 240, 138, 0.35)';
    ctx.fillRect(lx, cutY + 8 + i * 8, 46, 2);
  }

  ctx.fillStyle = '#1c1208';
  ctx.fillRect(0, cutY - 2, barW, 2);
  ctx.fillRect(0, cutY + 58, Math.max(0, barW - 22), 2);
  ctx.fillStyle = '#fde047';
  ctx.fillRect(0, cutY, barW, 2);
  ctx.fillRect(0, cutY + 56, Math.max(0, barW - 22), 2);

  let textStartX = 72;
  if (isDrawableImage(spiritPortraitImg)) {
    const px = Math.round(-46 + slideIn * 58);
    ctx.fillStyle = '#1c1208';
    ctx.fillRect(px - 2, cutY + 2, 52, 54);
    ctx.fillStyle = '#fde047';
    ctx.fillRect(px - 1, cutY + 3, 50, 52);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(spiritPortraitImg, px + 1, cutY + 5, 46, 48);
  }
  if (hasCombo && isDrawableImage(comboPortraitImg)) {
    const px2 = Math.round(-46 + slideIn * 114);
    ctx.fillStyle = '#1c1208';
    ctx.fillRect(px2 - 2, cutY + 6, 44, 46);
    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(px2 - 1, cutY + 7, 42, 44);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(comboPortraitImg, px2 + 1, cutY + 9, 38, 40);
    textStartX = 122;
  }

  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#fef08a';
  ctx.font = '900 13.5px Inter, -apple-system, sans-serif';
  const titleBadge = battle.lastSkillWasPerfect
    ? tr('war.perfect_counter_tag', undefined, lang)
    : hasCombo && battle.comboBondName
    ? `✦ ${t(battle.comboBondName, lang)} (+${Math.round((battle.comboBonusPct ?? 0.3) * 100)}%)`
    : tr('war.ult_fired', undefined, lang);
  ctx.fillText(`✦ ${heroName} · ${titleBadge}`, textStartX, cutY + 21);

  ctx.fillStyle = '#ffffff';
  ctx.font = '800 12px Inter, -apple-system, sans-serif';
  ctx.fillText(
    hasCombo && battle.comboPartnerCard
      ? `${skillName}  ×  ${t(battle.comboPartnerCard.name, lang)}`
      : skillName,
    textStartX,
    cutY + 42
  );
  ctx.restore();

  // Giant Impact Damage & Heal Callouts
  ctx.save();
  ctx.globalAlpha = Math.min(1, alpha * 1.4);
  ctx.textAlign = 'center';
  if (battle.skillDamageDealt > 0) {
    const dy = Math.round(122 - prog * 34);
    ctx.font = `900 ${battle.lastSkillWasPerfect ? 26 : 22}px Inter, -apple-system, sans-serif`;
    ctx.fillStyle = '#290707';
    ctx.fillText(`-${battle.skillDamageDealt}!`, frontX + 64, dy + 2);
    ctx.fillStyle = battle.lastSkillWasPerfect ? '#fef08a' : '#fde047';
    ctx.fillText(`-${battle.skillDamageDealt}!`, frontX + 62, dy);
  }
  if (battle.skillHealDone > 0) {
    const hy = Math.round(128 - prog * 28);
    ctx.font = '900 18px Inter, -apple-system, sans-serif';
    ctx.fillStyle = '#052e16';
    ctx.fillText(`+${battle.skillHealDone}`, frontX - 68, hy + 2);
    ctx.fillStyle = '#4ade80';
    ctx.fillText(`+${battle.skillHealDone}`, frontX - 70, hy);
  }
  ctx.restore();
}

/** Octopath-Style Crimson Diagonal Cut-In Banner for Great Empire Enemy General Ultimate! */
function drawEnemyUltimateCutinBanner(
  ctx: CanvasRenderingContext2D,
  battle: LiveBattleState,
  frontX: number,
  enemyPortraitImg: HTMLImageElement | HTMLCanvasElement | null,
  lang: Lang
): void {
  const w = DIORAMA_BATTLE_W;
  const prog = Math.max(0, Math.min(1, 1 - battle.enemyUltFxTimer / 1.6));
  const alpha = Math.max(0, 1 - Math.pow(prog, 2.3));
  const slideIn = Math.min(1, prog / 0.14);
  const cutY = 30;
  const genName = battle.rival.enemyGeneralName
    ? t(battle.rival.enemyGeneralName, lang)
    : t(battle.rival.name, lang);
  const skillName = battle.rival.enemySkillName
    ? t(battle.rival.enemySkillName, lang)
    : tr('war.enemy_ult_fired', undefined, lang);

  ctx.save();
  ctx.imageSmoothingEnabled = false;
  ctx.globalAlpha = Math.min(1, alpha * 1.45);
  const barW = Math.round(w * slideIn);
  const startX = w - barW;

  const barG = ctx.createLinearGradient(w, cutY, 0, cutY);
  barG.addColorStop(0, 'rgba(153, 27, 27, 0.97)');
  barG.addColorStop(0.62, 'rgba(28, 10, 14, 0.94)');
  barG.addColorStop(1, 'rgba(28, 10, 14, 0)');
  ctx.fillStyle = barG;
  ctx.beginPath();
  ctx.moveTo(w, cutY);
  ctx.lineTo(startX, cutY);
  ctx.lineTo(Math.min(w, startX + 24), cutY + 58);
  ctx.lineTo(w, cutY + 58);
  ctx.closePath();
  ctx.fill();

  for (let i = 0; i < 6; i++) {
    const lx = Math.round(w - ((prog * 420 + i * 87) % Math.max(40, barW - 20)) - 46);
    ctx.fillStyle = 'rgba(252, 165, 165, 0.35)';
    ctx.fillRect(lx, cutY + 8 + i * 8, 46, 2);
  }

  ctx.fillStyle = '#1c070a';
  ctx.fillRect(startX, cutY - 2, barW, 2);
  ctx.fillRect(Math.min(w, startX + 22), cutY + 58, Math.max(0, barW - 22), 2);
  ctx.fillStyle = '#f87171';
  ctx.fillRect(startX, cutY, barW, 2);
  ctx.fillRect(Math.min(w, startX + 22), cutY + 56, Math.max(0, barW - 22), 2);

  if (isDrawableImage(enemyPortraitImg)) {
    const px = Math.round(w - slideIn * 58);
    ctx.fillStyle = '#1c070a';
    ctx.fillRect(px - 2, cutY + 2, 52, 54);
    ctx.fillStyle = '#f59e0b';
    ctx.fillRect(px - 1, cutY + 3, 50, 52);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(enemyPortraitImg, px + 1, cutY + 5, 46, 48);
  }

  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#fca5a5';
  ctx.font = '900 14px Inter, -apple-system, sans-serif';
  ctx.fillText(`★ ${genName} · ${tr('war.enemy_ult_fired', undefined, lang)}`, w - 72, cutY + 21);

  ctx.fillStyle = '#fef08a';
  ctx.font = '800 12px Inter, -apple-system, sans-serif';
  ctx.fillText(skillName, w - 72, cutY + 42);
  ctx.restore();

  if (battle.enemyUltDamageDealt > 0) {
    ctx.save();
    ctx.globalAlpha = Math.min(1, alpha * 1.4);
    ctx.textAlign = 'center';
    const dy = Math.round(122 - prog * 34);
    ctx.font = '900 24px Inter, -apple-system, sans-serif';
    ctx.fillStyle = '#1c070a';
    ctx.fillText(`-${battle.enemyUltDamageDealt}!`, frontX - 62, dy + 2);
    ctx.fillStyle = '#f87171';
    ctx.fillText(`-${battle.enemyUltDamageDealt}!`, frontX - 64, dy);
    ctx.restore();
  }
}
