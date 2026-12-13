import { create2DCanvas, get2DContext, isDrawableImage } from './canvas2d';
import { SkillVfxType } from './types';
import { WarPixelSpriteMap } from './warMapRenderer';

/**
 * Chronicle Polis — Articulated 2D Skeletal Rig & Blender 3D VFX Spritesheet Engine
 *
 * Replaces rigid static battle stamps with:
 *  1. 4-Frame Nano Banana HD-2D combat action strips for Shield, Cavalry, Archer, and Boss units
 *     (real spear thrusts, 4-beat warhorse gallops, bowstring draw/release, overhead greatsword cleaves).
 *  2. Multi-Joint Articulated Hero Puppet System for ALL 500 modular historical generals:
 *     decomposes modular portrait upper-body + attaches articulated Nano Banana weapon, shield,
 *     gauntlet arm, striding armored legs, and spring-physics flowing capes with motion afterimages.
 *  3. 8-Frame Headless Blender 3D-to-HD-2D Volumetric VFX Strip Player (`vfx_slash_arc`,
 *     `vfx_meteor_impact`, `vfx_arcane_nova`, `vfx_aegis_shield`, `vfx_arrow_storm`,
 *     `vfx_hit_clash`, `vfx_golden_aura`).
 */

export type UnitAnimKind = 'shield' | 'cavalry' | 'archer' | 'boss';

export type BlenderVfxKey =
  | 'vfx_slash_arc'
  | 'vfx_meteor_impact'
  | 'vfx_arcane_nova'
  | 'vfx_aegis_shield'
  | 'vfx_arrow_storm'
  | 'vfx_hit_clash'
  | 'vfx_golden_aura'
  | 'vfx_realm_sunbeams'
  | 'vfx_realm_water'
  | 'vfx_realm_border_spark';

export type HeroWeaponKind = 'sword' | 'halberd' | 'bow' | 'staff';
export type HeroCapeKind = 'gold' | 'crimson' | 'azure';

interface RigCellCoord {
  col: number;
  row: number;
  pivotX: number; // 0..1 within 64x64 cell
  pivotY: number;
}

const RIG_CELL_SIZE = 64;

const RIG_PARTS: Record<
  | 'weapon_sword'
  | 'weapon_halberd'
  | 'weapon_bow'
  | 'weapon_staff'
  | 'shield_kite'
  | 'cape_gold'
  | 'cape_crimson'
  | 'cape_azure'
  | 'arm_right'
  | 'arm_left'
  | 'leg_left'
  | 'leg_right',
  RigCellCoord
> = {
  weapon_sword: { col: 0, row: 0, pivotX: 0.22, pivotY: 0.72 },
  weapon_halberd: { col: 1, row: 0, pivotX: 0.36, pivotY: 0.62 },
  weapon_bow: { col: 2, row: 0, pivotX: 0.56, pivotY: 0.52 },
  weapon_staff: { col: 3, row: 0, pivotX: 0.26, pivotY: 0.76 },
  shield_kite: { col: 0, row: 1, pivotX: 0.45, pivotY: 0.48 },
  cape_gold: { col: 1, row: 1, pivotX: 0.78, pivotY: 0.24 },
  cape_crimson: { col: 2, row: 1, pivotX: 0.78, pivotY: 0.24 },
  cape_azure: { col: 3, row: 1, pivotX: 0.78, pivotY: 0.24 },
  arm_right: { col: 0, row: 2, pivotX: 0.26, pivotY: 0.54 },
  arm_left: { col: 1, row: 2, pivotX: 0.36, pivotY: 0.26 },
  leg_left: { col: 2, row: 2, pivotX: 0.52, pivotY: 0.16 },
  leg_right: { col: 3, row: 2, pivotX: 0.46, pivotY: 0.16 },
};

const enemyStripCache = new WeakMap<HTMLImageElement | HTMLCanvasElement, HTMLCanvasElement>();
const upperTorsoCache = new WeakMap<HTMLImageElement | HTMLCanvasElement, HTMLCanvasElement>();

/**
 * Generates a crimson-gold faction-shifted copy of a 4-frame ally unit animation strip for enemy squads.
 */
function getEnemyTintedStrip(
  src: HTMLImageElement | HTMLCanvasElement
): HTMLImageElement | HTMLCanvasElement {
  const cached = enemyStripCache.get(src);
  if (cached) return cached;
  try {
    const sw = (src as HTMLImageElement).naturalWidth || src.width || 0;
    const sh = (src as HTMLImageElement).naturalHeight || src.height || 0;
    if (sw <= 0 || sh <= 0) return src;
    const off = create2DCanvas(sw, sh, true);
    const octx = get2DContext(off, true);
    octx.imageSmoothingEnabled = false;
    octx.drawImage(src, 0, 0, sw, sh);
    const imgData = octx.getImageData(0, 0, sw, sh);
    const d = imgData.data;
    for (let i = 0; i < d.length; i += 4) {
      if (d[i + 3] < 24) continue;
      const r = d[i];
      const g = d[i + 1];
      const b = d[i + 2];
      // Shift blue/emerald/gold ally highlights toward menacing crimson-iron enemy faction palette
      if (g > r + 14 && g > b + 8) {
        // Archer emerald tunic -> dark crimson war cloak
        d[i] = Math.min(255, Math.round(g * 1.05 + 18));
        d[i + 1] = Math.round(r * 0.46);
        d[i + 2] = Math.round(b * 0.55 + 12);
      } else if (b > r + 12 && b > 52) {
        d[i] = Math.min(255, Math.round(b * 0.96 + 24));
        d[i + 1] = Math.round(g * 0.42);
        d[i + 2] = Math.round(r * 0.62 + 12);
      } else if (r > 130 && g > 110 && b > 95 && Math.abs(r - b) < 35) {
        // Silver armor -> darker gunmetal iron
        d[i] = Math.round(r * 0.84 + 14);
        d[i + 1] = Math.round(g * 0.72);
        d[i + 2] = Math.round(b * 0.76);
      }
    }
    octx.putImageData(imgData, 0, 0);
    enemyStripCache.set(src, off);
    return off;
  } catch {
    return src;
  }
}

/**
 * Extracts the upper 74% (head + torso + pauldrons) of a modular hero full-body sprite
 * with a clean tapered waist cut so articulated Nano Banana armored legs animate cleanly beneath!
 */
function getUpperBodySlice(
  src: HTMLImageElement | HTMLCanvasElement
): HTMLCanvasElement | null {
  const cached = upperTorsoCache.get(src);
  if (cached) return cached;
  try {
    const sw = (src as HTMLImageElement).naturalWidth || src.width || 0;
    const sh = (src as HTMLImageElement).naturalHeight || src.height || 0;
    if (sw <= 0 || sh <= 0) return null;
    const cutY = Math.round(sh * 0.74);
    const off = create2DCanvas(sw, cutY);
    const octx = get2DContext(off);
    octx.imageSmoothingEnabled = false;
    octx.drawImage(src, 0, 0, sw, cutY, 0, 0, sw, cutY);
    upperTorsoCache.set(src, off);
    return off;
  } catch {
    return null;
  }
}

export function resolveUnitAnimStrip(
  kind: UnitAnimKind,
  isAlly: boolean,
  pixelSprites?: WarPixelSpriteMap
): HTMLImageElement | HTMLCanvasElement | null {
  if (!pixelSprites) return null;
  const key =
    kind === 'shield'
      ? 'pixel_unit_shield_anim'
      : kind === 'cavalry'
      ? 'pixel_unit_cavalry_anim'
      : kind === 'archer'
      ? 'pixel_unit_archer_anim'
      : 'pixel_unit_boss_anim';
  const raw = pixelSprites[key];
  if (!isDrawableImage(raw)) return null;
  if (!isAlly && kind !== 'boss') {
    return getEnemyTintedStrip(raw);
  }
  return raw;
}

/**
 * Draws a crisp 4-frame animated pixel soldier (Phalanx / Cavalry / Archer / Boss)
 * with frame-synced squash/stretch, stride bounce, lunge, and dust puffs!
 */
export function drawAnimatedSquadUnit(
  ctx: CanvasRenderingContext2D,
  opts: {
    kind: UnitAnimKind;
    strip: HTMLImageElement | HTMLCanvasElement;
    x: number;
    y: number;
    isAlly: boolean;
    isCommander: boolean;
    size: number;
    counterGlow: boolean;
    timeSec: number;
    phaseOffset: number;
    finished: boolean;
    stunned: boolean;
  }
): void {
  const {
    kind,
    strip,
    x,
    y,
    isAlly,
    isCommander,
    size,
    counterGlow,
    timeSec,
    phaseOffset,
    finished,
    stunned,
  } = opts;

  const stripW = (strip as HTMLImageElement).naturalWidth || strip.width || 320;
  const stripH = (strip as HTMLImageElement).naturalHeight || strip.height || 80;
  const frameCount = 4;
  const fw = Math.floor(stripW / frameCount);
  const fh = stripH;

  // Pick dynamic action cadence per unit type (Cavalry gallops fast; Archer draws & releases; Shield thrusts & braces!)
  let frameIdx = 0;
  let extraBobY = 0;
  let extraLungeX = 0;
  let scaleX = 1;
  let scaleY = 1;

  if (!finished && !stunned) {
    if (kind === 'cavalry') {
      const cyc = (timeSec * 6.8 + phaseOffset) % 4;
      frameIdx = Math.floor(cyc);
      extraBobY = frameIdx === 2 ? -3 : frameIdx === 1 ? -1 : 0;
      extraLungeX = frameIdx === 2 ? 4 : 0;
    } else if (kind === 'archer') {
      const cyc = (timeSec * 3.1 + phaseOffset) % 4;
      frameIdx = Math.floor(cyc);
      extraLungeX = frameIdx === 3 ? -2 : frameIdx === 2 ? 1 : 0;
    } else if (kind === 'boss') {
      const cyc = (timeSec * 3.4 + phaseOffset) % 4;
      frameIdx = Math.floor(cyc);
      extraLungeX = frameIdx === 2 ? 6 : frameIdx === 1 ? -3 : 0;
      extraBobY = frameIdx === 2 ? -2 : 0;
    } else {
      // Phalanx shieldbearer: Guard -> Windup -> Spear Thrust -> Shield Brace
      const cyc = (timeSec * 3.8 + phaseOffset) % 4;
      frameIdx = Math.floor(cyc);
      extraLungeX = frameIdx === 2 ? 5 : frameIdx === 3 ? -1 : 0;
      scaleX = frameIdx === 2 ? 1.05 : 1;
      scaleY = frameIdx === 2 ? 0.96 : 1;
    }
  } else if (finished && isAlly) {
    // Celebratory victory pose
    frameIdx = Math.floor(timeSec * 3.2 + phaseOffset) % 2 === 0 ? 0 : 3;
    extraBobY = frameIdx === 3 ? -3 : 0;
  }

  const dir = isAlly ? 1 : -1;
  const drawSize = kind === 'cavalry' ? Math.round(size * 1.18) : size;

  ctx.save();
  ctx.imageSmoothingEnabled = false;
  ctx.translate(x + dir * extraLungeX, y);

  // Ground shadow
  const sw = Math.round(drawSize * (kind === 'cavalry' ? 0.68 : 0.56));
  ctx.fillStyle = 'rgba(18, 12, 8, 0.48)';
  ctx.fillRect(-Math.round(sw * 0.5), 4, sw, 6);

  // Hoof / footstep pixel dust puff on dynamic stride frames
  if (!finished && !stunned && (frameIdx === 2 || (kind === 'cavalry' && frameIdx === 3))) {
    ctx.fillStyle = 'rgba(232, 206, 158, 0.55)';
    ctx.fillRect(-dir * Math.round(drawSize * 0.34), 2, 6, 4);
    ctx.fillRect(-dir * Math.round(drawSize * 0.44), -1, 4, 4);
  }

  if (isCommander || counterGlow) {
    const auraCol = counterGlow ? '#fde047' : '#60a5fa';
    const aw = Math.round(drawSize * 0.72);
    ctx.fillStyle = auraCol;
    ctx.fillRect(-Math.round(aw * 0.5), 7, aw, 2);
  }

  ctx.save();
  ctx.translate(0, extraBobY);
  ctx.scale(dir * scaleX, scaleY);
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(
    strip,
    frameIdx * fw,
    0,
    fw,
    fh,
    -Math.round(drawSize * 0.5),
    -drawSize + 10,
    drawSize,
    drawSize
  );
  ctx.restore();

  ctx.restore();
}

/**
 * Draws a single articulated joint sprite from `hero_rig_parts.png` anchored at its bone pivot.
 */
function drawRigPart(
  ctx: CanvasRenderingContext2D,
  atlas: HTMLImageElement,
  partKey: keyof typeof RIG_PARTS,
  x: number,
  y: number,
  drawSize: number,
  rotRad: number,
  scaleX = 1,
  scaleY = 1
): void {
  const cell = RIG_PARTS[partKey];
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rotRad);
  ctx.scale(scaleX, scaleY);
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(
    atlas,
    cell.col * RIG_CELL_SIZE,
    cell.row * RIG_CELL_SIZE,
    RIG_CELL_SIZE,
    RIG_CELL_SIZE,
    -Math.round(drawSize * cell.pivotX),
    -Math.round(drawSize * cell.pivotY),
    drawSize,
    drawSize
  );
  ctx.restore();
}

export function resolveHeroWeaponKind(vfxType: SkillVfxType): HeroWeaponKind {
  if (vfxType === 'arrow_tempest') return 'bow';
  if (vfxType === 'arcane_nova') return 'staff';
  if (vfxType === 'meteor_barrage') return 'halberd';
  return 'sword';
}

export interface ArticulatedHeroOpts {
  fullBodySprite: HTMLImageElement | HTMLCanvasElement;
  rigAtlas: HTMLImageElement | null;
  x: number;
  y: number;
  drawW: number;
  drawH: number;
  dir: 1 | -1;
  isAlly: boolean;
  isGreatEmpire: boolean;
  vfxType: SkillVfxType;
  timeSec: number;
  phaseOffset: number;
  lungeX: number;
  leanRad: number;
  scaleX: number;
  scaleY: number;
  attackSwingProg: number;
  castingUlt: boolean;
  stunned: boolean;
  hitFlash: boolean;
  finished: boolean;
}

/**
 * Renders ANY of the 500 modular historical generals as a real multi-joint articulated 2D skeletal puppet:
 *   Back Cape (spring wave) -> Back Striding Leg -> Front Striding Leg -> Modular Hero Upper Body & Head ->
 *   Optional Dragon Kite Shield -> Articulated Gauntlet Arm + Class Weapon (with swing smear & afterimage!)
 */
let puppetFlashCanvas: HTMLCanvasElement | null = null;

export function drawArticulatedHeroPuppet(
  ctx: CanvasRenderingContext2D,
  opts: ArticulatedHeroOpts
): void {
  const {
    fullBodySprite,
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
    leanRad,
    scaleX,
    scaleY,
    attackSwingProg,
    castingUlt,
    stunned,
    hitFlash,
    finished,
  } = opts;

  const hasRig = Boolean(rigAtlas && isDrawableImage(rigAtlas));
  const upperBody = hasRig ? getUpperBodySlice(fullBodySprite) : null;

  // Compute real articulated joint angles from battle action phase!
  const walkPhase = finished || stunned ? 0 : timeSec * 10.5 + phaseOffset;
  const strideAmp = finished || stunned ? 0 : castingUlt ? 0.14 : attackSwingProg > 0 ? 0.48 : 0.28;
  const legLeftRot = Math.sin(walkPhase) * strideAmp;
  const legRightRot = -Math.sin(walkPhase) * strideAmp;
  const torsoBounce = finished ? 0 : Math.sin(walkPhase * 2) * 1.8;

  // Cape spring physics trails behind movement + billows wildly during Ultimate cast!
  const capeWave =
    Math.sin(timeSec * (castingUlt ? 15 : 8.5) + phaseOffset) * (castingUlt ? 0.24 : 0.12) +
    (attackSwingProg > 0 ? 0.26 * Math.sin(attackSwingProg * Math.PI) : 0);
  const capeStretch = 1 + (castingUlt ? 0.18 : 0.06) * Math.sin(timeSec * 10 + phaseOffset);

  // Weapon arm anticipation windup -> explosive forward slash -> follow-through!
  let armRot = Math.sin(timeSec * 5.2 + phaseOffset) * 0.08;
  let weaponExtraRot = 0;
  if (castingUlt) {
    armRot = -1.18 + Math.sin(timeSec * 14) * 0.09;
    weaponExtraRot = -0.25;
  } else if (stunned) {
    armRot = 0.55 + Math.sin(timeSec * 30) * 0.1;
  } else if (attackSwingProg > 0) {
    if (attackSwingProg < 0.28) {
      // Anticipation coil back behind shoulder
      const wp = attackSwingProg / 0.28;
      armRot = -0.15 - wp * 1.15;
      weaponExtraRot = -0.3 * wp;
    } else {
      // Explosive forward strike swing!
      const sp = (attackSwingProg - 0.28) / 0.72;
      const snap = 1 - Math.pow(1 - sp, 3);
      armRot = -1.3 + snap * 2.18;
      weaponExtraRot = -0.3 + snap * 0.78;
    }
  } else if (finished && isAlly) {
    armRot = -0.95 + Math.sin(timeSec * 7) * 0.12;
  }

  const weaponKind = resolveHeroWeaponKind(vfxType);
  const weaponKey: keyof typeof RIG_PARTS =
    weaponKind === 'bow'
      ? 'weapon_bow'
      : weaponKind === 'staff'
      ? 'weapon_staff'
      : weaponKind === 'halberd'
      ? 'weapon_halberd'
      : 'weapon_sword';
  const capeKey: keyof typeof RIG_PARTS = isAlly
    ? vfxType === 'arcane_nova'
      ? 'cape_azure'
      : 'cape_gold'
    : isGreatEmpire
    ? 'cape_crimson'
    : 'cape_azure';
  const showShield = vfxType === 'aegis_sanctuary' || (weaponKind === 'sword' && !castingUlt);

  const drawTarget = hitFlash
    ? (() => {
        if (!puppetFlashCanvas) puppetFlashCanvas = create2DCanvas(180, 180);
        const fctx = get2DContext(puppetFlashCanvas);
        fctx.clearRect(0, 0, 180, 180);
        return fctx;
      })()
    : ctx;

  drawTarget.save();
  drawTarget.translate(hitFlash ? 90 : x, hitFlash ? 148 : y + 6);
  drawTarget.scale(dir * scaleX, scaleY);
  if (stunned) drawTarget.globalAlpha = 0.8;

  if (hasRig && rigAtlas && upperBody) {
    // 1. Articulated Flowing Cape behind back
    drawRigPart(drawTarget, rigAtlas, capeKey, -8, -Math.round(drawH * 0.62) + torsoBounce, Math.round(drawW * 0.74), capeWave, capeStretch, 1);

    // 2. Articulated Back Armored Leg (pivots at hip!)
    const hipY = -Math.round(drawH * 0.31);
    const legSz = Math.round(drawH * 0.38);
    drawRigPart(drawTarget, rigAtlas, 'leg_left', -5, hipY, legSz, legLeftRot, 0.92, 0.98);

    // 3. Articulated Front Armored Leg (opposite stride phase!)
    drawRigPart(drawTarget, rigAtlas, 'leg_right', 5, hipY, legSz, legRightRot, 0.95, 1.0);

    // 4. Modular Hero Upper Torso & Pixel Head (tilts dynamically with attack lean!)
    drawTarget.save();
    drawTarget.translate(0, hipY + 5 + torsoBounce);
    drawTarget.rotate(leanRad);
    drawTarget.imageSmoothingEnabled = false;
    const upperH = Math.round(drawH * 0.74);
    drawTarget.drawImage(upperBody, -Math.round(drawW * 0.5), -upperH + 4, drawW, upperH);

    // 5. Optional Offhand Dragon Kite Shield (braces forward during strikes!)
    if (showShield) {
      const shX = Math.round(drawW * 0.22);
      const shY = -Math.round(upperH * 0.36);
      const shRot = attackSwingProg > 0 ? -0.18 : Math.sin(timeSec * 4.5) * 0.05;
      drawRigPart(drawTarget, rigAtlas, 'shield_kite', shX, shY, Math.round(drawW * 0.42), shRot);
    }

    // 6. Articulated Weapon Arm + Hero Weapon with Motion Afterimage Ghost during swing!
    const shoulderX = Math.round(drawW * 0.08);
    const shoulderY = -Math.round(upperH * 0.42);
    const armSz = Math.round(drawW * 0.44);
    const weapSz = Math.round(drawW * (weaponKind === 'halberd' ? 0.86 : 0.72));

    if (attackSwingProg > 0.28 && attackSwingProg < 0.88) {
      drawTarget.save();
      drawTarget.globalAlpha = 0.36;
      drawRigPart(drawTarget, rigAtlas, weaponKey, shoulderX + 8, shoulderY + 2, weapSz, armRot - 0.34 + weaponExtraRot);
      drawTarget.restore();
    }

    drawRigPart(drawTarget, rigAtlas, 'arm_right', shoulderX, shoulderY, armSz, armRot * 0.65);

    const handDist = Math.round(armSz * 0.32);
    const handX = shoulderX + Math.cos(armRot * 0.65) * handDist;
    const handY = shoulderY + Math.sin(armRot * 0.65) * handDist;
    drawRigPart(drawTarget, rigAtlas, weaponKey, handX, handY, weapSz, armRot + weaponExtraRot);

    drawTarget.restore();
  } else {
    drawTarget.rotate(leanRad);
    drawTarget.imageSmoothingEnabled = false;
    drawTarget.drawImage(fullBodySprite, -Math.round(drawW * 0.5), -drawH, drawW, drawH);
  }

  // Hit-flash white overlay applied cleanly to opaque puppet pixels only
  if (hitFlash) {
    drawTarget.globalCompositeOperation = 'source-atop';
    drawTarget.fillStyle = 'rgba(255, 255, 255, 0.72)';
    drawTarget.fillRect(-Math.round(drawW * 0.7), -drawH - 12, Math.round(drawW * 1.4), drawH + 24);
  }

  drawTarget.restore();
  if (hitFlash && puppetFlashCanvas) {
    ctx.drawImage(puppetFlashCanvas, Math.round(x - 90), Math.round(y + 6 - 148));
  }
}

/**
 * Plays a single frame from an 8-frame Blender 3D-rendered volumetric HD-2D VFX sprite sheet!
 */
export function drawBlenderVfxStrip(
  ctx: CanvasRenderingContext2D,
  pixelSprites: WarPixelSpriteMap | undefined,
  vfxKey: BlenderVfxKey,
  prog: number,
  x: number,
  y: number,
  drawSize: number,
  opts?: {
    flipX?: boolean;
    alpha?: number;
    additive?: boolean;
    rotation?: number;
  }
): boolean {
  if (!pixelSprites) return false;
  const img = pixelSprites[vfxKey];
  if (!isDrawableImage(img)) return false;

  const iw = (img as HTMLImageElement).naturalWidth || img.width || 0;
  const ih = (img as HTMLImageElement).naturalHeight || img.height || 0;
  if (iw <= 0 || ih <= 0) return false;

  const frames = 8;
  const fw = Math.floor(iw / frames);
  const clamped = Math.max(0, Math.min(0.999, prog));
  const frameIdx = Math.floor(clamped * frames);

  ctx.save();
  ctx.translate(Math.round(x), Math.round(y));
  if (opts?.rotation) ctx.rotate(opts.rotation);
  if (opts?.flipX) ctx.scale(-1, 1);
  if (typeof opts?.alpha === 'number') ctx.globalAlpha = Math.max(0, Math.min(1, opts.alpha));
  if (opts?.additive !== false) ctx.globalCompositeOperation = 'lighter';
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(
    img,
    frameIdx * fw,
    0,
    fw,
    ih,
    -Math.round(drawSize * 0.5),
    -Math.round(drawSize * 0.5),
    drawSize,
    drawSize
  );
  ctx.restore();
  return true;
}

export function mapSkillVfxToBlenderKey(vfxType: SkillVfxType): BlenderVfxKey {
  switch (vfxType) {
    case 'meteor_barrage':
      return 'vfx_meteor_impact';
    case 'arrow_tempest':
      return 'vfx_arrow_storm';
    case 'arcane_nova':
      return 'vfx_arcane_nova';
    case 'aegis_sanctuary':
      return 'vfx_aegis_shield';
    case 'dragon_slash':
    default:
      return 'vfx_slash_arc';
  }
}
