import { hexToRgba, PixelBuffer, RGBA } from './pixelBuffer';
import { GameState, SettlementId } from './types';

// Full-screen portrait continental 16-bit isometric empire map (Civ VI / Three Kingdoms continental scale!)
export const SANDBOX_W = 396;
export const SANDBOX_H = 500;

const GRID = 17;
const CENTER = 8;
const TILE_W = 28;
const TILE_H = 14;
const BASE_ORIGIN_X = 198;
const BASE_ORIGIN_Y = 128;

// Rich Continental Palette (lush plains, golden steppes, river valley, mountain ridges, SE coastal bay only)
const BG_LAND = hexToRgba('#4a743b');
const SEA_DEEP = hexToRgba('#165a8a');
const SEA_SHALLOW = hexToRgba('#34a1c0');
const SEA_FOAM = hexToRgba('#cef0f8');

const CLIFF_L = hexToRgba('#9a8974');
const CLIFF_R = hexToRgba('#6c5e4f');
const SAND_TOP = hexToRgba('#e6cf99');

const GRASS_A = hexToRgba('#78b356');
const GRASS_B = hexToRgba('#6aa44b');
const GRASS_HI = hexToRgba('#92c76b');
const GRASS_DARK = hexToRgba('#4c7b35');
const STEPPE_A = hexToRgba('#a8b85a');
const STEPPE_B = hexToRgba('#98a94f');
const WILD_LAND = hexToRgba('#3d6235');
const HILL_TOP = hexToRgba('#8dc064');

const RIVER_COL = hexToRgba('#2b96bd');
const RIVER_HI = hexToRgba('#86def2');
const ROAD_DIRT = hexToRgba('#bda072');
const ROAD_STONE = hexToRgba('#ccc6b8');

const FOG_CLOUD = hexToRgba('#e6edf2', 185);
const FOG_SHADE = hexToRgba('#b8cad8', 140);
const BORDER_GOLD = hexToRgba('#fde047', 195);
const SHADOW = hexToRgba('#17232c', 85);
const DARK = hexToRgba('#1c1b22');

const MAT_WOOD = { top: hexToRgba('#a67240'), left: hexToRgba('#8c5a2c'), right: hexToRgba('#5f3a1a') };
const MAT_CLAY = { top: hexToRgba('#d8a875'), left: hexToRgba('#c58f5a'), right: hexToRgba('#96663b') };
const MAT_MARBLE = { top: hexToRgba('#f6f3ea'), left: hexToRgba('#e6e1d3'), right: hexToRgba('#b9b3a3') };
const MAT_STONE = { top: hexToRgba('#b3b9c1'), left: hexToRgba('#939aa4'), right: hexToRgba('#666d78') };
const MAT_BRICK = { top: hexToRgba('#c96350'), left: hexToRgba('#ab4a39'), right: hexToRgba('#7a3024') };
const MAT_GOLD = { top: hexToRgba('#fef08a'), left: hexToRgba('#fbbf24'), right: hexToRgba('#c2780a') };
const MAT_TERRA = { top: hexToRgba('#df6542'), left: hexToRgba('#c24b2c'), right: hexToRgba('#8e311a') };
const MAT_BLUE = { top: hexToRgba('#548ef5'), left: hexToRgba('#2d66d1'), right: hexToRgba('#1d4496') };
const MAT_THATCH = { top: hexToRgba('#e8c973'), left: hexToRgba('#cca64b'), right: hexToRgba('#9a7a2e') };
const MAT_CRIMSON = { top: hexToRgba('#ef4444'), left: hexToRgba('#c8232c'), right: hexToRgba('#8a161c') };

export interface SettlementAnchor {
  id: SettlementId;
  gx: number;
  gy: number;
  elev: number;
}

/** 5 Distinct Continental Cities/Settlements across the broad landmass */
export const SETTLEMENT_ANCHORS: SettlementAnchor[] = [
  { id: 'capital', gx: 8, gy: 8, elev: 9 },
  { id: 'granary_town', gx: 4, gy: 9, elev: 4 },
  { id: 'academy_hill', gx: 5, gy: 5, elev: 10 },
  { id: 'fortress_north', gx: 10, gy: 5, elev: 8 },
  { id: 'port_east', gx: 12, gy: 11, elev: 3 },
];

export function isoToScreen(gx: number, gy: number, elev = 0, panX = 0, panY = 0): [number, number] {
  const sx = Math.round(BASE_ORIGIN_X + panX + (gx - gy) * (TILE_W / 2));
  const sy = Math.round(BASE_ORIGIN_Y + panY + (gx + gy) * (TILE_H / 2) - elev);
  return [sx, sy];
}

export function getSettlementScreenPos(id: SettlementId, panX = 0, panY = 0): { x: number; y: number } {
  const a = SETTLEMENT_ANCHORS.find((l) => l.id === id) ?? SETTLEMENT_ANCHORS[0];
  const [sx, sy] = isoToScreen(a.gx, a.gy, a.elev + 20, panX, panY);
  return { x: sx, y: sy };
}

type TileType = 'sea' | 'coast' | 'grass' | 'steppe' | 'hill' | 'mountain' | 'river' | 'farm' | 'road';

function getTileInfo(gx: number, gy: number, state: GameState): { type: TileType; elev: number; dist: number } {
  const dx = gx - CENTER;
  const dy = gy - CENTER;
  const dist = Math.sqrt(dx * dx + dy * dy);

  // Only the far Southeastern corner opens onto the Eastern Trade Sea (rest is vast continuous continent!)
  if (gx >= 13 && gy >= 11) return { type: 'sea', elev: 0, dist };
  if (gx >= 12 && gy >= 13) return { type: 'sea', elev: 0, dist };
  if (gx >= 14 && gy >= 10) return { type: 'sea', elev: 0, dist };

  // Great Continental River winding from NW mountains through Capital valley down to SE Trade Bay!
  const isRiver =
    (gx === 6 && gy <= 3) ||
    (gx === 7 && gy === 3) ||
    (gx === 7 && gy === 4) ||
    (gx === 8 && gy === 4) ||
    (gx === 9 && gy === 5) ||
    (gx === 9 && gy === 6) ||
    (gx === 10 && gy === 7) ||
    (gx === 10 && gy === 8) ||
    (gx === 11 && gy === 9) ||
    (gx === 11 && gy === 10) ||
    (gx === 12 && gy === 10) ||
    (gx === 12 && gy === 11);
  if (isRiver) return { type: 'river', elev: 2, dist };

  // Coastal beach bordering SE Sea
  if ((gx === 12 && gy === 12) || (gx === 13 && gy === 10) || (gx === 11 && gy === 13)) {
    return { type: 'coast', elev: 2, dist };
  }

  // Northern & Northwestern Continental Mountain Range (framing the empire like Three Kingdoms / Civ VI!)
  const isMountain =
    (gx === 3 && gy === 3) ||
    (gx === 4 && gy === 2) ||
    (gx === 5 && gy === 2) ||
    (gx === 8 && gy === 2) ||
    (gx === 9 && gy === 2) ||
    (gx === 10 && gy === 3) ||
    (gx === 11 && gy === 3) ||
    (gx === 12 && gy === 4) ||
    (gx === 2 && gy === 5);
  if (isMountain) return { type: 'mountain', elev: 11, dist };

  // Imperial Highways linking Capital (8,8) to unlocked regional cities!
  const lv = state.settlementLevels;
  const onWestRoad = lv.granary_town > 0 && gy === 9 && gx >= 4 && gx <= 8;
  const onNorthAcademyRoad = lv.academy_hill > 0 && ((gx === 6 && gy >= 5 && gy <= 8) || (gy === 5 && gx >= 5 && gx <= 6));
  const onFortRoad = lv.fortress_north > 0 && ((gx === 9 && gy >= 5 && gy <= 8) || (gy === 5 && gx >= 9 && gx <= 10));
  const onPortRoad = lv.port_east > 0 && ((gx === 8 && gy >= 8 && gy <= 11) || (gy === 11 && gx >= 8 && gx <= 12));
  if (onWestRoad || onNorthAcademyRoad || onFortRoad || onPortRoad) {
    return { type: 'road', elev: 4, dist };
  }

  // Central Capital Highland Plateau & Academy Ridge
  if ((gx >= 7 && gx <= 9 && gy >= 7 && gy <= 9) || (gx >= 4 && gx <= 6 && gy >= 4 && gy <= 6)) {
    return { type: 'hill', elev: 8, dist };
  }

  // Fertile Western Agricultural Plains around Westvale Granary
  if (gx >= 2 && gx <= 5 && gy >= 8 && gy <= 11) {
    return { type: 'farm', elev: 4, dist };
  }

  // Warm Golden Steppe plains in far Southwest
  if (gx <= 5 && gy >= 11) {
    return { type: 'steppe', elev: 4, dist };
  }

  return { type: 'grass', elev: 4, dist };
}

export function renderCitySandbox(
  buf: PixelBuffer,
  state: GameState,
  timeSec: number,
  panX = 0,
  panY = 0
): void {
  const age = state.ageIndex;
  const radius = state.territoryRadius;
  const techs = new Set(state.unlockedTechIds);
  const lv = state.settlementLevels;

  // 1. Continental deep verdant background (NO empty ocean void!)
  buf.clear(BG_LAND);

  // 2. Render 17x17 Continental Isometric Terrain back-to-front
  for (let sum = 0; sum <= (GRID - 1) * 2; sum++) {
    for (let gx = 0; gx < GRID; gx++) {
      const gy = sum - gx;
      if (gy < 0 || gy >= GRID) continue;
      const info = getTileInfo(gx, gy, state);
      const unlocked = info.dist <= radius;

      const [sx, sy] = isoToScreen(gx, gy, info.elev, panX, panY);
      if (sx < -32 || sx > SANDBOX_W + 32 || sy < -32 || sy > SANDBOX_H + 32) continue;

      const checker = (gx + gy) % 2 === 0;
      drawIsoTileBlock(
        buf,
        sx,
        sy,
        info.type === 'sea' ? 2 : info.elev + 3,
        info.type,
        checker,
        age,
        unlocked,
        techs.has('irrigation'),
        timeSec
      );

      // Golden dotted national frontier border around settled continental territory!
      if (unlocked && info.type !== 'sea' && info.dist >= radius - 0.9) {
        buf.fillRect(sx - 2, sy + 5, 4, 1, BORDER_GOLD);
      }
    }
  }

  // 3. Draw Stone Bridges where roads cross the Continental River!
  if (lv.fortress_north > 0) drawIsoBridge(buf, 9, 5, age, panX, panY);
  if (lv.port_east > 0) drawIsoBridge(buf, 11, 10, age, panX, panY);

  // 4. Painter-Sorted Structures, Multiple Cities, Forests, Mountains, Caravans & Frontier Fog
  const drawQueue: { depth: number; draw: () => void }[] = [];

  // Billowing continental frontier fog clouds on unexplored outer provinces
  for (let gx = 0; gx < GRID; gx++) {
    for (let gy = 0; gy < GRID; gy++) {
      const dist = Math.hypot(gx - CENTER, gy - CENTER);
      if (dist > radius + 0.25 && dist <= radius + 4.5 && (gx + gy) % 2 === 0) {
        drawQueue.push({
          depth: gx + gy + 1.2,
          draw: () => {
            const [cx, cy] = isoToScreen(gx, gy, 10, panX, panY);
            if (cx < -20 || cx > SANDBOX_W + 20 || cy < -20 || cy > SANDBOX_H + 20) return;
            const drift = Math.round(Math.sin(timeSec * 0.8 + gx + gy) * 3);
            buf.fillEllipse(cx + drift, cy + 2, 16, 7, FOG_SHADE);
            buf.fillEllipse(cx + drift - 3, cy, 14, 6, FOG_CLOUD);
            buf.fillEllipse(cx + drift + 5, cy - 2, 10, 5, FOG_CLOUD);
          },
        });
      }
    }
  }

  // Mountain Range Peaks
  const mountainSpots: [number, number, number][] = [
    [3, 3, 18], [4, 2, 22], [5, 2, 19], [8, 2, 20], [9, 2, 24], [10, 3, 18], [11, 3, 16], [12, 4, 15], [2, 5, 16],
  ];
  mountainSpots.forEach(([mx, my, mh]) => {
    const dist = Math.hypot(mx - CENTER, my - CENTER);
    if (dist <= radius + 2.0) {
      drawQueue.push({ depth: mx + my + 0.2, draw: () => drawMountainPeak(buf, mx, my, mh, panX, panY) });
    }
  });

  // Continental Forests (cypress & oak clusters across wild & settled plains)
  const forestSpots: [number, number][] = [
    [6, 7], [7, 6], [6, 10], [9, 9], [3, 6], [3, 7], [7, 11], [10, 9], [11, 6], [12, 7], [5, 12], [6, 12], [9, 12], [11, 8], [2, 8],
  ];
  forestSpots.forEach(([tx, ty], i) => {
    const info = getTileInfo(tx, ty, state);
    if (info.type !== 'sea' && info.type !== 'river' && info.type !== 'road' && info.dist <= radius + 0.5) {
      drawQueue.push({
        depth: tx + ty + 0.18,
        draw: () => drawIsoTreeCluster(buf, tx, ty, info.elev, i % 2 === 0, panX, panY),
      });
    }
  });

  // ===== SETTLEMENT 1: RIVERHEART CAPITAL (8,8) =====
  drawQueue.push({
    depth: 16.6,
    draw: () =>
      drawCapitalCity(
        buf,
        8,
        8,
        9,
        age,
        techs.has('bastion_keep') || age >= 3,
        techs.has('printing_press') || age >= 4,
        timeSec,
        state.heroicSpirits.length > 0,
        panX,
        panY
      ),
  });

  // Surrounding Capital Suburb Blocks (grow organically with population!)
  const capSuburbs: [number, number][] = [[7, 8], [8, 9], [7, 9], [9, 8], [7, 7]];
  const capHouses = Math.min(capSuburbs.length, Math.max(2, Math.floor(Math.log10(Math.max(100, state.population)) * 1.4)));
  for (let i = 0; i < capHouses; i++) {
    const [hx, hy] = capSuburbs[i];
    drawQueue.push({ depth: hx + hy + 0.35, draw: () => drawHouseCluster(buf, hx, hy, 8, age, i, panX, panY) });
  }

  // Capital Walls (Bronze -> Marble -> Imperial Stone)
  const wallStage = techs.has('bastion_keep') || age >= 3 ? 4 : techs.has('marble_ramparts') || age >= 2 ? 3 : techs.has('bronze_wall') || age >= 1 ? 2 : 0;
  if (wallStage >= 2) {
    drawQueue.push({ depth: 17.8, draw: () => drawIsoWallSegment(buf, 7, 10, 5, wallStage, 'se', true, panX, panY) });
    drawQueue.push({ depth: 18.8, draw: () => drawIsoWallSegment(buf, 8, 10, 5, wallStage, 'se', true, panX, panY) });
  }

  // ===== SETTLEMENT 2: WESTVALE GRANARY TOWN (4,9) =====
  if (lv.granary_town > 0) {
    drawQueue.push({
      depth: 13.5,
      draw: () => drawGranaryTown(buf, 4, 9, 4, age, techs.has('steam_foundry'), timeSec, panX, panY),
    });
    drawQueue.push({ depth: 12.5, draw: () => drawHouseCluster(buf, 3, 9, 4, age, 2, panX, panY) });
    drawQueue.push({ depth: 14.4, draw: () => drawHouseCluster(buf, 4, 10, 4, age, 3, panX, panY) });
  } else if (techs.has('hearth_farming')) {
    drawQueue.push({ depth: 15.2, draw: () => drawFarmSilo(buf, 6, 9, 4, panX, panY) });
  }

  // ===== SETTLEMENT 3: LYCEUM RIDGE ACADEMY CITY (5,5) =====
  if (lv.academy_hill > 0 || techs.has('stone_circle') || techs.has('clay_script')) {
    const acadStage = techs.has('observatory') || age >= 4 ? 3 : lv.academy_hill > 0 || techs.has('clay_script') ? 2 : 1;
    drawQueue.push({
      depth: 10.6,
      draw: () => drawAcademyCity(buf, 5, 5, 10, acadStage, timeSec, panX, panY),
    });
    if (lv.academy_hill > 0) {
      drawQueue.push({ depth: 11.4, draw: () => drawHouseCluster(buf, 5, 6, 8, Math.max(2, age), 4, panX, panY) });
    }
  }

  // Stone Aqueduct linking Academy Ridge to Capital!
  if (techs.has('aqueduct') || age >= 2) {
    drawQueue.push({ depth: 12.1, draw: () => drawAqueduct(buf, 6, 6, 7, 7, panX, panY) });
  }

  // ===== SETTLEMENT 4: IRONPASS NORTHERN FORTRESS (10,5) =====
  if (lv.fortress_north > 0 || techs.has('flint_spears')) {
    drawQueue.push({
      depth: 15.6,
      draw: () => drawNorthernFortress(buf, 10, 5, 8, lv.fortress_north > 0 ? Math.max(2, age) : 0, timeSec, panX, panY),
    });
  }

  // ===== SETTLEMENT 5: SUNBAY GRAND PORT (12,11) =====
  if (lv.port_east > 0) {
    drawQueue.push({
      depth: 23.4,
      draw: () => drawEasternPortCity(buf, 12, 11, 3, age, techs.has('lighthouse') || age >= 2, timeSec, panX, panY),
    });
    drawQueue.push({
      depth: 25.0,
      draw: () => drawHarborShips(buf, age, techs.has('cannon_armada') || age >= 4, timeSec, panX, panY),
    });
  }

  // Traveling Trade Caravans & Citizens moving along the Continental Highways between Cities!
  const travelerCount = Math.min(24, 5 + Object.values(lv).filter((v) => v > 0).length * 4);
  for (let i = 0; i < travelerCount; i++) {
    const prog = (timeSec * (0.22 + (i % 3) * 0.08) + i * 0.27) % 2;
    const t = prog < 1 ? prog : 2 - prog;
    let gx = 7.4 + t * 1.4;
    let gy = 8.4;
    if (i % 4 === 1 && lv.granary_town > 0) {
      gx = 4.2 + t * 3.8;
      gy = 9.0;
    } else if (i % 4 === 2 && lv.fortress_north > 0) {
      gx = 8.8 + t * 1.2;
      gy = 5.4 + (1 - t) * 2.6;
    } else if (i % 4 === 3 && lv.port_east > 0) {
      gx = 8.5 + t * 3.3;
      gy = 11.0;
    }
    drawQueue.push({
      depth: gx + gy + 0.55,
      draw: () => {
        const [px, py] = isoToScreen(gx, gy, 5, panX, panY);
        const col = i % 3 === 0 ? MAT_CRIMSON.top : i % 3 === 1 ? MAT_BLUE.top : MAT_GOLD.left;
        buf.setPixel(px, py - 3, hexToRgba('#f6d2ad'));
        buf.fillRect(px, py - 2, 2, 2, col);
        buf.setPixel(px, py, SHADOW);
      },
    });
  }

  drawQueue.sort((a, b) => a.depth - b.depth);
  for (const item of drawQueue) item.draw();

  // 5. Expanding Shockwave VFX when Tech Unlocked / Era Up / Settlement Founded!
  if (state.mapPulseTimer > 0) {
    const pos = getSettlementScreenPos(state.mapPulseSettlement, panX, panY);
    const prog = 1 - state.mapPulseTimer / 2.0;
    const rx = Math.round(14 + prog * 72);
    const ry = Math.round(rx * 0.5);
    const alpha = Math.max(0, Math.round((1 - prog) * 220));
    drawIsoDiamondRing(buf, pos.x, pos.y + 12, rx * 2, ry * 2, hexToRgba('#fef08a', alpha));
    drawIsoDiamondRing(buf, pos.x, pos.y + 12, Math.max(4, rx * 2 - 8), Math.max(2, ry * 2 - 4), hexToRgba('#38bdf8', Math.round(alpha * 0.85)));
  }

  // 6. Crisis VFX over affected Settlement
  if (state.activeCrisis) {
    const pos = getSettlementScreenPos(state.activeCrisis.settlement, panX, panY);
    if (state.activeCrisis.type === 'plague') {
      for (let i = 0; i < 12; i++) {
        buf.fillCircle(pos.x - 16 + ((i * 7) % 32), pos.y + 6 + Math.sin(timeSec * 3 + i) * 4, 3.5, hexToRgba('#22c55e', 115));
      }
    } else if (state.activeCrisis.type === 'raid') {
      for (let i = 0; i < 8; i++) {
        const fh = 4 + (Math.floor(timeSec * 12 + i) % 5);
        buf.fillRect(pos.x - 12 + (i % 4) * 7, pos.y + 8 - fh, 3, fh, i % 2 === 0 ? hexToRgba('#f97316') : MAT_GOLD.top);
      }
    }
  }
}

// =========================================================================
// Isometric Primitives & Multi-Settlement Landmarks
// =========================================================================

function drawIsoDiamond(buf: PixelBuffer, cx: number, cy: number, w: number, h: number, color: RGBA): void {
  const hw = w / 2;
  const hh = h / 2;
  for (let dy = -Math.floor(hh); dy <= Math.floor(hh); dy++) {
    const span = Math.round(hw * (1 - Math.abs(dy) / hh));
    if (span <= 0) continue;
    buf.fillRect(cx - span, cy + dy, span * 2, 1, color);
  }
}

function drawIsoDiamondRing(buf: PixelBuffer, cx: number, cy: number, w: number, h: number, color: RGBA): void {
  const hw = Math.round(w / 2);
  const hh = Math.round(h / 2);
  buf.drawLine(cx, cy - hh, cx + hw, cy, color);
  buf.drawLine(cx + hw, cy, cx, cy + hh, color);
  buf.drawLine(cx, cy + hh, cx - hw, cy, color);
  buf.drawLine(cx - hw, cy, cx, cy - hh, color);
}

function drawIsoTileBlock(
  buf: PixelBuffer,
  cx: number,
  cy: number,
  height: number,
  type: TileType,
  checker: boolean,
  age: number,
  unlocked: boolean,
  hasIrrigation: boolean,
  timeSec: number
): void {
  const hw = TILE_W / 2;
  const hh = TILE_H / 2;
  if (type !== 'sea') {
    const lCol = type === 'river' ? SEA_DEEP : CLIFF_L;
    const rCol = type === 'river' ? SEA_DEEP : CLIFF_R;
    for (let dx = -hw; dx < 0; dx++) {
      buf.fillRect(cx + dx, cy + Math.round((1 + dx / hw) * hh), 1, height, lCol);
    }
    for (let dx = 0; dx < hw; dx++) {
      buf.fillRect(cx + dx, cy + Math.round((1 - dx / hw) * hh), 1, height, rCol);
    }
  }

  let topCol = !unlocked ? WILD_LAND : checker ? GRASS_A : GRASS_B;
  if (type === 'sea') topCol = checker ? SEA_DEEP : SEA_SHALLOW;
  else if (unlocked) {
    if (type === 'coast') topCol = SAND_TOP;
    else if (type === 'steppe') topCol = checker ? STEPPE_A : STEPPE_B;
    else if (type === 'hill') topCol = checker ? HILL_TOP : GRASS_HI;
    else if (type === 'mountain') topCol = CLIFF_L;
    else if (type === 'river') topCol = RIVER_COL;
    else if (type === 'farm') topCol = hasIrrigation ? hexToRgba('#aacd4e') : hexToRgba('#86aa4d');
    else if (type === 'road') topCol = age >= 2 ? ROAD_STONE : ROAD_DIRT;
  }

  drawIsoDiamond(buf, cx, cy, TILE_W, TILE_H, topCol);

  if (unlocked && type === 'farm') {
    const furrow = hasIrrigation ? MAT_THATCH.top : MAT_THATCH.left;
    buf.drawLine(cx - 6, cy - 1, cx + 2, cy - 4, furrow);
    buf.drawLine(cx - 3, cy + 1, cx + 5, cy - 2, furrow);
    if (hasIrrigation) buf.drawLine(cx - 1, cy + 2, cx + 6, cy - 1, RIVER_HI);
  } else if (type === 'river' && unlocked) {
    const sh = Math.floor(timeSec * 4) % 3;
    buf.drawLine(cx - 3 + sh, cy - 1, cx + 2 + sh, cy + 1, RIVER_HI);
  } else if (type === 'coast') {
    buf.drawLine(cx, cy + hh, cx + hw - 2, cy + 1, SEA_FOAM);
  }
}

function drawIsoBox(
  buf: PixelBuffer,
  cx: number,
  cy: number,
  halfW: number,
  halfH: number,
  height: number,
  mat: { top: RGBA; left: RGBA; right: RGBA },
  castShadow = true
): void {
  if (castShadow) drawIsoDiamond(buf, cx + 2, cy + 2, halfW * 2 + 3, halfH * 2 + 2, SHADOW);
  const topY = cy - height;
  for (let dx = -halfW; dx < 0; dx++) {
    buf.fillRect(cx + dx, topY + Math.round(((dx + halfW) / halfW) * halfH), 1, height, mat.left);
  }
  for (let dx = 0; dx <= halfW; dx++) {
    buf.fillRect(cx + dx, topY + Math.round((1 - dx / halfW) * halfH), 1, height, mat.right);
  }
  drawIsoDiamond(buf, cx, topY, halfW * 2, halfH * 2, mat.top);
}

function drawIsoPyramidRoof(
  buf: PixelBuffer,
  cx: number,
  baseY: number,
  halfW: number,
  halfH: number,
  peakH: number,
  mat: { top: RGBA; left: RGBA; right: RGBA }
): void {
  const apexY = baseY - peakH;
  buf.fillTriangle(cx - halfW, baseY, cx, baseY + halfH, cx, apexY, mat.left);
  buf.fillTriangle(cx + halfW, baseY, cx, baseY + halfH, cx, apexY, mat.right);
  buf.fillTriangle(cx - halfW, baseY, cx, baseY - halfH, cx, apexY, mat.top);
}

function drawMountainPeak(buf: PixelBuffer, gx: number, gy: number, peakH: number, panX: number, panY: number): void {
  const [sx, sy] = isoToScreen(gx, gy, 11, panX, panY);
  buf.fillTriangle(sx - 14, sy + 2, sx, sy + 7, sx, sy - peakH, CLIFF_L);
  buf.fillTriangle(sx + 14, sy + 2, sx, sy + 7, sx, sy - peakH, CLIFF_R);
  buf.fillTriangle(sx - 4, sy - peakH + 6, sx, sy - peakH + 8, sx, sy - peakH, MAT_MARBLE.top);
  buf.fillTriangle(sx + 4, sy - peakH + 6, sx, sy - peakH + 8, sx, sy - peakH, MAT_MARBLE.right);
}

function drawIsoTreeCluster(buf: PixelBuffer, gx: number, gy: number, elev: number, isCypress: boolean, panX: number, panY: number): void {
  const [sx, sy] = isoToScreen(gx, gy, elev, panX, panY);
  for (const [ox, oy] of [[-4, -1], [4, 1], [0, -3]] as [number, number][]) {
    const x = sx + ox;
    const y = sy + oy;
    buf.fillRect(x, y - 1, 1, 2, MAT_WOOD.right);
    if (isCypress) {
      buf.fillRect(x - 1, y - 5, 3, 4, GRASS_DARK);
      buf.fillRect(x - 1, y - 6, 2, 3, GRASS_HI);
    } else {
      buf.fillCircle(x, y - 3, 2.5, GRASS_DARK);
      buf.fillCircle(x - 1, y - 4, 1.8, GRASS_HI);
    }
  }
}

function drawIsoBridge(buf: PixelBuffer, gx: number, gy: number, age: number, panX: number, panY: number): void {
  const [sx, sy] = isoToScreen(gx, gy, 4, panX, panY);
  drawIsoBox(buf, sx, sy, 8, 4, 2, age >= 2 ? MAT_MARBLE : MAT_WOOD, false);
}

function drawAqueduct(buf: PixelBuffer, gx0: number, gy0: number, gx1: number, gy1: number, panX: number, panY: number): void {
  const [x0, y0] = isoToScreen(gx0, gy0, 8, panX, panY);
  const [x1, y1] = isoToScreen(gx1, gy1, 9, panX, panY);
  for (let i = 0; i <= 3; i++) {
    const t = i / 3;
    const px = Math.round(x0 + (x1 - x0) * t);
    const py = Math.round(y0 + (y1 - y0) * t);
    buf.fillRect(px - 1, py - 8, 3, 9, MAT_MARBLE.right);
    buf.fillRect(px - 1, py - 8, 1, 9, MAT_MARBLE.left);
  }
  buf.drawLine(x0, y0 - 8, x1, y1 - 8, MAT_MARBLE.top);
  buf.drawLine(x0, y0 - 9, x1, y1 - 9, RIVER_HI);
}

function drawCapitalCity(
  buf: PixelBuffer,
  gx: number,
  gy: number,
  elev: number,
  age: number,
  hasCastleKeep: boolean,
  hasGoldenDome: boolean,
  timeSec: number,
  hasSsrSpirit: boolean,
  panX: number,
  panY: number
): void {
  const [sx, sy] = isoToScreen(gx, gy, elev, panX, panY);
  if (hasSsrSpirit) {
    const ox = sx + Math.round(Math.cos(timeSec * 2.4) * 15);
    const oy = sy - 28 + Math.round(Math.sin(timeSec * 2.4) * 3);
    buf.fillCircle(ox, oy, 2.2, hexToRgba('#fde047', 210));
  }
  if (hasGoldenDome) {
    drawIsoBox(buf, sx, sy + 2, 20, 10, 4, MAT_STONE);
    drawIsoBox(buf, sx, sy - 2, 18, 9, 11, MAT_MARBLE, false);
    drawIsoBox(buf, sx - 14, sy - 4, 5, 3, 12, MAT_MARBLE, false);
    drawIsoPyramidRoof(buf, sx - 14, sy - 16, 6, 3, 5, MAT_BLUE);
    drawIsoBox(buf, sx + 14, sy - 4, 5, 3, 12, MAT_MARBLE, false);
    drawIsoPyramidRoof(buf, sx + 14, sy - 16, 6, 3, 5, MAT_BLUE);
    drawIsoBox(buf, sx, sy - 13, 10, 5, 5, MAT_MARBLE, false);
    for (let dy = -8; dy <= 0; dy++) {
      for (let dx = -8; dx <= 8; dx++) {
        if (dx * dx + dy * dy <= 64) {
          buf.setPixel(sx + dx, sy - 18 + dy, dx < 2 && dy < -2 ? MAT_GOLD.top : dx < 2 ? MAT_GOLD.left : MAT_GOLD.right);
        }
      }
    }
    buf.fillRect(sx - 1, sy - 31, 2, 5, MAT_GOLD.top);
  } else if (hasCastleKeep) {
    drawIsoBox(buf, sx, sy + 1, 17, 8, 12, MAT_STONE);
    drawIsoBox(buf, sx - 13, sy - 2, 5, 3, 16, MAT_STONE, false);
    drawIsoPyramidRoof(buf, sx - 13, sy - 18, 6, 3, 6, MAT_BLUE);
    drawIsoBox(buf, sx + 13, sy - 2, 5, 3, 16, MAT_STONE, false);
    drawIsoPyramidRoof(buf, sx + 13, sy - 18, 6, 3, 6, MAT_BLUE);
    drawIsoBox(buf, sx, sy - 11, 8, 4, 12, MAT_MARBLE, false);
    drawIsoPyramidRoof(buf, sx, sy - 23, 10, 5, 8, MAT_CRIMSON);
    const wv = Math.floor(timeSec * 6) % 2;
    buf.drawLine(sx, sy - 31, sx, sy - 37, MAT_GOLD.left);
    buf.fillRect(sx + 1, sy - 37 + wv, 6, 3, MAT_CRIMSON.top);
  } else if (age === 2) {
    drawIsoBox(buf, sx, sy + 1, 18, 9, 3, MAT_MARBLE);
    drawIsoBox(buf, sx, sy - 2, 15, 7, 11, MAT_MARBLE, false);
    for (let i = -12; i <= -2; i += 4) buf.fillRect(sx + i, sy - 12 + Math.round(((i + 15) / 15) * 7), 2, 9, DARK);
    drawIsoPyramidRoof(buf, sx, sy - 13, 17, 8, 9, MAT_TERRA);
  } else if (age === 1) {
    drawIsoBox(buf, sx, sy, 16, 8, 6, MAT_CLAY);
    drawIsoBox(buf, sx, sy - 6, 11, 5, 5, MAT_CLAY, false);
    drawIsoBox(buf, sx, sy - 11, 7, 4, 4, MAT_THATCH, false);
  } else {
    drawIsoBox(buf, sx, sy, 14, 7, 3, MAT_CLAY);
    drawIsoPyramidRoof(buf, sx - 2, sy - 3, 10, 5, 12, MAT_THATCH);
    buf.fillRect(sx - 1, sy - 5, 3, 5, DARK);
    const fh = 3 + (Math.floor(timeSec * 9) % 3);
    buf.fillRect(sx + 9, sy - 2, 4, 2, MAT_WOOD.right);
    buf.fillRect(sx + 10, sy - 2 - fh, 2, fh, hexToRgba('#f97316'));
  }
}

function drawGranaryTown(buf: PixelBuffer, gx: number, gy: number, elev: number, age: number, hasSteam: boolean, timeSec: number, panX: number, panY: number): void {
  const [sx, sy] = isoToScreen(gx, gy, elev, panX, panY);
  if (hasSteam || age >= 4) {
    drawIsoBox(buf, sx, sy, 11, 5, 10, MAT_BRICK);
    drawIsoBox(buf, sx - 6, sy - 8, 3, 2, 12, MAT_BRICK, false);
    const rise = Math.floor(timeSec * 8) % 10;
    buf.fillCircle(sx - 6 + Math.floor(rise * 0.4), sy - 21 - rise, 3, hexToRgba('#e2e8f0', 180));
  } else {
    drawIsoBox(buf, sx, sy, 7, 4, 12, MAT_MARBLE);
    drawIsoPyramidRoof(buf, sx, sy - 12, 8, 4, 5, MAT_TERRA);
    const phase = Math.floor(timeSec * 4) % 2;
    const cx = sx - 4;
    const cy = sy - 8;
    if (phase === 0) {
      buf.drawLine(cx - 7, cy, cx + 7, cy, MAT_WOOD.left);
      buf.drawLine(cx, cy - 7, cx, cy + 7, MAT_WOOD.left);
    } else {
      buf.drawLine(cx - 5, cy - 5, cx + 5, cy + 5, MAT_WOOD.left);
      buf.drawLine(cx - 5, cy + 5, cx + 5, cy - 5, MAT_WOOD.left);
    }
  }
}

function drawFarmSilo(buf: PixelBuffer, gx: number, gy: number, elev: number, panX: number, panY: number): void {
  const [sx, sy] = isoToScreen(gx, gy, elev, panX, panY);
  drawIsoBox(buf, sx, sy, 6, 3, 5, MAT_CLAY);
  drawIsoPyramidRoof(buf, sx, sy - 5, 7, 3, 4, MAT_THATCH);
}

function drawAcademyCity(buf: PixelBuffer, gx: number, gy: number, elev: number, stage: number, timeSec: number, panX: number, panY: number): void {
  const [sx, sy] = isoToScreen(gx, gy, elev, panX, panY);
  if (stage === 1) {
    buf.fillRect(sx - 6, sy - 7, 3, 8, MAT_STONE.left);
    buf.fillRect(sx + 3, sy - 6, 3, 7, MAT_STONE.right);
    buf.fillRect(sx - 7, sy - 9, 14, 2, MAT_STONE.top);
  } else if (stage === 2) {
    drawIsoBox(buf, sx, sy, 12, 6, 8, MAT_MARBLE);
    drawIsoPyramidRoof(buf, sx, sy - 8, 13, 6, 6, MAT_BLUE);
  } else {
    drawIsoBox(buf, sx, sy, 13, 6, 9, MAT_MARBLE);
    for (let dy = -6; dy <= 0; dy++) {
      for (let dx = -6; dx <= 6; dx++) {
        if (dx * dx + dy * dy <= 36) buf.setPixel(sx + dx, sy - 10 + dy, dx < 1 ? MAT_BLUE.left : MAT_BLUE.right);
      }
    }
    buf.drawLine(sx + 2, sy - 12, sx + 9, sy - 18, MAT_GOLD.top);
  }
  if (stage >= 2 && Math.floor(timeSec * 3) % 2 === 0) buf.setPixel(sx, sy - 20, hexToRgba('#38bdf8'));
}

function drawNorthernFortress(buf: PixelBuffer, gx: number, gy: number, elev: number, stage: number, timeSec: number, panX: number, panY: number): void {
  const [sx, sy] = isoToScreen(gx, gy, elev, panX, panY);
  const mat = stage === 0 ? MAT_WOOD : MAT_STONE;
  drawIsoBox(buf, sx, sy, 12, 6, stage >= 2 ? 11 : 6, mat);
  drawIsoPyramidRoof(buf, sx, sy - (stage >= 2 ? 11 : 6), 13, 6, 5, stage >= 2 ? MAT_CRIMSON : MAT_THATCH);
  if (stage >= 2) {
    drawIsoBox(buf, sx + 9, sy - 2, 5, 3, 16, MAT_STONE, false);
    const wv = Math.floor(timeSec * 5) % 2;
    buf.fillRect(sx + 9, sy - 21 + wv, 6, 2, MAT_CRIMSON.top);
  }
}

function drawEasternPortCity(buf: PixelBuffer, gx: number, gy: number, elev: number, age: number, hasLighthouse: boolean, timeSec: number, panX: number, panY: number): void {
  const [sx, sy] = isoToScreen(gx, gy, elev, panX, panY);
  const mat = age >= 2 ? MAT_MARBLE : MAT_WOOD;
  drawIsoBox(buf, sx, sy, 10, 5, 6, MAT_MARBLE);
  drawIsoPyramidRoof(buf, sx, sy - 6, 11, 5, 4, MAT_TERRA);
  drawIsoBox(buf, sx + 14, sy + 7, 10, 5, 3, mat);
  if (hasLighthouse) {
    drawIsoBox(buf, sx - 6, sy, 4, 2, 16, MAT_MARBLE);
    drawIsoBox(buf, sx - 6, sy - 16, 3, 2, 3, MAT_CRIMSON, false);
    const glow = Math.floor(timeSec * 4) % 2 === 0 ? MAT_GOLD.top : MAT_GOLD.left;
    buf.fillCircle(sx - 6, sy - 21, 2.5, glow);
  }
}

function drawHouseCluster(buf: PixelBuffer, gx: number, gy: number, elev: number, age: number, variant: number, panX: number, panY: number): void {
  const [sx, sy] = isoToScreen(gx, gy, elev, panX, panY);
  for (const [ox, oy] of [[-5, -2], [5, 1]] as [number, number][]) {
    const hx = sx + ox;
    const hy = sy + oy;
    if (age === 0) drawIsoPyramidRoof(buf, hx, hy, 4, 2, 6, MAT_THATCH);
    else if (age === 1) drawIsoBox(buf, hx, hy, 4, 2, 4, MAT_CLAY);
    else if (age === 2) {
      drawIsoBox(buf, hx, hy, 4, 2, 5, MAT_MARBLE);
      drawIsoPyramidRoof(buf, hx, hy - 5, 5, 2, 3, variant % 2 === 0 ? MAT_TERRA : MAT_BLUE);
    } else if (age === 3) {
      drawIsoBox(buf, hx, hy, 5, 3, 7, MAT_STONE);
      drawIsoPyramidRoof(buf, hx, hy - 7, 6, 3, 4, MAT_TERRA);
    } else {
      drawIsoBox(buf, hx, hy, 5, 3, 9, MAT_BRICK);
      drawIsoDiamond(buf, hx, hy - 9, 10, 5, MAT_STONE.right);
      buf.setPixel(hx - 2, hy - 4, MAT_GOLD.top);
      buf.setPixel(hx + 2, hy - 4, MAT_GOLD.top);
    }
  }
}

function drawIsoWallSegment(buf: PixelBuffer, gx: number, gy: number, elev: number, wallStage: number, dir: 'sw' | 'se', withTower: boolean, panX: number, panY: number): void {
  const [sx, sy] = isoToScreen(gx, gy, elev, panX, panY);
  const mat = wallStage === 2 ? MAT_WOOD : wallStage === 3 ? MAT_MARBLE : MAT_STONE;
  const wallH = wallStage >= 4 ? 7 : 5;
  const slope = dir === 'se' ? 0.5 : -0.5;
  for (let dx = -12; dx <= 12; dx++) {
    const wy = Math.round(sy + dx * slope);
    buf.fillRect(sx + dx, wy - wallH, 1, wallH, dir === 'se' ? mat.left : mat.right);
    buf.setPixel(sx + dx, wy - wallH - 1, mat.top);
  }
  if (withTower) drawIsoBox(buf, sx, sy, 4, 2, wallStage >= 4 ? 12 : 9, mat, true);
}

function drawHarborShips(buf: PixelBuffer, age: number, hasGalleons: boolean, timeSec: number, panX: number, panY: number): void {
  for (let i = 0; i < 2; i++) {
    const bob = Math.round(Math.sin(timeSec * 3 + i * 2) * 1.5);
    const drift = Math.round((timeSec * 5 + i * 16) % 20);
    const [bx, by] = isoToScreen(13.6 + i * 0.7, 11.8 + i * 0.6, 0, panX, panY);
    const sx = bx + drift;
    const sy = by + bob;
    buf.fillEllipse(sx, sy + 3, 9, 3, SEA_FOAM);
    buf.fillRect(sx - 6, sy, 12, 3, MAT_WOOD.right);
    buf.fillRect(sx, sy - 9, 1, 9, MAT_WOOD.left);
    buf.fillTriangle(sx + 1, sy - 9, sx + 8, sy - 4, sx + 1, sy - 2, hasGalleons ? MAT_GOLD.top : MAT_MARBLE.top);
  }
}
