import { FormationId, LiveBattleState } from './types';

export const DIORAMA_BATTLE_W = 560;
export const DIORAMA_BATTLE_H = 260;

/**
 * Renders a rich Blender-miniature 3D diorama battlefield over battle_arena.jpg:
 * - Animated depth-sorted regiments (Phalanx shield walls, galloping Cavalry, Archer/Cannon volleys)
 * - Billowing clash dust, gleaming sparks, curved projectile volleys, micro camera shake, floating damage numbers
 * - Dramatic SS Heroic Spirit Active Ultimate full-arena VFX!
 */
export function renderDioramaBattlefield(
  ctx: CanvasRenderingContext2D,
  bgImg: HTMLImageElement | null,
  battle: LiveBattleState,
  ageIndex: number,
  timeSec: number,
  spiritPortraitImg: HTMLImageElement | null = null
): void {
  const w = DIORAMA_BATTLE_W;
  const h = DIORAMA_BATTLE_H;

  // Micro camera shake during active melee clash & intense shake during SS Ultimate!
  let shakeX = 0;
  let shakeY = 0;
  if (!battle.finished) {
    const ultAmp = battle.skillCutinTimer > 0.4 ? 4.5 : 0.9;
    shakeX = Math.sin(timeSec * 42) * ultAmp;
    shakeY = Math.cos(timeSec * 37) * ultAmp * 0.6;
  }

  ctx.save();
  ctx.translate(shakeX, shakeY);

  // 1. 3D Miniature Battlefield Backdrop (Blue Camp on Left -> Sunlit Road -> Crimson Castle on Right)
  if (bgImg && bgImg.complete && bgImg.naturalWidth > 0) {
    ctx.drawImage(bgImg, -6, -6, w + 12, h + 12);
  } else {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#c8a97a');
    g.addColorStop(1, '#8c6d45');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  }

  // Subtle warm atmospheric vignette for depth
  const vig = ctx.createRadialGradient(w * 0.5, h * 0.52, 80, w * 0.5, h * 0.52, w * 0.65);
  vig.addColorStop(0, 'rgba(255, 248, 225, 0)');
  vig.addColorStop(1, 'rgba(26, 18, 10, 0.28)');
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, w, h);

  // 2. Dynamic frontline position driven by HP momentum along the sandy battle road
  const yourPct = Math.max(0, battle.yourHp / Math.max(1, battle.yourMaxHp));
  const enemyPct = Math.max(0, battle.enemyHp / Math.max(1, battle.enemyMaxHp));
  const push = (yourPct - enemyPct) * 98;
  const frontX = Math.max(178, Math.min(390, Math.round(280 + push)));

  // 3. Kicked-up golden battlefield dust along the clash lane
  if (!battle.finished) {
    for (let i = 0; i < 9; i++) {
      const p = (timeSec * 1.4 + i * 0.23) % 1;
      const dx = frontX + Math.sin(i * 2.1) * 34 + (i % 2 === 0 ? -1 : 1) * p * 26;
      const dy = 132 + (i % 4) * 14 - p * 18;
      ctx.fillStyle = `rgba(229, 202, 152, ${((1 - p) * 0.42).toFixed(2)})`;
      ctx.beginPath();
      ctx.arc(dx, dy, 7 + p * 12, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // 4. Depth-sorted Miniature Armies (Ally Blue/Gold vs Enemy Crimson/Iron)
  interface UnitDraw {
    y: number;
    draw: () => void;
  }
  const units: UnitDraw[] = [];

  const allyCount = Math.max(1, Math.ceil(yourPct * 12));
  for (let i = 0; i < allyCount; i++) {
    const row = i % 3;
    const col = Math.floor(i / 3);
    const step = Math.sin(timeSec * 11 + i * 1.4) * (battle.finished ? 0 : 2.5);
    const lunge = !battle.finished && col === 0 ? Math.max(0, Math.sin(timeSec * 8 + i)) * 6 : 0;
    const ux = frontX - 24 - col * 28 - (row === 1 ? 8 : 0) + lunge;
    const uy = 122 + row * 24 + step * 0.35;
    units.push({
      y: uy,
      draw: () => drawMiniatureUnit(ctx, ux, uy, true, i === 0, battle.formation, ageIndex, timeSec + i),
    });
  }

  const enemyCount = Math.max(0, Math.ceil(enemyPct * 12));
  for (let i = 0; i < enemyCount; i++) {
    const row = i % 3;
    const col = Math.floor(i / 3);
    const step = Math.sin(timeSec * 11 + i * 1.6 + 1) * (battle.finished ? 0 : 2.5);
    const lunge = !battle.finished && col === 0 ? Math.max(0, Math.sin(timeSec * 8 + i + 2)) * 6 : 0;
    const ux = frontX + 24 + col * 28 + (row === 1 ? 8 : 0) - lunge;
    const uy = 122 + row * 24 + step * 0.35;
    units.push({
      y: uy,
      draw: () => drawMiniatureUnit(ctx, ux, uy, false, i === 0, battle.rival.formation, ageIndex, timeSec + i),
    });
  }

  units.sort((a, b) => a.y - b.y);
  for (const u of units) u.draw();

  // 5. Curved Projectile Volleys, Weapon Clash Sparks & Floating Damage Numbers
  if (!battle.finished) {
    // Glowing arched arrows / fiery cannonballs
    const projCount = battle.formation === 'volley' || battle.rival.formation === 'volley' ? 7 : 4;
    for (let i = 0; i < projCount; i++) {
      const t = (timeSec * 1.65 + i * (1 / projCount)) % 1;
      const fromAlly = i % 2 === 0;
      const sx = fromAlly ? frontX - 115 : frontX + 115;
      const ex = fromAlly ? frontX + 46 + (i % 3) * 14 : frontX - 46 - (i % 3) * 14;
      const px = sx + (ex - sx) * t;
      const py = 134 + (i % 3) * 14 - Math.sin(t * Math.PI) * 58;
      const prevT = Math.max(0, t - 0.08);
      const ppx = sx + (ex - sx) * prevT;
      const ppy = 134 + (i % 3) * 14 - Math.sin(prevT * Math.PI) * 58;

      ctx.strokeStyle = fromAlly ? 'rgba(254, 240, 138, 0.92)' : 'rgba(252, 165, 165, 0.9)';
      ctx.lineWidth = ageIndex >= 4 ? 3 : 2;
      ctx.beginPath();
      ctx.moveTo(ppx, ppy);
      ctx.lineTo(px, py);
      ctx.stroke();

      if (ageIndex >= 4) {
        ctx.fillStyle = '#f97316';
        ctx.beginPath();
        ctx.arc(px, py, 3.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Bright steel clash bursts right at frontline
    for (let i = 0; i < 3; i++) {
      const cyc = (timeSec * 3.4 + i * 0.37) % 1;
      if (cyc < 0.32) {
        const sx = frontX + (i - 1) * 10;
        const sy = 122 + i * 20;
        const a = 1 - cyc / 0.32;
        ctx.strokeStyle = `rgba(255, 253, 224, ${a.toFixed(2)})`;
        ctx.lineWidth = 2.4;
        const r = 6 + cyc * 24;
        ctx.beginPath();
        ctx.moveTo(sx - r, sy - r * 0.6);
        ctx.lineTo(sx + r, sy + r * 0.6);
        ctx.moveTo(sx + r, sy - r * 0.6);
        ctx.lineTo(sx - r, sy + r * 0.6);
        ctx.stroke();
      }
    }

    // Crisp Floating Combat Damage Numbers!
    ctx.font = '900 13px Inter, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    for (let i = 0; i < 2; i++) {
      const p = (timeSec * 1.15 + i * 0.5) % 1;
      const dmg = Math.max(12, Math.round((battle.yourPower * 0.085) * (0.85 + i * 0.3)));
      const fx = frontX + 36 + i * 28;
      const fy = 112 - p * 34;
      ctx.globalAlpha = Math.max(0, 1 - p * 1.1);
      ctx.fillStyle = '#18181b';
      ctx.fillText(`-${dmg}`, fx + 1, fy + 1);
      ctx.fillStyle = battle.counterState === 'advantage' ? '#fde047' : '#ffffff';
      ctx.fillText(`-${dmg}`, fx, fy);
    }
    ctx.globalAlpha = 1;
  }

  // 6. Dramatic AUTOMATIC SS Heroic Spirit Ultimate Cut-In & Full-Arena VFX!
  if (battle.skillCutinTimer > 0 && battle.activeSpiritCard?.activeSkill) {
    const vfx = battle.activeSpiritCard.activeSkill.vfxType;
    const prog = 1 - battle.skillCutinTimer / 1.95;
    const alpha = Math.max(0, 1 - Math.pow(prog, 2.2));

    // Initial bright golden flash shock on auto-trigger
    if (prog < 0.16) {
      ctx.fillStyle = `rgba(255, 251, 214, ${((1 - prog / 0.16) * 0.72).toFixed(2)})`;
      ctx.fillRect(0, 0, w, h);
    }

    // Cinematic dim backdrop so ultimate glows pop dramatically
    ctx.fillStyle = `rgba(12, 18, 34, ${(alpha * 0.34).toFixed(2)})`;
    ctx.fillRect(0, 0, w, h);

    if (vfx === 'cavalry_charge') {
      const waveX = 30 + prog * 510;
      const g = ctx.createLinearGradient(waveX - 140, 0, waveX + 26, 0);
      g.addColorStop(0, 'rgba(251, 191, 36, 0)');
      g.addColorStop(0.65, `rgba(251, 191, 36, ${(alpha * 0.78).toFixed(2)})`);
      g.addColorStop(1, `rgba(255, 255, 232, ${(alpha * 0.98).toFixed(2)})`);
      ctx.fillStyle = g;
      ctx.fillRect(waveX - 140, 86, 166, 124);
      for (let i = 0; i < 16; i++) {
        ctx.fillStyle = '#fef9c3';
        ctx.fillRect(waveX - 18 - (i * 11) % 115, 96 + (i * 17) % 104, 22, 3.5);
      }
    } else if (vfx === 'solar_beam') {
      const bx = frontX + 46;
      const g = ctx.createLinearGradient(bx - 52, 0, bx + 52, 0);
      g.addColorStop(0, 'rgba(249, 115, 22, 0)');
      g.addColorStop(0.28, `rgba(249, 115, 22, ${(alpha * 0.82).toFixed(2)})`);
      g.addColorStop(0.5, `rgba(255, 255, 230, ${(alpha * 0.98).toFixed(2)})`);
      g.addColorStop(0.72, `rgba(249, 115, 22, ${(alpha * 0.82).toFixed(2)})`);
      g.addColorStop(1, 'rgba(249, 115, 22, 0)');
      ctx.fillStyle = g;
      ctx.fillRect(bx - 52, 0, 104, 194);
      ctx.strokeStyle = `rgba(254, 240, 138, ${alpha.toFixed(2)})`;
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.ellipse(bx, 170, 32 + prog * 95, 16 + prog * 44, 0, 0, Math.PI * 2);
      ctx.stroke();
    } else if (vfx === 'shield_wall') {
      const sx = frontX - 10;
      const g = ctx.createRadialGradient(sx - 20, 145, 10, sx - 20, 145, 125);
      g.addColorStop(0, `rgba(254, 240, 138, ${(alpha * 0.68).toFixed(2)})`);
      g.addColorStop(0.55, `rgba(59, 130, 246, ${(alpha * 0.42).toFixed(2)})`);
      g.addColorStop(1, 'rgba(59, 130, 246, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(sx - 20, 145, 125, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = `rgba(254, 240, 138, ${(alpha * 0.98).toFixed(2)})`;
      ctx.lineWidth = 8;
      ctx.beginPath();
      ctx.arc(sx - 24, 145, 76, -Math.PI * 0.44, Math.PI * 0.44);
      ctx.stroke();
      // Rising green-gold healing cross particles over allies
      for (let i = 0; i < 8; i++) {
        const hx = sx - 110 + i * 16;
        const hy = 165 - prog * 55 - (i % 3) * 14;
        ctx.fillStyle = `rgba(134, 239, 172, ${alpha.toFixed(2)})`;
        ctx.fillRect(hx - 1.5, hy - 5, 3, 10);
        ctx.fillRect(hx - 5, hy - 1.5, 10, 3);
      }
    } else if (vfx === 'radium_wave') {
      const r = 28 + prog * 260;
      ctx.strokeStyle = `rgba(34, 211, 238, ${(alpha * 0.95).toFixed(2)})`;
      ctx.lineWidth = 9 * alpha + 2;
      ctx.beginPath();
      ctx.ellipse(frontX + 18, 148, r, r * 0.58, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = `rgba(207, 250, 254, ${(alpha * 0.9).toFixed(2)})`;
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.ellipse(frontX + 18, 148, r * 0.72, r * 0.4, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Sliding Full-Body SS Heroic Spirit Cut-In Banner across Top-Left!
    const slideIn = Math.min(1, prog / 0.18);
    const cutY = 12;
    ctx.save();
    ctx.globalAlpha = Math.min(1, alpha * 1.45);
    const barG = ctx.createLinearGradient(0, cutY, w, cutY);
    barG.addColorStop(0, 'rgba(180, 83, 9, 0.95)');
    barG.addColorStop(0.55, 'rgba(30, 22, 12, 0.92)');
    barG.addColorStop(1, 'rgba(30, 22, 12, 0)');
    ctx.fillStyle = barG;
    ctx.fillRect(0, cutY, w * slideIn, 56);
    ctx.strokeStyle = '#fde047';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, cutY);
    ctx.lineTo(w * slideIn, cutY);
    ctx.moveTo(0, cutY + 56);
    ctx.lineTo(w * slideIn, cutY + 56);
    ctx.stroke();

    // Draw actual deterministic 2D Full-Body Portrait of the SS Heroic Spirit!
    if (spiritPortraitImg && spiritPortraitImg.complete && spiritPortraitImg.naturalWidth > 0) {
      const px = -40 + slideIn * 52;
      ctx.save();
      ctx.beginPath();
      ctx.roundRect(px, cutY + 3, 44, 50, 7);
      ctx.clip();
      ctx.drawImage(spiritPortraitImg, px, cutY + 2, 44, 56);
      ctx.restore();
      ctx.strokeStyle = '#fef08a';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(px, cutY + 3, 44, 50, 7);
      ctx.stroke();
    }

    ctx.textAlign = 'left';
    ctx.fillStyle = '#fef08a';
    ctx.font = '900 15px Inter, -apple-system, sans-serif';
    ctx.fillText(`✦ ${battle.activeSpiritCard.name.zh} · 自动释放英灵绝技！`, 68, cutY + 24);
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 12px Inter, -apple-system, sans-serif';
    ctx.fillText(battle.activeSpiritCard.activeSkill.name.zh, 68, cutY + 44);
    ctx.restore();

    // Massive Floating Ultimate Damage & Heal Impact Numbers!
    ctx.save();
    ctx.globalAlpha = Math.min(1, alpha * 1.4);
    ctx.textAlign = 'center';
    if (battle.skillDamageDealt > 0) {
      const dy = 118 - prog * 36;
      ctx.font = '900 22px Inter, -apple-system, sans-serif';
      ctx.fillStyle = '#450a0a';
      ctx.fillText(`-${battle.skillDamageDealt}!`, frontX + 62, dy + 2);
      ctx.fillStyle = '#fde047';
      ctx.fillText(`-${battle.skillDamageDealt}!`, frontX + 60, dy);
    }
    if (battle.skillHealDone > 0) {
      const hy = 122 - prog * 30;
      ctx.font = '900 18px Inter, -apple-system, sans-serif';
      ctx.fillStyle = '#052e16';
      ctx.fillText(`+${battle.skillHealDone}`, frontX - 68, hy + 2);
      ctx.fillStyle = '#4ade80';
      ctx.fillText(`+${battle.skillHealDone}`, frontX - 70, hy);
    }
    ctx.restore();
  }

  ctx.restore();
}

function drawMiniatureUnit(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  isAlly: boolean,
  isCommander: boolean,
  formation: FormationId,
  ageIndex: number,
  phase: number
): void {
  const dir = isAlly ? 1 : -1;
  const primary = isAlly ? '#2563eb' : '#dc2626';
  const hi = isAlly ? '#60a5fa' : '#f87171';
  const trim = isAlly ? '#fbbf24' : '#e2e8f0';
  const scale = isCommander ? 1.2 : 1.0;

  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);

  // Soft 3D ground contact shadow
  ctx.fillStyle = 'rgba(24, 18, 10, 0.36)';
  ctx.beginPath();
  ctx.ellipse(0, 8, formation === 'cavalry' ? 14 : 9, 4.5, 0, 0, Math.PI * 2);
  ctx.fill();

  if (isCommander) {
    ctx.strokeStyle = isAlly ? 'rgba(251, 191, 36, 0.85)' : 'rgba(248, 113, 113, 0.8)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(0, 8, 14, 6, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  let riderDy = 0;

  if (formation === 'cavalry') {
    riderDy = -11;
    const gallop = Math.sin(phase * 14) * 3;
    // Miniature armored warhorse
    ctx.fillStyle = isAlly ? '#7c4a21' : '#3f2a1d';
    ctx.beginPath();
    ctx.roundRect(-11, -3 + gallop * 0.25, 22, 9, 4);
    ctx.fill();
    // Horse neck & head
    ctx.beginPath();
    ctx.moveTo(dir * 7, -2);
    ctx.lineTo(dir * 13, -11);
    ctx.lineTo(dir * 16, -7);
    ctx.lineTo(dir * 11, 2);
    ctx.closePath();
    ctx.fill();
    // Animated legs
    ctx.strokeStyle = '#3b2210';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(-6, 5);
    ctx.lineTo(-8 - gallop, 10);
    ctx.moveTo(6, 5);
    ctx.lineTo(8 + gallop, 10);
    ctx.stroke();
    // Caparison armor cloth
    ctx.fillStyle = primary;
    ctx.fillRect(-7, -2, 14, 5);
  } else if (formation === 'volley' && ageIndex >= 3) {
    // Wheeled field artillery cannon beside gunner!
    ctx.fillStyle = '#334155';
    ctx.fillRect(dir * 4, -2, dir * 11, 4);
    ctx.strokeStyle = '#78350f';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(dir * 5, 4, 4.5, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Flowing Commander Cape
  if (isCommander) {
    const wave = Math.sin(phase * 10) * 3;
    ctx.fillStyle = isAlly ? '#f59e0b' : '#991b1b';
    ctx.beginPath();
    ctx.moveTo(-dir * 3, -9 + riderDy);
    ctx.lineTo(-dir * 14, 2 + riderDy + wave);
    ctx.lineTo(-dir * 6, 4 + riderDy);
    ctx.closePath();
    ctx.fill();
  }

  // Legs (for foot soldiers)
  if (formation !== 'cavalry') {
    const stride = Math.sin(phase * 12) * 2.5;
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(-2, 1);
    ctx.lineTo(-3 - stride, 8);
    ctx.moveTo(2, 1);
    ctx.lineTo(3 + stride, 8);
    ctx.stroke();
  }

  // Armored Torso
  ctx.fillStyle = primary;
  ctx.beginPath();
  ctx.roundRect(-5, -10 + riderDy, 10, 12, 3);
  ctx.fill();
  ctx.fillStyle = hi;
  ctx.fillRect(-4, -9 + riderDy, 4, 9);

  // Head & Sunlit Metallic Helmet
  ctx.fillStyle = '#f4cca4';
  ctx.beginPath();
  ctx.arc(0, -14 + riderDy, 4.4, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = ageIndex >= 2 ? '#e2e8f0' : '#d97706';
  ctx.beginPath();
  ctx.arc(0, -15.5 + riderDy, 4.8, Math.PI, 0);
  ctx.fill();

  if (isCommander || formation === 'phalanx') {
    // Plumed crest
    ctx.fillStyle = isCommander ? '#fde047' : primary;
    ctx.beginPath();
    ctx.ellipse(-dir * 1, -20.5 + riderDy, 4.5, 2.2, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Distinct Formation Weapons & Shields
  if (formation === 'phalanx') {
    // Gleaming curved tower shield
    ctx.fillStyle = trim;
    ctx.beginPath();
    ctx.roundRect(dir * 4 - (dir < 0 ? 5 : 0), -11 + riderDy, 5, 14, 2);
    ctx.fill();
    ctx.fillStyle = primary;
    ctx.fillRect(dir * 5 - (dir < 0 ? 3 : 0), -9 + riderDy, 3, 10);
    // Long steel spear
    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, -5 + riderDy);
    ctx.lineTo(dir * 19, -11 + riderDy);
    ctx.stroke();
  } else if (formation === 'cavalry') {
    // Couched cavalry lance + fluttering pennant
    ctx.strokeStyle = '#fef08a';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(dir * 2, -6 + riderDy);
    ctx.lineTo(dir * 22, -9 + riderDy);
    ctx.stroke();
    ctx.fillStyle = primary;
    ctx.beginPath();
    ctx.moveTo(dir * 16, -8 + riderDy);
    ctx.lineTo(dir * 10, -13 + riderDy);
    ctx.lineTo(dir * 12, -7 + riderDy);
    ctx.closePath();
    ctx.fill();
  } else {
    // Curved bow
    ctx.strokeStyle = '#92400e';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(dir * 5, -7 + riderDy, 6, dir > 0 ? -1.1 : Math.PI - 1.1, dir > 0 ? 1.1 : Math.PI + 1.1);
    ctx.stroke();
  }

  ctx.restore();
}
