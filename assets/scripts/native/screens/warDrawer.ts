import {
  BattleGeneralVisuals,
  DIORAMA_BATTLE_H,
  DIORAMA_BATTLE_W,
  renderDioramaBattlefield,
} from '../../core/dioramaBattleRenderer';
import { BOSS_TRAITS, FORMATIONS, formatNum } from '../../core/gameData';
import {
  buildEnemyGeneralCard,
  evaluateFormationCounter,
  generateRivalBoard,
  getFormationCounterFor,
  getSpiritCombatProfile,
} from '../../core/gameEngine';
import { FormationId, PersonCard, RivalPolisDef } from '../../core/types';
import { isRewardedAdUiEnabled } from '../../core/webAdProvider';
import {
  renderWarCampaignMapPulseOverlay,
  renderWarCampaignMapStatic,
  WAR_MAP_H,
  WAR_MAP_W,
  WAR_RIVAL_NODES,
} from '../../core/warMapRenderer';
import { buildModularHeroSprite } from '../../hd2d/pixelPortraitEngine';
import { drawPixelOrnamentFrame } from '../../hd2d/pixelUiSkin';
import { createOffscreenCanvas } from '../nativeEnv';
import { NativeAppContext } from '../nativeTypes';
import {
  drawGlassPill,
  drawGlossyButton,
  drawLinearPill,
  drawShadowCard,
  drawWrappedText,
  fillRoundRect,
  fontSpec,
  strokeRoundRect,
  truncateText,
  UI_COLORS,
  wrapTextLines,
} from '../uiPrimitives';
import { drawVectorIcon, VectorIconName } from '../vectorIcons';
import { getDrawerMetrics } from './techDrawer';

const WAR_SCROLL_KEY = 'drawer:war';
const WAR_CULL_PAD = 40;
const FORMATION_ICON: Record<FormationId, VectorIconName> = {
  phalanx: 'phalanx',
  cavalry: 'cavalry',
  volley: 'volley',
};
const TIER_COLORS: Record<RivalPolisDef['tier'], readonly string[]> = {
  easy: ['#d97706', '#92400e'],
  balanced: ['#dc2626', '#7f1d1d'],
  boss: ['#7c3aed', '#312e81'],
};
const ATT_META = {
  vassal: { key: 'war.att_vassal', bg: '#dcfce7', fg: '#15803d' },
  friendly: { key: 'war.att_friendly', bg: '#e0f2fe', fg: '#0369a1' },
  hostile: { key: 'war.att_hostile', bg: '#fee2e2', fg: '#b91c1c' },
  guarded: { key: 'war.att_guarded', bg: '#f1f5f9', fg: '#475569' },
} as const;

type Surf = { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D };
let warMapStaticSurface: Surf | null = null;
let warMapSurface: Surf | null = null;
let battleSurface: Surf | null = null;
let lastWarMapStaticKey = '';
let lastWarMapPulseBucket = -1;
let lastObservedBattleCastCount = 0;
let lastObservedEnemyUltCount = 0;
const battleFullBodyCache = new Map<string, HTMLCanvasElement>();
const enemyGeneralCardCache = new Map<string, PersonCard | null>();

function getEnemyGeneralCard(id?: string): PersonCard | null {
  if (!id) return null;
  if (!enemyGeneralCardCache.has(id)) enemyGeneralCardCache.set(id, buildEnemyGeneralCard(id));
  return enemyGeneralCardCache.get(id) ?? null;
}

function getBattleFullBodySprite(card: PersonCard | null, app: NativeAppContext): HTMLCanvasElement | null {
  if (!card) return null;
  const key = `${card.uid}|${card.templateId || ''}|${app.assets.loadedCount}`;
  const hit = battleFullBodyCache.get(key);
  if (hit) return hit;
  const built = buildModularHeroSprite(card, app.assets.images);
  if (!built) return null;
  if (battleFullBodyCache.size > 32) {
    const first = battleFullBodyCache.keys().next().value;
    if (first !== undefined) battleFullBodyCache.delete(first);
  }
  battleFullBodyCache.set(key, built.canvas);
  return built.canvas;
}

const ensureSurf = (cur: Surf | null, w: number, h: number): Surf => cur ?? createOffscreenCanvas(w, h);

function addClippedHit(
  app: NativeAppContext,
  id: string,
  x: number,
  y: number,
  w: number,
  h: number,
  minY: number,
  maxY: number,
  onTap: () => void,
  minSpan = 4
): void {
  const top = Math.max(minY, y);
  const bot = Math.min(maxY, y + h);
  if (bot > top + minSpan) app.hits.addHit(id, x, top, w, bot - top, onTap);
}

function txt(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  weight: number,
  size: number,
  color: string,
  align: CanvasTextAlign = 'left',
  baseline: CanvasTextBaseline = 'middle',
  maxW?: number
): void {
  ctx.font = fontSpec(weight, size);
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = baseline;
  ctx.fillText(maxW !== undefined ? truncateText(ctx, text, maxW) : text, x, y);
}

function drawBar(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  pct: number,
  track: string,
  colors: readonly string[],
  r = h * 0.5,
  minFill = 8
): void {
  fillRoundRect(ctx, x, y, w, h, r, track);
  if (pct > 0.01) drawLinearPill(ctx, x, y, Math.max(minFill, w * pct), h, colors, { radius: r });
}

function drawRivalCrest(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  tier: RivalPolisDef['tier'],
  formation: FormationId
): void {
  drawLinearPill(ctx, x, y, size, size, TIER_COLORS[tier], {
    radius: 9,
    vertical: true,
    borderColor: tier === 'boss' ? 'rgba(253, 224, 71, 0.72)' : 'rgba(255, 255, 255, 0.34)',
    borderWidth: 1.5,
  });
  drawVectorIcon(ctx, FORMATION_ICON[formation], x + size * 0.5, y + size * 0.5, 20, '#ffffff', 2.2);
}

function drawAdActionCard(
  ctx: CanvasRenderingContext2D,
  app: NativeAppContext,
  id: string,
  x: number,
  y: number,
  w: number,
  h: number,
  label: string,
  disabled: boolean,
  minY: number,
  maxY: number,
  onTap: () => void
): void {
  ctx.save();
  if (disabled) ctx.globalAlpha = 0.46;
  drawShadowCard(ctx, x, y, w, h, {
    bg: '#ffffff',
    borderColor: '#d9e4fb',
    borderWidth: 1.2,
    radius: 11,
    shadowColor: 'rgba(24, 32, 47, 0.05)',
    shadowBlur: 6,
    shadowOffsetY: 2,
  });
  const pillW = 46;
  const pillH = 20;
  const pillX = x + w - 8 - pillW;
  const pillY = y + (h - pillH) * 0.5;
  drawLinearPill(ctx, pillX, pillY, pillW, pillH, ['#2563eb', '#1d4ed8'], { radius: 10 });
  drawVectorIcon(ctx, 'play', pillX + 12, pillY + pillH * 0.5, 8.5, '#ffffff', 1.8);
  txt(ctx, 'AD', pillX + 19, pillY + pillH * 0.5 + 0.5, 900, 9.2, '#ffffff');
  txt(ctx, label, x + 10, y + h * 0.5 + 0.5, 800, 11, UI_COLORS.ink, 'left', 'middle', pillX - x - 16);
  ctx.restore();
  if (!disabled) addClippedHit(app, id, x, y, w, h, minY, maxY, onTap);
}

export interface LiveBattleArenaSlot {
  x: number;
  y: number;
  w: number;
  h: number;
  visible: boolean;
}

const liveBattleArenaSlot: LiveBattleArenaSlot = { x: 0, y: 0, w: 0, h: 0, visible: false };

export function getLiveBattleArenaSlot(): LiveBattleArenaSlot {
  return liveBattleArenaSlot;
}

export function renderLiveBattleArenaCanvas(
  ctx: CanvasRenderingContext2D,
  app: NativeAppContext,
  w: number,
  h: number
): void {
  const b = app.state.liveBattle;
  if (!b) return;
  const spCanvas = b.activeSpiritCard ? app.getPortraitCanvas(b.activeSpiritCard, 'headshot') : null;
  const enemyGenCard = b.enemyGeneralCard ?? getEnemyGeneralCard(b.rival.enemyGeneralId);
  const visuals: BattleGeneralVisuals = {
    allyFullBody: getBattleFullBodySprite(b.activeSpiritCard, app),
    enemyPortrait: enemyGenCard ? app.getPortraitCanvas(enemyGenCard, 'headshot') : null,
    enemyFullBody: getBattleFullBodySprite(enemyGenCard, app),
    comboPartnerPortrait: b.comboPartnerCard ? app.getPortraitCanvas(b.comboPartnerCard, 'headshot') : null,
  };
  ctx.save();
  ctx.imageSmoothingEnabled = true;
  ctx.beginPath();
  ctx.roundRect(0, 0, w, h, 8);
  ctx.clip();
  ctx.scale(w / DIORAMA_BATTLE_W, h / DIORAMA_BATTLE_H);
  renderDioramaBattlefield(
    ctx,
    app.assets.get('battle_arena'),
    b,
    app.state.ageIndex,
    app.fx.timeSec,
    spCanvas,
    app.lang,
    app.assets.images,
    visuals
  );
  ctx.restore();
  drawPixelOrnamentFrame(ctx, 0, 0, w, h, b.enemyWindupTimer > 0 ? 'cta' : 'gold', {
    compact: true,
    showFiligree: false,
    showInnerLine: false,
  });
}

function renderLiveBattle(
  ctx: CanvasRenderingContext2D,
  app: NativeAppContext,
  sheetTop: number,
  sheetBottom: number,
  sheetH: number,
  padX: number,
  innerW: number,
  scrollRect: { x: number; y: number; w: number; h: number }
): void {
  const { width: vw } = app.viewport;
  const s = app.state;
  const b = s.liveBattle!;

  if (b.skillCastCount > lastObservedBattleCastCount) {
    if (lastObservedBattleCastCount > 0) app.audio.playUltCast();
    lastObservedBattleCastCount = b.skillCastCount;
  }
  if (b.enemyUltTriggerCount > lastObservedEnemyUltCount) {
    app.audio.playWarHorn();
    lastObservedEnemyUltCount = b.enemyUltTriggerCount;
  }

  const arenaW = innerW - 20;
  const arenaH = Math.round((arenaW * DIORAMA_BATTLE_H) / DIORAMA_BATTLE_W);
  const allyStatusPills: { label: string; bg: string; fg: string }[] = [];
  if (b.allyShieldTimer > 0 && b.allyShieldHp > 0.5) allyStatusPills.push({ label: `${app.tr('war.status_shield')} ${Math.ceil(b.allyShieldTimer)}s`, bg: '#e0f2fe', fg: '#0369a1' });
  if (b.allyAuraTimer > 0) allyStatusPills.push({ label: `${app.tr('war.status_aura')} ${Math.ceil(b.allyAuraTimer)}s`, bg: '#fef3c7', fg: '#b45309' });
  const enemyStatusPills: { label: string; bg: string; fg: string }[] = [];
  if (b.enemySunderTimer > 0) enemyStatusPills.push({ label: `${app.tr('war.status_sunder')} ${Math.ceil(b.enemySunderTimer)}s`, bg: '#fee2e2', fg: '#b91c1c' });
  if (b.enemyBurnTimer > 0) enemyStatusPills.push({ label: `${app.tr('war.status_burn')} ${Math.ceil(b.enemyBurnTimer)}s`, bg: '#ffedd5', fg: '#c2410c' });
  if (b.enemySlowTimer > 0) enemyStatusPills.push({ label: `${app.tr('war.status_slow')} ${Math.ceil(b.enemySlowTimer)}s`, bg: '#f3e8ff', fg: '#7e22ce' });
  if (b.bossFrenzyActive) enemyStatusPills.push({ label: app.tr('war.status_frenzy'), bg: '#fecaca', fg: '#991b1b' });
  if (b.bossBarrierHp > 0.5) enemyStatusPills.push({ label: app.tr('war.status_barrier'), bg: '#fed7aa', fg: '#9a3412' });
  const statusRowH = allyStatusPills.length > 0 || enemyStatusPills.length > 0 ? 18 : 0;
  const enemyUltRowH = b.isGreatEmpire && !b.finished ? 24 : 0;
  const liveFormRowH = b.finished ? 0 : 44;
  const ultRowH = 48;

  let summaryH = 0;
  if (b.finished) {
    ctx.font = fontSpec(600, 10.5);
    summaryH = 84;
    for (const ln of b.lines) {
      summaryH += wrapTextLines(ctx, `• ${app.t(ln)}`, arenaW - 20, 3).length * 14.5 + 2;
    }
  }

  const panelH =
    12 + 22 + 8 + arenaH + 10 + 34 + statusRowH +
    (enemyUltRowH ? 6 + enemyUltRowH : 0) +
    (liveFormRowH ? 8 + liveFormRowH : 0) +
    8 + ultRowH + (b.finished ? 10 + summaryH : 0) + 12;
  const scrollState = app.scrolls.configure(WAR_SCROLL_KEY, scrollRect, 36 + panelH);

  ctx.save();
  ctx.beginPath();
  ctx.roundRect(0, sheetTop, vw, sheetH, [6, 6, 0, 0]);
  ctx.clip();

  const panelY = sheetTop + 12 - scrollState.offset;
  drawShadowCard(ctx, padX, panelY, innerW, panelH, {
    bg: '#ffffff',
    borderColor: UI_COLORS.cardBorder,
    borderWidth: 1,
    radius: 14,
    shadowColor: 'rgba(32, 26, 16, 0.08)',
    shadowBlur: 6,
    shadowOffsetY: 3,
  });

  let cy = panelY + 12;
  const contentX = padX + 10;
  const enemyFormDef = FORMATIONS.find((f) => f.id === (b.enemyFormation ?? b.rival.formation)) ?? FORMATIONS[0];
  txt(ctx, app.tr('war.battlefield_title'), contentX, cy + 8, 900, 10.5, '#6b5a3e');
  txt(
    ctx,
    `${app.t(b.rival.name)} · ${app.t(enemyFormDef.name)}`,
    contentX + arenaW,
    cy + 8,
    900,
    9.8,
    '#b91c1c',
    'right',
    'middle',
    arenaW * 0.62
  );
  cy += 22;

  const useGpuArena = scrollState.offset <= 1 && cy >= scrollRect.y && cy + arenaH <= sheetBottom;
  // Crisp shadow lip (avoids costly per-frame software shadowBlur on full arena rect)
  fillRoundRect(ctx, contentX, cy + 4, arenaW, arenaH, 8, 'rgba(28, 20, 10, 0.24)');
  if (useGpuArena) {
    liveBattleArenaSlot.x = contentX;
    liveBattleArenaSlot.y = cy;
    liveBattleArenaSlot.w = arenaW;
    liveBattleArenaSlot.h = arenaH;
    liveBattleArenaSlot.visible = true;
    fillRoundRect(ctx, contentX, cy, arenaW, arenaH, 8, '#1e160d');
  } else {
    liveBattleArenaSlot.visible = false;
    battleSurface = ensureSurf(battleSurface, DIORAMA_BATTLE_W, DIORAMA_BATTLE_H);
    battleSurface.ctx.clearRect(0, 0, DIORAMA_BATTLE_W, DIORAMA_BATTLE_H);
    const spCanvas = b.activeSpiritCard ? app.getPortraitCanvas(b.activeSpiritCard, 'headshot') : null;
    const enemyGenCard = b.enemyGeneralCard ?? getEnemyGeneralCard(b.rival.enemyGeneralId);
    const visuals: BattleGeneralVisuals = {
      allyFullBody: getBattleFullBodySprite(b.activeSpiritCard, app),
      enemyPortrait: enemyGenCard ? app.getPortraitCanvas(enemyGenCard, 'headshot') : null,
      enemyFullBody: getBattleFullBodySprite(enemyGenCard, app),
      comboPartnerPortrait: b.comboPartnerCard ? app.getPortraitCanvas(b.comboPartnerCard, 'headshot') : null,
    };
    renderDioramaBattlefield(
      battleSurface.ctx,
      app.assets.get('battle_arena'),
      b,
      s.ageIndex,
      app.fx.timeSec,
      spCanvas,
      app.lang,
      app.assets.images,
      visuals
    );
    ctx.save();
    ctx.imageSmoothingEnabled = true;
    ctx.beginPath();
    ctx.roundRect(contentX, cy, arenaW, arenaH, 8);
    ctx.clip();
    ctx.drawImage(battleSurface.canvas, 0, 0, DIORAMA_BATTLE_W, DIORAMA_BATTLE_H, contentX, cy, arenaW, arenaH);
    ctx.restore();
    drawPixelOrnamentFrame(ctx, contentX, cy, arenaW, arenaH, b.enemyWindupTimer > 0 ? 'cta' : 'gold', {
      compact: true,
      showFiligree: false,
      showInnerLine: false,
    });
  }
  cy += arenaH + 10;

  // HP bars
  const allyPct = Math.max(0, Math.min(1, b.yourHp / Math.max(1, b.yourMaxHp)));
  const enemyPct = Math.max(0, Math.min(1, b.enemyHp / Math.max(1, b.enemyMaxHp)));
  const barW = (arenaW - 44) * 0.5;
  txt(ctx, `${app.tr('war.ally')} ${Math.round(b.yourHp)}`, contentX, cy, 800, 10, '#2563eb', 'left', 'top');
  txt(ctx, `${Math.round(b.enemyHp)} ${app.tr('war.foe')}`, contentX + arenaW, cy, 800, 10, '#dc2626', 'right', 'top');
  txt(ctx, `${b.elapsed.toFixed(0)}s`, contentX + arenaW * 0.5, cy + 16, 900, 10.5, '#9a5d0a', 'center');
  drawBar(ctx, contentX, cy + 15, barW, 10, allyPct, '#e2e8f0', ['#2563eb', '#60a5fa']);
  if (b.allyShieldHp > 0) {
    const shPct = Math.min(1, b.allyShieldHp / Math.max(1, b.yourMaxHp));
    drawLinearPill(ctx, contentX, cy + 15, Math.max(8, barW * shPct), 10, ['rgba(56,189,248,0.75)', 'rgba(186,230,253,0.9)'], { radius: 5, borderColor: '#38bdf8', borderWidth: 1 });
  }
  drawBar(
    ctx,
    contentX + arenaW - barW,
    cy + 15,
    barW,
    10,
    enemyPct,
    '#e2e8f0',
    b.enemyStunTimer > 0 ? ['#f59e0b', '#fde047'] : ['#f87171', '#dc2626']
  );
  if (b.bossBarrierHp > 0) {
    const bPct = Math.min(1, b.bossBarrierHp / Math.max(1, b.enemyMaxHp));
    drawLinearPill(ctx, contentX + arenaW - barW, cy + 15, Math.max(8, barW * bPct), 10, ['rgba(251,146,60,0.75)', 'rgba(254,215,170,0.9)'], { radius: 5, borderColor: '#f97316', borderWidth: 1 });
  }
  cy += 32;

  if (statusRowH > 0) {
    ctx.font = fontSpec(800, 7.8);
    let ax = contentX;
    for (const sp of allyStatusPills) {
      const pw = Math.min(barW, Math.ceil(ctx.measureText(sp.label).width) + 10);
      fillRoundRect(ctx, ax, cy, pw, 15, 7.5, sp.bg);
      txt(ctx, sp.label, ax + pw * 0.5, cy + 7.8, 800, 7.8, sp.fg, 'center', 'middle', pw - 4);
      ax += pw + 4;
    }
    let ex = contentX + arenaW;
    for (const ep of enemyStatusPills) {
      const pw = Math.min(barW, Math.ceil(ctx.measureText(ep.label).width) + 10);
      ex -= pw;
      fillRoundRect(ctx, ex, cy, pw, 15, 7.5, ep.bg);
      txt(ctx, ep.label, ex + pw * 0.5, cy + 7.8, 800, 7.8, ep.fg, 'center', 'middle', pw - 4);
      ex -= 4;
    }
    cy += statusRowH + 2;
  } else {
    cy += 2;
  }

  // Great Empire Enemy General Ult Gauge
  if (enemyUltRowH > 0) {
    cy += 6;
    const isWindup = b.enemyWindupTimer > 0;
    const skillName = b.rival.enemySkillName ? app.t(b.rival.enemySkillName) : app.tr('war.enemy_ult_fired');
    const eGenName = b.rival.enemyGeneralName ? app.t(b.rival.enemyGeneralName) : '';
    const bTraitDef = b.bossTrait ? BOSS_TRAITS[b.bossTrait] : null;
    const bTraitLbl = bTraitDef ? ` · ${app.t(bTraitDef.name)}` : '';
    fillRoundRect(ctx, contentX, cy, arenaW, enemyUltRowH, 7, isWindup ? '#450a0a' : '#fef2f2');
    strokeRoundRect(ctx, contentX, cy, arenaW, enemyUltRowH, 7, isWindup ? '#ef4444' : '#fecaca', isWindup ? 1.6 : 1);
    txt(
      ctx,
      eGenName ? `★ ${eGenName}${bTraitLbl} · ${skillName}` : `★ ${skillName}`,
      contentX + 8,
      cy + 8.5,
      800,
      8.8,
      isWindup ? '#fef08a' : '#991b1b',
      'left',
      'middle',
      arenaW - 60
    );
    txt(
      ctx,
      isWindup ? `⚠ ${b.enemyWindupTimer.toFixed(1)}s` : `${Math.round(b.enemyUltGauge)}%`,
      contentX + arenaW - 8,
      cy + 8.5,
      800,
      8.8,
      isWindup ? '#fca5a5' : '#dc2626',
      'right'
    );
    drawBar(
      ctx,
      contentX + 8,
      cy + 16,
      arenaW - 16,
      4,
      Math.max(0, Math.min(1, b.enemyUltGauge / 100)),
      isWindup ? 'rgba(255,255,255,0.18)' : '#fee2e2',
      isWindup ? ['#fde047', '#ef4444'] : ['#f87171', '#b91c1c'],
      2,
      6
    );
    cy += enemyUltRowH;
  }

  // Live Mid-Battle Formation Switch Strip
  if (!b.finished) {
    cy += 8;
    const fBtnW = (arenaW - 12) / 3;
    const recommended = getFormationCounterFor(b.enemyFormation ?? b.rival.formation);
    const onCd = b.formationSwitchCd > 0;

    FORMATIONS.forEach((f, idx) => {
      const fx = contentX + idx * (fBtnW + 6);
      const isCur = b.formation === f.id;
      const isRec = f.id === recommended && !isCur;
      const pulse = isRec && !onCd ? 0.55 + Math.sin(app.fx.timeSec * 8) * 0.45 : 0;
      drawShadowCard(ctx, fx, cy, fBtnW, liveFormRowH, {
        bg: isCur ? '#fff7e6' : isRec ? '#fefce8' : '#f8fafc',
        borderColor: isCur ? '#d97706' : isRec ? (onCd ? '#eab308' : '#f59e0b') : '#cbd5e1',
        borderWidth: isCur || isRec ? 1.8 : 1.1,
        radius: 9,
        shadowColor: pulse > 0 ? `rgba(245, 158, 11, ${(0.38 * pulse).toFixed(2)})` : 'rgba(32, 26, 16, 0.04)',
        shadowBlur: pulse > 0 ? 8 : 3,
        shadowOffsetY: 2,
      });
      const cx = fx + fBtnW * 0.5;
      drawVectorIcon(ctx, FORMATION_ICON[f.id], fx + 14, cy + 14, 12, isCur ? '#b45309' : isRec ? '#ca8a04' : '#64748b', 2);
      txt(ctx, app.t(f.name), fx + 24, cy + 14, 800, 9.4, isCur ? '#92400e' : UI_COLORS.ink, 'left', 'middle', fBtnW - 26);

      const subText = isCur
        ? app.tr(b.counterState === 'advantage' ? 'war.live_active_counter' : 'war.live_active')
        : onCd
        ? `${b.formationSwitchCd.toFixed(1)}s`
        : app.tr(isRec ? 'war.live_switch_counter' : 'war.live_switch');
      const subCol = isCur
        ? b.counterState === 'advantage' ? '#15803d' : '#b45309'
        : onCd ? '#94a3b8' : isRec ? '#b45309' : '#64748b';
      txt(ctx, subText, cx, cy + 31, 800, 8.3, subCol, 'center');

      if (!isCur && !onCd) {
        addClippedHit(app, `battle-live-form-${f.id}`, fx, cy, fBtnW, liveFormRowH, scrollRect.y, sheetBottom, () => {
          const res = app.engine.switchBattleFormation(f.id);
          if (!res.switched) return;
          app.selectedFormation = f.id;
          if (res.countered) {
            app.audio.playWarHorn();
            app.spawnParticles(cx, cy + 18, 14, ['#fde047', '#f59e0b', '#ffffff'], 110);
          } else {
            app.audio.playFormationSelect();
          }
          app.markDirty();
        });
      }
    });
    cy += liveFormRowH;
  }

  // SS Eternal Spirit Skill Bar
  cy += 8;
  if (!b.activeSpiritCard) {
    drawLinearPill(ctx, contentX, cy, arenaW, ultRowH, ['#334155', '#1e293b'], {
      radius: 11,
      borderColor: '#64748b',
      borderWidth: 1.3,
    });
    txt(ctx, `✦ ${app.tr('war.no_spirit_locked')}`, contentX + 11, cy + 17, 800, 10.2, '#e2e8f0', 'left', 'middle', arenaW - 22);
    txt(ctx, app.tr('war.no_spirit_banner'), contentX + 11, cy + 34, 600, 8.6, '#94a3b8', 'left', 'middle', arenaW - 22);
  } else {
    const isCharged = !b.finished && b.skillCharge >= 100;
    const isPerfect = isCharged && b.enemyWindupTimer > 0;
    const skillLabel = app.t(getSpiritCombatProfile(b.activeSpiritCard).def.skillName);
    const pulse = isPerfect
      ? 0.55 + Math.sin(app.fx.timeSec * 16) * 0.45
      : isCharged ? 0.65 + Math.sin(app.fx.timeSec * 8) * 0.35 : 0;

    drawLinearPill(
      ctx,
      contentX,
      cy,
      arenaW,
      ultRowH,
      isPerfect ? ['#dc2626', '#d97706'] : isCharged ? ['#b45309', '#d97706'] : ['#1e1b2e', '#2d1c12'],
      {
        radius: 11,
        borderColor: isPerfect ? '#fef08a' : isCharged ? '#fde047' : '#b45309',
        borderWidth: isPerfect ? 2.6 : isCharged ? 2.1 : 1.4,
        shadowColor: isPerfect
          ? `rgba(239, 68, 68, ${(0.55 * pulse).toFixed(2)})`
          : isCharged ? `rgba(251, 191, 36, ${(0.5 * pulse).toFixed(2)})` : undefined,
        shadowBlur: isPerfect ? 12 : isCharged ? 9 : 0,
      }
    );

    const comboPrefix =
      b.comboPartnerCard && b.comboBondName
        ? `🔗 ${app.t(b.comboBondName)} +${Math.round((b.comboBonusPct ?? 0.3) * 100)}% · `
        : '';
    const statusText = b.finished
      ? `✦ ${skillLabel} · ×${b.skillCastCount}`
      : isPerfect
      ? app.tr('war.perfect_counter_cta')
      : isCharged
      ? `${comboPrefix}${app.tr('war.ult_ready_cta', { sec: Math.max(0.1, b.autoCastTimer).toFixed(1) })}`
      : `✦ ${comboPrefix}${skillLabel} · ${app.tr('war.ult_charging')}`;

    txt(ctx, statusText, contentX + 11, cy + 16, 900, isPerfect ? 11.2 : 10.2, isPerfect ? '#fef9c3' : '#fef3c7', 'left', 'middle', arenaW - 64);
    txt(ctx, isPerfect ? '1.6×!' : `${Math.round(b.skillCharge)}%`, contentX + arenaW - 11, cy + 16, 900, 10.5, isPerfect ? '#ffffff' : isCharged ? '#fef08a' : '#fbbf24', 'right');
    drawBar(
      ctx,
      contentX + 11,
      cy + 31,
      arenaW - 22,
      8,
      Math.max(0, Math.min(1, b.skillCharge / 100)),
      'rgba(0,0,0,0.28)',
      isPerfect ? ['#fef08a', '#ffffff'] : isCharged ? ['#fde047', '#f59e0b'] : ['#f59e0b', '#fbbf24']
    );

    if (!b.finished) {
      addClippedHit(app, 'battle-ult-btn', contentX, cy, arenaW, ultRowH, scrollRect.y, sheetBottom, () => {
        if (b.finished || !b.activeSpiritCard) return;
        if (b.skillCharge >= 100) {
          const res = app.engine.triggerBattleActiveSkill();
          if (!res.fired) return;
          lastObservedBattleCastCount = b.skillCastCount;
          app.audio.playUltCast();
          if (res.perfectCounter) {
            app.audio.playJackpot();
            app.spawnParticles(contentX + arenaW * 0.5, cy - 40, 24, ['#fef08a', '#fbbf24', '#ef4444', '#ffffff'], 150);
          } else {
            app.spawnParticles(contentX + arenaW * 0.5, cy + ultRowH * 0.5, 14, ['#fde047', '#f59e0b'], 110);
          }
        } else {
          b.skillCharge = Math.min(100, b.skillCharge + 6);
          if (b.skillCharge >= 100) b.autoCastTimer = 2.5;
          app.audio.playClick();
          app.spawnParticles(contentX + arenaW * 0.5, cy + ultRowH * 0.5, 6, ['#fde047', '#f59e0b'], 70);
        }
        app.markDirty();
      });
    }
  }
  cy += ultRowH + 10;

  // Victory / Defeat Summary + Return CTA
  if (b.finished) {
    const boxH = summaryH - 50;
    drawShadowCard(ctx, contentX, cy, arenaW, boxH, {
      bg: b.won ? '#f0fdf4' : '#fff5f5',
      borderColor: b.won ? '#86efac' : '#fca5a5',
      borderWidth: 1.4,
      radius: 10,
      shadowBlur: 0,
    });
    txt(ctx, app.tr(b.won ? 'war.victory' : 'war.defeat'), contentX + 10, cy + 9, 900, 13, b.won ? '#15803d' : '#b91c1c', 'left', 'top');
    let ly = cy + 28;
    for (const ln of b.lines) {
      ly += drawWrappedText(ctx, `• ${app.t(ln)}`, contentX + 10, ly, arenaW - 20, 14.5, {
        color: '#334155',
        font: fontSpec(600, 10.5),
        maxLines: 3,
      }) + 2;
    }

    const btnY = cy + boxH + 10;
    const btnH = 42;
    drawGlossyButton(ctx, contentX, btnY, arenaW, btnH, {
      label: app.tr('war.return'),
      colors: b.won ? ['#16a34a', '#15803d'] : ['#df9323', '#b86c0e'],
      textColor: '#ffffff',
      borderColor: b.won ? 'rgba(187, 247, 208, 0.85)' : 'rgba(254, 240, 138, 0.75)',
      glowColor: b.won ? 'rgba(22, 163, 74, 0.35)' : 'rgba(184, 108, 14, 0.35)',
      glowBlur: 10,
      radius: 11,
      fontSize: 12.8,
      fontWeight: 900,
      vertical: true,
    });

    const hitTop = Math.max(scrollRect.y, cy - 4);
    const hitBot = Math.min(sheetBottom, Math.max(btnY + btnH + 24, sheetBottom - 4));
    if (hitBot > hitTop + 4) {
      app.hits.addHit('battle-return-btn', padX, hitTop, innerW, hitBot - hitTop, () => {
        app.audio.playClick();
        app.engine.closeLiveBattle();
        app.scrolls.reset(WAR_SCROLL_KEY);
        app.saveNow(false);
        app.markDirty();
      });
    }
  }

  app.scrolls.drawScrollbar(ctx, WAR_SCROLL_KEY);
  ctx.restore();
  strokeRoundRect(ctx, 0.5, sheetTop + 0.5, vw - 1, sheetH, [6, 6, 0, 0], 'rgba(212, 162, 76, 0.55)', 1);
}

export function renderWarDrawer(ctx: CanvasRenderingContext2D, app: NativeAppContext): void {
  const { width: vw } = app.viewport;
  const { sheetTop, sheetBottom, sheetH } = getDrawerMetrics(app);
  const s = app.state;

  if (!s.liveBattle) {
    liveBattleArenaSlot.visible = false;
    lastObservedBattleCastCount = 0;
    lastObservedEnemyUltCount = 0;
    if (s.rivalBoard.length === 0) s.rivalBoard = generateRivalBoard(s.ageIndex, app.engine.getArmyPower(), s.dynastyCount ?? 0);
    else app.engine.syncRivalBoardScale();
  }

  drawShadowCard(ctx, 0, sheetTop, vw, sheetH, {
    bg: UI_COLORS.sheetBg,
    borderColor: '#B8893A',
    borderWidth: 1.4,
    radius: [6, 6, 0, 0],
    shadowColor: 'rgba(10, 6, 3, 0.45)',
    shadowBlur: 14,
    shadowOffsetY: -4,
  });
  app.hits.addHit('war-sheet-bg', 0, sheetTop, vw, sheetH, () => {});

  const padX = 12;
  const innerW = vw - padX * 2;
  const scrollRect = { x: 0, y: sheetTop + 2, w: vw, h: sheetH - 2 };

  if (s.liveBattle) {
    renderLiveBattle(ctx, app, sheetTop, sheetBottom, sheetH, padX, innerW, scrollRect);
    return;
  }
  liveBattleArenaSlot.visible = false;

  // MODE A: Campaign Map + Formation Selector + Rival Strongholds
  const mapH = Math.round((innerW * WAR_MAP_H) / WAR_MAP_W);
  const activeSpirit = app.engine.getActiveBattleSpirit();
  const ssSpiritCount = s.heroicSpirits.filter((sp) => sp.rarity === 'SS').length;
  const spiritCombo = activeSpirit ? app.engine.getBattleComboSynergy(activeSpirit) : null;
  const powerCardH = activeSpirit ? 94 : 76;
  const formH = 56;
  const sectionRowH = 28;
  const rivalGap = 8;
  const adsEnabled = isRewardedAdUiEnabled();
  const adRowH = adsEnabled ? 40 : 0;
  const cardHeightOf = (r: RivalPolisDef) => (r.isGreatEmpire ? 168 : 112);
  const rivalsTotalH = s.rivalBoard.reduce((acc, r) => acc + cardHeightOf(r) + rivalGap, 0);
  const totalContentH = 12 + mapH + 10 + powerCardH + 9 + formH + 10 + sectionRowH + 8 + rivalsTotalH + (adsEnabled ? 6 + adRowH : 0) + 24;

  const scrollState = app.scrolls.configure(WAR_SCROLL_KEY, scrollRect, totalContentH);
  const cullTop = scrollRect.y - WAR_CULL_PAD;
  const cullBot = sheetBottom + WAR_CULL_PAD;
  const inView = (y: number, h: number) => y + h >= cullTop && y <= cullBot;

  ctx.save();
  ctx.beginPath();
  ctx.roundRect(0, sheetTop, vw, sheetH, [6, 6, 0, 0]);
  ctx.clip();

  let curY = sheetTop + 12 - scrollState.offset;

  // 1. Tactical Campaign Map
  if (inView(curY, mapH)) {
    warMapStaticSurface = ensureSurf(warMapStaticSurface, WAR_MAP_W, WAR_MAP_H);
    warMapSurface = ensureSurf(warMapSurface, WAR_MAP_W, WAR_MAP_H);
    const rivalSig = s.rivalBoard
      .slice(0, 3)
      .map((r) => `${r.id}:${r.tier}:${r.formation}:${r.isGreatEmpire ? 1 : 0}:${r.enemyGeneralId || ''}:${r.conquered ? 1 : 0}:${r.diplomacy?.tradeActive ? 1 : 0}`)
      .join(',');
    const staticKey = `${rivalSig}|${app.selectedFormation}|${app.lang}|${app.assets.loadedCount}`;
    const staticChanged = staticKey !== lastWarMapStaticKey;
    if (staticChanged) {
      lastWarMapStaticKey = staticKey;
      const enemyPortraits: Record<string, HTMLImageElement | HTMLCanvasElement | null> = {};
      for (const r of s.rivalBoard) {
        if (r.isGreatEmpire && r.enemyGeneralId) {
          const gen = getEnemyGeneralCard(r.enemyGeneralId);
          if (gen) enemyPortraits[r.enemyGeneralId] = app.getPortraitCanvas(gen, 'headshot');
        }
      }
      warMapStaticSurface.ctx.clearRect(0, 0, WAR_MAP_W, WAR_MAP_H);
      renderWarCampaignMapStatic(
        warMapStaticSurface.ctx,
        app.assets.get('continent_diorama'),
        s.rivalBoard,
        app.selectedFormation,
        app.lang,
        app.assets.images,
        enemyPortraits
      );
    }

    const pulseBucket = Math.floor(app.fx.timeSec * 15);
    if (staticChanged || pulseBucket !== lastWarMapPulseBucket) {
      lastWarMapPulseBucket = pulseBucket;
      warMapSurface.ctx.clearRect(0, 0, WAR_MAP_W, WAR_MAP_H);
      warMapSurface.ctx.imageSmoothingEnabled = false;
      warMapSurface.ctx.drawImage(warMapStaticSurface.canvas, 0, 0);
      renderWarCampaignMapPulseOverlay(warMapSurface.ctx, s.rivalBoard, app.selectedFormation, app.fx.timeSec);
    }

    fillRoundRect(ctx, padX, curY + 4, innerW, mapH, 10, 'rgba(24, 18, 10, 0.24)');
    ctx.save();
    ctx.imageSmoothingEnabled = true;
    ctx.beginPath();
    ctx.roundRect(padX, curY, innerW, mapH, 10);
    ctx.clip();
    ctx.drawImage(warMapSurface.canvas, 0, 0, WAR_MAP_W, WAR_MAP_H, padX, curY, innerW, mapH);

    const conqueredOnBoard = s.rivalBoard.filter((r) => r.conquered).length;
    const pillTxt = `${conqueredOnBoard}/${Math.max(1, s.rivalBoard.length)} · ${s.conqueredCount}`;
    ctx.font = fontSpec(800, 9.2);
    const pillW = ctx.measureText(pillTxt).width + 26;
    const pillX = padX + innerW - pillW - 8;
    const pillY = curY + 8;
    drawGlassPill(ctx, pillX, pillY, pillW, 20, {
      bg: 'rgba(15, 23, 38, 0.86)',
      borderColor: 'rgba(251, 191, 36, 0.65)',
      radius: 8,
    });
    drawVectorIcon(ctx, 'sword', pillX + 11, pillY + 10, 10, '#fde047', 2);
    txt(ctx, pillTxt, pillX + 20, pillY + 10.5, 800, 9.2, '#fef3c7');
    ctx.restore();

    drawPixelOrnamentFrame(ctx, padX, curY, innerW, mapH, 'bronze', { compact: true, showFiligree: false, showInnerLine: false });

    WAR_RIVAL_NODES.forEach((node, idx) => {
      const rival = s.rivalBoard[idx];
      if (!rival || rival.conquered) return;
      const sx = padX + (node.x / WAR_MAP_W) * innerW;
      const sy = curY + (node.y / WAR_MAP_H) * mapH;
      addClippedHit(app, `war-map-node-${idx}`, sx - 28, sy - 28, 56, 56, scrollRect.y, sheetBottom, () => {
        if (app.engine.startLiveBattle(rival.id, app.selectedFormation)) {
          app.audio.playWarHorn();
          app.scrolls.reset(WAR_SCROLL_KEY);
        } else {
          app.audio.playClick();
        }
      });
    });
  }
  curY += mapH + 10;

  // 2. Power, Strategos & SS Battle Spirit Summary
  const myPower = app.engine.getArmyPower();
  const strategos = app.engine.getCouncilCard('general');
  if (inView(curY, powerCardH)) {
    drawShadowCard(ctx, padX, curY, innerW, powerCardH, {
      bg: activeSpirit ? '#fffdf7' : '#ffffff',
      borderColor: activeSpirit ? '#f59e0b' : UI_COLORS.cardBorder,
      borderWidth: activeSpirit ? 1.4 : 1,
      radius: 13,
      shadowColor: 'rgba(32, 26, 16, 0.05)',
      shadowBlur: 6,
      shadowOffsetY: 2,
    });
    const leftW = innerW - 110;
    const lx = padX + 11;
    txt(ctx, app.tr('war.power_head'), lx, curY + 8, 700, 8.8, '#64748b', 'left', 'top', leftW);
    const pwrStr = formatNum(myPower);
    txt(ctx, pwrStr, lx, curY + 20, 900, 15.5, '#c93333', 'left', 'top');
    const pwrW = ctx.measureText(pwrStr).width;
    const stratStr = strategos ? ` · ${app.t(strategos.name)} ${strategos.currentAge}y` : ` · ${app.tr('war.militia')}`;
    txt(ctx, stratStr, lx + pwrW, curY + 24, 700, 10.5, UI_COLORS.ink, 'left', 'top', Math.max(40, leftW - pwrW));

    if (activeSpirit?.activeSkill) {
      const stripY = curY + 42;
      const stripH = 44;
      const stripW = innerW - 22;
      fillRoundRect(ctx, lx, stripY, stripW, stripH, 8, '#fffbeb');
      strokeRoundRect(ctx, lx, stripY, stripW, stripH, 8, '#f59e0b', 1.15);

      // Pixel headshot of currently deployed SS Battle Spirit (tap to open Dossier)
      const spImg = app.getPortraitCanvas(activeSpirit, 'headshot');
      const avSz = 30;
      const avX = lx + 6;
      const avY = stripY + Math.round((stripH - avSz) * 0.5);
      ctx.save();
      ctx.beginPath();
      ctx.roundRect(avX, avY, avSz, avSz, 6);
      ctx.clip();
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(spImg, 0, 0, spImg.width, spImg.height, avX, avY, avSz, avSz);
      ctx.restore();
      strokeRoundRect(ctx, avX, avY, avSz, avSz, 6, '#d97706', 1.2);

      // Right clickable Switch Spirit pill
      const swLabel = app.tr('war.spirit_switch', { count: ssSpiritCount });
      ctx.font = fontSpec(800, 8.8);
      const swW = Math.max(66, Math.min(104, Math.ceil(ctx.measureText(swLabel).width) + 14));
      const swX = lx + stripW - swW - 5;
      const swY = stripY + Math.round((stripH - 24) * 0.5);
      drawGlossyButton(ctx, swX, swY, swW, 24, {
        label: swLabel,
        colors: ['#f59e0b', '#d97706'],
        textColor: '#ffffff',
        borderColor: '#fde68a',
        radius: 6,
        fontSize: 8.6,
        fontWeight: 900,
        vertical: true,
      });

      const spProfile = getSpiritCombatProfile(activeSpirit);
      const tx = avX + avSz + 7;
      const tw = Math.max(60, swX - tx - 6);
      txt(
        ctx,
        `✦ ${app.t(activeSpirit.name)} · ${app.t(spProfile.def.badge)}`,
        tx,
        stripY + 14,
        800,
        9.1,
        '#92400e',
        'left',
        'middle',
        tw
      );
      if (spiritCombo) {
        txt(
          ctx,
          app.tr('war.spirit_combo_tag', { pct: Math.round(spiritCombo.bonusPct * 100), partner: app.t(spiritCombo.partner.name) }),
          tx,
          stripY + 31,
          800,
          8.4,
          '#9333ea',
          'left',
          'middle',
          tw
        );
      } else {
        txt(ctx, `${app.t(spProfile.def.skillName)} · ${app.t(spProfile.def.mechanicTag)}`, tx, stripY + 31, 600, 8.2, '#78350f', 'left', 'middle', tw);
      }

      addClippedHit(app, 'war-pick-spirit', lx, stripY, stripW, stripH, scrollRect.y, sheetBottom, () => {
        app.audio.playClick();
        app.openModal({ kind: 'spiritPicker' });
      });
      addClippedHit(app, 'war-spirit-dossier', avX - 2, avY - 2, avSz + 4, avSz + 4, scrollRect.y, sheetBottom, () => {
        app.audio.playClick();
        app.openDossier(activeSpirit.uid);
      });
    } else {
      fillRoundRect(ctx, lx, curY + 42, innerW - 22, 26, 7, '#fffbeb');
      strokeRoundRect(ctx, lx, curY + 42, innerW - 22, 26, 7, '#fcd34d', 1);
      txt(ctx, `✦ ${app.tr('war.no_spirit_banner')}`, lx + 6, curY + 55, 700, 8.6, '#92400e', 'left', 'middle', innerW - 34);
    }

    const rx = padX + innerW - 11;
    txt(ctx, app.tr('war.orders', { cur: s.warOrders, max: s.maxWarOrders }), rx, curY + 14, 900, 11, '#9a5d0a', 'right', 'top');
    txt(
      ctx,
      s.warOrders < s.maxWarOrders ? app.tr('war.orders_regen', { sec: s.warOrderRegenSec }) : app.tr('war.orders_full'),
      rx,
      curY + 29,
      600,
      9.2,
      '#64748b',
      'right',
      'top'
    );
  }
  curY += powerCardH + 9;

  // 3. Formation Selector Strip
  const formW = (innerW - 12) / 3;
  if (inView(curY, formH)) {
    FORMATIONS.forEach((f, idx) => {
      const fx = padX + idx * (formW + 6);
      const active = app.selectedFormation === f.id;
      drawShadowCard(ctx, fx, curY, formW, formH, {
        bg: active ? '#fff7e6' : '#ffffff',
        borderColor: active ? '#d97706' : '#dfd7c7',
        borderWidth: active ? 1.8 : 1.2,
        radius: 10,
        shadowColor: active ? 'rgba(217, 119, 6, 0.20)' : 'rgba(32, 26, 16, 0.04)',
        shadowBlur: active ? 6 : 3,
        shadowOffsetY: 2,
      });
      const cx = fx + formW * 0.5;
      drawVectorIcon(ctx, FORMATION_ICON[f.id], cx, curY + 13, 14, active ? '#9a5d0a' : '#64748b', 2.1);
      txt(ctx, app.t(f.name), cx, curY + 29, 800, 9.8, active ? '#9a5d0a' : UI_COLORS.ink, 'center', 'middle', formW - 10);
      txt(ctx, app.t(f.desc), cx, curY + 44, 700, 8.0, active ? '#b45309' : '#64748b', 'center', 'middle', formW - 8);
      addClippedHit(app, `war-form-${f.id}`, fx, curY, formW, formH, scrollRect.y, sheetBottom, () => {
        app.audio.playFormationSelect();
        app.selectedFormation = f.id;
        app.markDirty();
      });
    });
  }
  curY += formH + 10;

  // 4. Section Title + Scout Refresh
  if (inView(curY, sectionRowH)) {
    const scoutLabel = app.tr('war.scout', { left: s.scoutRefreshesFree });
    ctx.font = fontSpec(800, 10.5);
    const scoutW = Math.max(72, ctx.measureText(scoutLabel).width + 20);
    const scoutX = padX + innerW - scoutW;
    const scoutDisabled = s.scoutRefreshesFree <= 0;
    txt(ctx, app.tr('war.map_hint'), padX, curY + sectionRowH * 0.5, 800, 9.8, '#6b5a3e', 'left', 'middle', scoutX - padX - 8);
    drawLinearPill(ctx, scoutX, curY + 1, scoutW, 26, scoutDisabled ? ['#e2e8f0', '#cbd5e1'] : ['#18202f', '#0f172a'], { radius: 8 });
    txt(ctx, scoutLabel, scoutX + scoutW * 0.5, curY + 14.5, 800, 10.5, scoutDisabled ? '#94a3b8' : '#ffffff', 'center');
    if (!scoutDisabled) {
      addClippedHit(app, 'war-scout-free', scoutX, curY, scoutW, sectionRowH, scrollRect.y, sheetBottom, () => {
        app.audio.playClick();
        app.engine.scoutRefreshRivals(false);
      });
    }
  }
  curY += sectionRowH + 8;

  // 5. Rival Stronghold Cards + Diplomacy Strip
  const hasGrandTactics = app.engine.getPolicyBonus('counter_double') > 0;
  const tradeCount = app.engine.getActiveTradeRouteCount();
  const maxTrades = app.engine.getMaxTradeRoutes();
  const pactCost = app.engine.getResearchPactCost();

  s.rivalBoard.forEach((r, i) => {
    const cardH = cardHeightOf(r);
    const ry = curY;
    if (inView(ry, cardH)) {
      const isEmpire = Boolean(r.isGreatEmpire);
      const enemyForm = FORMATIONS.find((f) => f.id === r.formation) ?? FORMATIONS[0];
      const counter = evaluateFormationCounter(app.selectedFormation, r.formation, hasGrandTactics);
      const isWin = counter.state === 'advantage';
      const isLose = counter.state === 'disadvantage';
      const effectiveMy = Math.round(myPower * counter.mul);
      const barPct = Math.max(0.12, Math.min(0.92, effectiveMy / Math.max(1, effectiveMy + r.power)));

      ctx.save();
      if (r.conquered) ctx.globalAlpha = 0.6;
      drawShadowCard(ctx, padX, ry, innerW, cardH, {
        bg: !r.conquered ? (isEmpire ? '#fff7f2' : isWin ? '#f4fdf7' : r.tier === 'boss' ? '#faf5ff' : '#ffffff') : '#ffffff',
        borderColor: !r.conquered ? (isEmpire ? '#dc2626' : isWin ? '#22c55e' : r.tier === 'boss' ? '#a855f7' : '#e2d8c5') : '#e2d8c5',
        borderWidth: isEmpire ? 2 : 1.5,
        radius: 13,
        shadowColor: isEmpire ? 'rgba(185, 28, 28, 0.14)' : 'rgba(32, 26, 16, 0.06)',
        shadowBlur: isEmpire ? 8 : 6,
        shadowOffsetY: 3,
      });

      const mainAreaH = cardH - 34;
      const crestSize = isEmpire ? 54 : 42;
      const crestX = padX + 9;
      const crestY = ry + (mainAreaH - crestSize) * 0.5;
      if (isEmpire && r.enemyGeneralId) {
        const genCard = getEnemyGeneralCard(r.enemyGeneralId);
        const genPortrait = genCard ? app.getPortraitCanvas(genCard, 'headshot') : null;
        drawLinearPill(ctx, crestX - 2, crestY - 2, crestSize + 4, crestSize + 4, ['#f59e0b', '#b91c1c'], { radius: 10, vertical: true });
        if (genPortrait) {
          ctx.save();
          ctx.imageSmoothingEnabled = false;
          ctx.beginPath();
          ctx.roundRect(crestX, crestY, crestSize, crestSize, 8);
          ctx.clip();
          ctx.drawImage(genPortrait, crestX, crestY, crestSize, crestSize);
          ctx.restore();
        } else {
          drawRivalCrest(ctx, crestX, crestY, crestSize, r.tier, r.formation);
        }
        fillRoundRect(ctx, crestX + crestSize - 17, crestY + crestSize - 17, 17, 17, 5, '#7f1d1d');
        strokeRoundRect(ctx, crestX + crestSize - 17, crestY + crestSize - 17, 17, 17, 5, '#fde047', 1);
        drawVectorIcon(ctx, FORMATION_ICON[r.formation], crestX + crestSize - 8.5, crestY + crestSize - 8.5, 10, '#fef08a', 1.9);
      } else {
        drawRivalCrest(ctx, crestX, crestY, crestSize, r.tier, r.formation);
      }

      const btnW = 68;
      const btnH = isEmpire ? 36 : 32;
      const btnX = padX + innerW - 9 - btnW;
      const btnY = ry + (mainAreaH - btnH) * 0.5;
      const btnDisabled = Boolean(r.conquered) || s.warOrders <= 0;

      drawGlossyButton(ctx, btnX, btnY, btnW, btnH, {
        label: app.tr(r.conquered ? 'war.conquered' : 'war.fight'),
        colors: r.conquered ? ['#22c55e', '#15803d'] : isEmpire ? ['#dc2626', '#7f1d1d'] : r.tier === 'boss' ? ['#7c3aed', '#581c87'] : ['#dc2626', '#b91c1c'],
        textColor: isEmpire && !r.conquered ? '#fef08a' : '#ffffff',
        borderColor: r.conquered ? 'rgba(187, 247, 208, 0.8)' : isEmpire ? 'rgba(253, 224, 71, 0.92)' : r.tier === 'boss' ? 'rgba(253, 224, 71, 0.72)' : 'rgba(254, 202, 202, 0.65)',
        glowColor: r.conquered ? undefined : isEmpire ? 'rgba(220, 38, 38, 0.42)' : 'rgba(220, 38, 38, 0.30)',
        glowBlur: r.conquered ? 0 : isEmpire ? 8 : 6,
        radius: 8,
        fontSize: 10.8,
        fontWeight: 900,
        disabled: btnDisabled && !r.conquered,
        vertical: true,
      });

      const infoX = crestX + crestSize + 9;
      const infoW = Math.max(84, btnX - 10 - infoX);
      ctx.save();
      ctx.beginPath();
      ctx.rect(infoX, ry + 4, infoW, mainAreaH - 6);
      ctx.clip();

      const counterTxt = isWin ? app.tr('war.counter_win', { pct: counter.pct }) : app.tr(isLose ? 'war.counter_lose' : 'war.counter_even');
      const counterCol = isWin ? '#15803d' : isLose ? '#dc2626' : '#64748b';
      const rivalName = r.conquered ? `${app.t(r.name)} ✓` : app.t(r.name);
      const foeVal = formatNum(r.power);
      const rewTxt = app.tr('war.reward_line', { gold: r.rewardGold, packs: r.rewardPacks, tribute: r.rewardTributePerSec });

      if (isEmpire) {
        const empTag = `★ ${app.tr('war.great_empire_tag')}`;
        const bossTraitDef = r.bossTrait && r.bossTrait in BOSS_TRAITS ? BOSS_TRAITS[r.bossTrait] : null;
        const activeDoc = activeSpirit ? getSpiritCombatProfile(activeSpirit).doctrine : null;
        const spiritCounters = Boolean(bossTraitDef && activeDoc && bossTraitDef.counterDoctrines.includes(activeDoc));
        ctx.font = fontSpec(800, 8.4);
        const counterW = Math.min(infoW * 0.4, Math.ceil(ctx.measureText(counterTxt).width) + 4);
        ctx.font = fontSpec(900, 7.8);
        const tagW = Math.min(82, Math.ceil(ctx.measureText(empTag).width) + 10);
        drawLinearPill(ctx, infoX, ry + 8, tagW, 14, ['#b91c1c', '#7f1d1d'], { radius: 4, borderColor: '#f59e0b', borderWidth: 1 });
        txt(ctx, empTag, infoX + tagW * 0.5, ry + 15.5, 900, 7.8, '#fef08a', 'center', 'middle', tagW - 4);
        if (bossTraitDef) {
          const btTxt = spiritCounters ? `✓ ${app.t(bossTraitDef.name)}` : app.t(bossTraitDef.name);
          ctx.font = fontSpec(800, 7.6);
          const availBtW = infoW - tagW - counterW - 8;
          if (availBtW >= 40) {
            const btW = Math.min(availBtW, Math.ceil(ctx.measureText(btTxt).width) + 8);
            const btX = infoX + tagW + 4;
            fillRoundRect(ctx, btX, ry + 8, btW, 14, 4, spiritCounters ? '#dcfce7' : `${bossTraitDef.accent}22`);
            strokeRoundRect(ctx, btX, ry + 8, btW, 14, 4, spiritCounters ? '#22c55e' : `${bossTraitDef.accent}99`, 0.9);
            txt(ctx, btTxt, btX + btW * 0.5, ry + 15.5, 800, 7.6, spiritCounters ? '#15803d' : bossTraitDef.accent, 'center', 'middle', btW - 4);
          }
        }
        txt(ctx, counterTxt, infoX + infoW, ry + 15.5, 800, 8.4, counterCol, 'right', 'middle', counterW);

        ctx.font = fontSpec(900, 9.6);
        const foeValW = ctx.measureText(foeVal).width;
        txt(ctx, foeVal, infoX + infoW, ry + 32, 900, 9.6, '#dc2626', 'right');
        txt(ctx, rivalName, infoX, ry + 32, 900, 11.4, '#7f1d1d', 'left', 'middle', Math.max(44, infoW - foeValW - 6));

        const genName = r.enemyGeneralName ? app.t(r.enemyGeneralName) : '';
        const genTitle = r.enemyGeneralTitle ? app.t(r.enemyGeneralTitle) : '';
        const genLine = `${app.tr('war.enemy_general_prefix')}: ${genName}${genTitle ? ` · ${genTitle}` : ''} (${app.t(enemyForm.name)})`;
        txt(ctx, genLine, infoX, ry + 48, 700, 8.8, '#475569', 'left', 'middle', infoW);

        const sep = app.lang === 'zh' ? '：' : ': ';
        const skLine = `✦ ${app.tr('war.enemy_skill_prefix')}${sep}${r.enemySkillName ? app.t(r.enemySkillName) : ''}`;
        fillRoundRect(ctx, infoX, ry + 57, infoW, 16, 5, '#fef2f2');
        strokeRoundRect(ctx, infoX, ry + 57, infoW, 16, 5, '#fca5a5', 0.9);
        txt(ctx, skLine, infoX + 5, ry + 65.5, 800, 8.4, '#b91c1c', 'left', 'middle', infoW - 8);

        if (bossTraitDef) {
          txt(ctx, app.t(bossTraitDef.desc), infoX, ry + 82, 700, 8.0, '#78350f', 'left', 'middle', infoW);
          txt(ctx, `${spiritCounters ? '✓ ' : ''}${app.t(bossTraitDef.counterHint)}`, infoX, ry + 94, 800, 8.0, spiritCounters ? '#15803d' : '#9a3412', 'left', 'middle', infoW);
        }

        drawBar(ctx, infoX, ry + 106, infoW, 4.5, barPct, '#fecaca', ['#2563eb', '#38bdf8'], 2);
        txt(ctx, rewTxt, infoX, ry + 120, 800, 9.0, '#b45309', 'left', 'middle', infoW);
      } else {
        ctx.font = fontSpec(800, 8.8);
        const badgeW = Math.min(infoW * 0.46, ctx.measureText(counterTxt).width + 2);
        txt(ctx, counterTxt, infoX + infoW, ry + 15, 800, 8.8, counterCol, 'right', 'middle', badgeW);
        txt(ctx, rivalName, infoX, ry + 15, 900, 11.4, UI_COLORS.ink, 'left', 'middle', Math.max(40, infoW - badgeW - 6));

        const diffTxt = app.tr(r.tier === 'easy' ? 'war.diff_easy' : r.tier === 'boss' ? 'war.diff_boss' : 'war.diff_balanced');
        const diffBg = r.tier === 'easy' ? '#dcfce7' : r.tier === 'boss' ? '#f3e8ff' : '#fef3c7';
        const diffFg = r.tier === 'easy' ? '#15803d' : r.tier === 'boss' ? '#7e22ce' : '#b45309';
        ctx.font = fontSpec(800, 8.2);
        const diffW = Math.min(58, ctx.measureText(diffTxt).width + 10);
        fillRoundRect(ctx, infoX, ry + 24, diffW, 14, 4, diffBg);
        txt(ctx, diffTxt, infoX + diffW * 0.5, ry + 31.5, 800, 8.2, diffFg, 'center', 'middle', diffW - 4);

        const metaX = infoX + diffW + 5;
        const metaMaxW = Math.max(36, infoX + infoW - metaX);
        ctx.font = fontSpec(800, 9.4);
        const foeValW = ctx.measureText(foeVal).width;
        ctx.font = fontSpec(600, 9.0);
        const prefFit = truncateText(ctx, `${app.t(enemyForm.name)} · `, Math.max(24, metaMaxW - foeValW - 2));
        const prefW = ctx.measureText(prefFit).width;
        txt(ctx, prefFit, metaX, ry + 31.5, 600, 9.0, '#64748b');
        txt(ctx, foeVal, metaX + prefW, ry + 31.5, 800, 9.5, '#dc2626');

        drawBar(ctx, infoX, ry + 43, infoW, 5, barPct, '#fecaca', ['#2563eb', '#38bdf8'], 2.5);
        txt(ctx, rewTxt, infoX, ry + 59, 700, 9.2, '#b4690e', 'left', 'middle', infoW);
      }
      ctx.restore();
      ctx.restore();

      // Civ V Diplomacy Action Strip
      const dip = r.diplomacy ?? {
        attitude: r.conquered ? 'vassal' : r.tier === 'easy' ? 'friendly' : 'guarded',
        tradeActive: false,
        researchPact: false,
        tributeCooldownSec: 0,
      };
      const dipY = ry + mainAreaH + 2;
      const dipH = 26;
      const dipX = padX + 9;
      const dipW = innerW - 18;
      ctx.fillStyle = '#ece4d4';
      ctx.fillRect(dipX, dipY - 3, dipW, 1);

      const att = ATT_META[dip.attitude] ?? ATT_META.guarded;
      const threatVal = !r.conquered ? Math.round(dip.threat ?? 0) : 0;
      const showThreat = threatVal >= 35;
      const attW = showThreat ? 58 : 46;
      fillRoundRect(ctx, dipX, dipY + 2, attW, dipH - 4, 6, showThreat ? '#fee2e2' : att.bg);
      txt(
        ctx,
        showThreat ? `⚠ ${threatVal}%` : app.tr(att.key),
        dipX + attW * 0.5,
        dipY + dipH * 0.5,
        800,
        8.2,
        showThreat ? '#b91c1c' : att.fg,
        'center',
        'middle',
        attW - 4
      );

      const actX0 = dipX + attW + 5;
      const actW = (dipX + dipW - actX0 - 8) / 3;
      const canTrade = dip.tradeActive || (dip.attitude !== 'hostile' && tradeCount < maxTrades);
      const canPact = !r.conquered && !dip.researchPact && dip.attitude !== 'hostile' && s.gold >= pactCost;
      const tribCheck = app.engine.canDemandTribute(r.id);

      const dipBtns = [
        {
          key: 'trade',
          label: dip.tradeActive ? app.tr('war.dip_trade_on') : app.tr('war.dip_trade', { cur: tradeCount, max: maxTrades }),
          bg: dip.tradeActive ? '#fef3c7' : canTrade ? '#fffbeb' : '#f1f5f9',
          fg: dip.tradeActive ? '#b45309' : canTrade ? '#92400e' : '#94a3b8',
          border: dip.tradeActive ? '#f59e0b' : canTrade ? '#fcd34d' : '#cbd5e1',
          enabled: canTrade,
          onTap: () => {
            if (!app.engine.toggleTradeCaravan(r.id)) return;
            app.audio.playCoin();
            app.saveNow(false);
            app.markDirty();
          },
        },
        {
          key: 'pact',
          label: dip.researchPact ? app.tr('war.dip_pact_on') : app.tr('war.dip_pact', { cost: formatNum(pactCost) }),
          bg: dip.researchPact ? '#dbeafe' : canPact ? '#eff6ff' : '#f1f5f9',
          fg: dip.researchPact ? '#1d4ed8' : canPact ? '#2563eb' : '#94a3b8',
          border: dip.researchPact ? '#3b82f6' : canPact ? '#93c5fd' : '#cbd5e1',
          enabled: canPact,
          onTap: () => {
            if (!app.engine.signResearchPact(r.id)) return;
            app.audio.playQuestClaim();
            app.saveNow(false);
            app.markDirty();
          },
        },
        {
          key: 'tribute',
          label: dip.tributeCooldownSec > 0 ? `${Math.ceil(dip.tributeCooldownSec)}s` : app.tr('war.dip_tribute'),
          bg: tribCheck.ok ? '#dcfce7' : '#f1f5f9',
          fg: tribCheck.ok ? '#15803d' : '#94a3b8',
          border: tribCheck.ok ? '#4ade80' : '#cbd5e1',
          enabled: tribCheck.ok,
          onTap: () => {
            if (!app.engine.demandTribute(r.id).ok) return;
            app.audio.playJackpot();
            app.spawnParticles(actX0 + actW * 2.5, dipY + 12, 16, ['#fde047', '#4ade80'], 110);
            app.saveNow(false);
            app.markDirty();
          },
        },
      ];

      dipBtns.forEach((db, dIdx) => {
        const bx = actX0 + dIdx * (actW + 4);
        fillRoundRect(ctx, bx, dipY + 2, actW, dipH - 4, 6, db.bg);
        strokeRoundRect(ctx, bx, dipY + 2, actW, dipH - 4, 6, db.border, 1);
        txt(ctx, db.label, bx + actW * 0.5, dipY + dipH * 0.5, 800, 8.2, db.fg, 'center', 'middle', actW - 4);
        if (db.enabled) addClippedHit(app, `war-dip-${i}-${db.key}`, bx, dipY, actW, dipH, scrollRect.y, sheetBottom, db.onTap, 3);
      });

      if (!btnDisabled) {
        addClippedHit(app, `war-fight-${i}`, padX, ry, innerW, mainAreaH, scrollRect.y, sheetBottom, () => {
          if (app.engine.startLiveBattle(r.id, app.selectedFormation)) {
            app.audio.playWarHorn();
            app.scrolls.reset(WAR_SCROLL_KEY);
          }
        });
      }
    }
    curY += cardH + rivalGap;
  });

  curY += 4;
  if (adsEnabled && inView(curY, adRowH)) {
    const adW = (innerW - 8) * 0.5;
    drawAdActionCard(ctx, app, 'war-ad-orders', padX, curY, adW, adRowH, app.tr('war.ad_orders'), s.adWarOrdersLeft <= 0, scrollRect.y, sheetBottom, () => {
      app.audio.playClick();
      app.triggerRewardedAd('war_orders', () => {
        app.engine.rewardAdWarOrders();
        app.audio.playQuestClaim();
      });
    });
    drawAdActionCard(ctx, app, 'war-ad-scout', padX + adW + 8, curY, adW, adRowH, app.tr('war.ad_refresh'), s.adScoutRefreshLeft <= 0, scrollRect.y, sheetBottom, () => {
      app.audio.playClick();
      app.triggerRewardedAd('scout_refresh', () => {
        app.engine.scoutRefreshRivals(true);
        app.audio.playQuestClaim();
      });
    });
  }

  app.scrolls.drawScrollbar(ctx, WAR_SCROLL_KEY);
  ctx.restore();
  strokeRoundRect(ctx, 0.5, sheetTop + 0.5, vw - 1, sheetH, [6, 6, 0, 0], 'rgba(212, 162, 76, 0.55)', 1);
}
