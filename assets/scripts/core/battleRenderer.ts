import { hexToRgba, PixelBuffer, RGBA } from './pixelBuffer';
import { LiveBattleState } from './types';

export const BATTLE_W = 280;
export const BATTLE_H = 116;

const SKY_A = hexToRgba('#4a8bc2');
const SKY_B = hexToRgba('#8ec9e8');
const HILL_FAR = hexToRgba('#57885a');
const GROUND = hexToRgba('#7aa852');
const GROUND_DARK = hexToRgba('#5e8a3d');
const DUST = hexToRgba('#d8c499');
const DARK = hexToRgba('#181820');
const SKIN = hexToRgba('#f2c79d');
const GOLD = hexToRgba('#fbbf24');
const GOLD_HI = hexToRgba('#fef08a');
const BLUE = hexToRgba('#2563eb');
const BLUE_HI = hexToRgba('#60a5fa');
const RED = hexToRgba('#dc2626');
const RED_HI = hexToRgba('#f87171');
const SILVER = hexToRgba('#cbd5e1');
const CYAN = hexToRgba('#22d3ee');

/**
 * Renders the 10-second real-time pixel micro-battlefield clash.
 * Shared 1:1 between browser Canvas and Cocos Creator Texture2D.
 */
export function renderPixelBattlefield(buf: PixelBuffer, battle: LiveBattleState, ageIndex: number, timeSec: number): void {
  // 1. Sky & rolling battlefield ridge
  for (let y = 0; y < 44; y++) {
    const t = y / 43;
    buf.fillRect(0, y, BATTLE_W, 1, [
      Math.round(SKY_A[0] * (1 - t) + SKY_B[0] * t),
      Math.round(SKY_A[1] * (1 - t) + SKY_B[1] * t),
      Math.round(SKY_A[2] * (1 - t) + SKY_B[2] * t),
      255,
    ]);
  }
  buf.fillEllipse(70, 48, 90, 18, HILL_FAR);
  buf.fillEllipse(210, 48, 100, 20, HILL_FAR);
  buf.fillRect(0, 44, BATTLE_W, BATTLE_H - 44, GROUND);
  buf.fillRect(0, 96, BATTLE_W, BATTLE_H - 96, GROUND_DARK);
  // Dusty battle lane strip
  buf.fillRect(0, 62, BATTLE_W, 28, DUST);

  // 2. Dynamic frontline position driven by relative HP momentum!
  const yourPct = Math.max(0, battle.yourHp / Math.max(1, battle.yourMaxHp));
  const enemyPct = Math.max(0, battle.enemyHp / Math.max(1, battle.enemyMaxHp));
  const push = (yourPct - enemyPct) * 58;
  const frontX = Math.max(66, Math.min(214, Math.round(140 + push)));

  // Left & Right Mini Camp Banners
  drawFlag(buf, 16, 56, BLUE, GOLD);
  drawFlag(buf, 260, 56, RED, DARK);

  // 3. Draw Your Pixel Army (left side approaching frontX)
  const allyAlive = Math.max(1, Math.ceil(yourPct * 8));
  for (let i = 0; i < allyAlive; i++) {
    const row = i % 3;
    const col = Math.floor(i / 3);
    const bounce = Math.floor(timeSec * 8 + i) % 2;
    const ux = frontX - 18 - col * 15 - (row === 1 ? 4 : 0) + bounce;
    const uy = 66 + row * 10;
    const isCommander = i === 0;
    drawPixelSoldier(buf, ux, uy, BLUE, BLUE_HI, true, isCommander, battle.formation === 'cavalry', ageIndex);
  }

  // 4. Draw Enemy Pixel Army (right side pushing from frontX)
  const enemyAlive = Math.max(1, Math.ceil(enemyPct * 8));
  for (let i = 0; i < enemyAlive; i++) {
    const row = i % 3;
    const col = Math.floor(i / 3);
    const bounce = Math.floor(timeSec * 8 + i + 1) % 2;
    const ux = frontX + 14 + col * 15 + (row === 1 ? 4 : 0) - bounce;
    const uy = 66 + row * 10;
    drawPixelSoldier(buf, ux, uy, RED, RED_HI, false, i === 0, battle.rival.formation === 'cavalry', ageIndex);
  }

  // 5. Clash sparks & flying arrows/cannonballs
  if (!battle.finished) {
    for (let i = 0; i < 4; i++) {
      const t = (timeSec * 1.9 + i * 0.25) % 1;
      const fromAlly = i % 2 === 0;
      const ax = fromAlly ? Math.round(frontX - 55 + t * 90) : Math.round(frontX + 55 - t * 90);
      const ay = Math.round(62 - Math.sin(t * Math.PI) * 26 + (i % 2) * 8);
      buf.fillRect(ax, ay, 4, 1, fromAlly ? GOLD_HI : RED_HI);
    }
    // Sword clash sparks right at frontline
    if (Math.floor(timeSec * 12) % 2 === 0) {
      buf.fillRect(frontX - 2, 72, 4, 4, GOLD_HI);
      buf.setPixel(frontX - 5, 69, hexToRgba('#ffffff'));
      buf.setPixel(frontX + 4, 77, GOLD);
    }
  }

  // 6. Active Heroic Spirit Ultimate Skill VFX!
  if (battle.skillCutinTimer > 0 && battle.activeSpiritCard?.activeSkill) {
    const vfx = battle.activeSpiritCard.activeSkill.vfxType;
    const prog = 1 - battle.skillCutinTimer / 1.35;
    if (vfx === 'cavalry_charge') {
      const waveX = Math.round(20 + prog * 240);
      buf.fillRect(waveX - 26, 56, 30, 38, hexToRgba('#fbbf24', 145));
      buf.fillRect(waveX - 6, 54, 10, 42, hexToRgba('#fef08a', 220));
    } else if (vfx === 'solar_beam') {
      const bx = frontX + 26;
      buf.fillRect(bx - 12, 0, 24, 96, hexToRgba('#f97316', 150));
      buf.fillRect(bx - 6, 0, 12, 96, hexToRgba('#fef08a', 230));
      buf.fillCircle(bx, 76, 16, hexToRgba('#fde047', 175));
    } else if (vfx === 'shield_wall') {
      buf.fillRect(frontX - 10, 48, 8, 48, hexToRgba('#fbbf24', 220));
      buf.fillCircle(frontX - 16, 72, 22, hexToRgba('#60a5fa', 90));
    } else if (vfx === 'radium_wave') {
      const rad = Math.round(12 + prog * 95);
      buf.fillCircle(frontX + 10, 72, rad, hexToRgba('#22d3ee', 95));
      buf.fillCircle(frontX + 10, 72, Math.max(4, rad - 8), hexToRgba('#ecfeff', 80));
    }
  }
}

function drawFlag(buf: PixelBuffer, x: number, y: number, color: RGBA, trim: RGBA): void {
  buf.fillRect(x, y - 16, 2, 18, DARK);
  buf.fillRect(x + 2, y - 16, 10, 7, color);
  buf.fillRect(x + 4, y - 14, 5, 3, trim);
}

function drawPixelSoldier(
  buf: PixelBuffer,
  x: number,
  y: number,
  main: RGBA,
  hi: RGBA,
  facingRight: boolean,
  isCommander: boolean,
  isCavalry: boolean,
  ageIndex: number
): void {
  // Ground shadow
  buf.fillRect(x - 3, y + 6, 7, 2, hexToRgba('#1b2219', 100));
  if (isCavalry) {
    // Tiny pixel warhorse body
    buf.fillRect(x - 5, y + 1, 10, 4, hexToRgba('#6b4423'));
    buf.fillRect(x - 4, y + 5, 2, 2, hexToRgba('#472c15'));
    buf.fillRect(x + 3, y + 5, 2, 2, hexToRgba('#472c15'));
  }
  const dy = isCavalry ? -4 : 0;
  // Torso & helmet
  buf.fillRect(x - 2, y - 1 + dy, 5, 6, main);
  buf.fillRect(x - 2, y - 1 + dy, 2, 5, hi);
  buf.fillRect(x - 2, y - 5 + dy, 4, 4, SKIN);
  buf.fillRect(x - 2, y - 6 + dy, 4, 2, ageIndex >= 2 ? SILVER : GOLD);
  if (isCommander) {
    buf.fillRect(x - 2, y - 8 + dy, 5, 2, GOLD_HI); // Golden commander crest!
  }
  // Spear / shield facing enemy
  const dir = facingRight ? 1 : -1;
  buf.fillRect(x + dir * 3, y - 2 + dy, 2, 6, GOLD);
  buf.drawLine(x + dir * 2, y - 3 + dy, x + dir * 9, y - 5 + dy, SILVER);
}
