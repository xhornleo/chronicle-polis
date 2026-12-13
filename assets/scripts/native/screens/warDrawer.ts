import {
  BattleGeneralVisuals,
  DIORAMA_BATTLE_H,
  DIORAMA_BATTLE_W,
  renderDioramaBattlefield,
} from '../../core/dioramaBattleRenderer';
import { FORMATIONS, formatNum } from '../../core/gameData';
import {
  buildEnemyGeneralCard,
  evaluateFormationCounter,
  generateRivalBoard,
  getFormationCounterFor,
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

/**
 * Chronicle Polis — HD-2D Pixel Art War Map + Rival Strongholds + Tense Live Battlefield Drawer.
 * - Mode A: Octopath HD-2D Pixel Tactical War Map (`renderWarCampaignMap`) + Balanced Rival Strongholds
 *   with Difficulty Tags (`Advantage / Even Match / Tough Boss`) & ±35% Formation Counter badges
 * - Mode B: Live 12–15s 2-Wave HD-2D Pixel Diorama Battlefield (`renderDioramaBattlefield`) with
 *   3 compact live Mid-Battle Formation Switch buttons (4s CD) + Pulsing Hero Skill / Perfect Counter CTA!
 */

const WAR_SCROLL_KEY = 'drawer:war';
const WAR_CULL_PAD = 40;

let warMapStaticSurface: { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } | null = null;
let warMapSurface: { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } | null = null;
let battleSurface: { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } | null = null;
let lastWarMapStaticKey = '';
let lastWarMapPulseBucket = -1;
let lastObservedBattleCastCount = 0;
let lastObservedEnemyUltCount = 0;
const battleFullBodyCache = new Map<string, HTMLCanvasElement>();

function getBattleFullBodySprite(
  card: PersonCard | null,
  app: NativeAppContext
): HTMLCanvasElement | null {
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

function ensureWarMapStaticSurface(): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } {
  if (!warMapStaticSurface) {
    warMapStaticSurface = createOffscreenCanvas(WAR_MAP_W, WAR_MAP_H);
  }
  return warMapStaticSurface;
}

function ensureWarMapSurface(): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } {
  if (!warMapSurface) {
    warMapSurface = createOffscreenCanvas(WAR_MAP_W, WAR_MAP_H);
  }
  return warMapSurface;
}

function ensureBattleSurface(): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } {
  if (!battleSurface) {
    battleSurface = createOffscreenCanvas(DIORAMA_BATTLE_W, DIORAMA_BATTLE_H);
  }
  return battleSurface;
}

function fmtCompact(n: number): string {
  return formatNum(n);
}

const FORMATION_ICON: Record<FormationId, VectorIconName> = {
  phalanx: 'phalanx',
  cavalry: 'cavalry',
  volley: 'volley',
};

function drawRivalCrest(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  tier: RivalPolisDef['tier'],
  formation: FormationId
): void {
  const colors: Record<RivalPolisDef['tier'], readonly string[]> = {
    easy: ['#d97706', '#92400e'],
    balanced: ['#dc2626', '#7f1d1d'],
    boss: ['#7c3aed', '#312e81'],
  };
  drawLinearPill(ctx, x, y, size, size, colors[tier], {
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
  scrollMinY: number,
  scrollMaxY: number,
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

  // Right `▶ AD` pill (strictly reserved 48px right column)
  const pillW = 46;
  const pillH = 20;
  const pillX = x + w - 8 - pillW;
  const pillY = y + (h - pillH) * 0.5;
  drawLinearPill(ctx, pillX, pillY, pillW, pillH, ['#2563eb', '#1d4ed8'], {
    radius: 10,
  });
  drawVectorIcon(ctx, 'play', pillX + 12, pillY + pillH * 0.5, 8.5, '#ffffff', 1.8);
  ctx.font = fontSpec(900, 9.2);
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('AD', pillX + 19, pillY + pillH * 0.5 + 0.5);

  // Left label strictly bounded left of `▶ AD` pill
  const labelMaxW = pillX - (x + 10) - 6;
  ctx.font = fontSpec(800, 11);
  ctx.fillStyle = UI_COLORS.ink;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(truncateText(ctx, label, labelMaxW), x + 10, y + h * 0.5 + 0.5);

  ctx.restore();

  if (!disabled) {
    const hitTop = Math.max(scrollMinY, y);
    const hitBot = Math.min(scrollMaxY, y + h);
    if (hitBot > hitTop + 4) {
      app.hits.addHit(id, x, hitTop, w, hitBot - hitTop, onTap);
    }
  }
}

export function renderWarDrawer(ctx: CanvasRenderingContext2D, app: NativeAppContext): void {
  const { width: vw } = app.viewport;
  const { sheetTop, sheetBottom, sheetH } = getDrawerMetrics(app);
  const s = app.state;

  // Ensure rival board is always populated & dynamically scaled to player power when viewing War drawer
  if (!s.liveBattle) {
    lastObservedBattleCastCount = 0;
    lastObservedEnemyUltCount = 0;
    if (s.rivalBoard.length === 0) {
      s.rivalBoard = generateRivalBoard(s.ageIndex, app.engine.getArmyPower());
    } else {
      app.engine.syncRivalBoardScale();
    }
  }

  // Edge-to-edge top-rounded warm parchment sheet
  drawShadowCard(ctx, 0, sheetTop, vw, sheetH, {
    bg: UI_COLORS.sheetBg,
    borderColor: 'rgba(228, 221, 208, 0.85)',
    borderWidth: 1,
    radius: [22, 22, 0, 0],
    shadowColor: 'rgba(8, 16, 28, 0.38)',
    shadowBlur: 24,
    shadowOffsetY: -6,
  });

  app.hits.addHit('war-sheet-bg', 0, sheetTop, vw, sheetH, () => {
    // absorber
  });

  const padX = 12;
  const innerW = vw - padX * 2;
  const scrollRect = { x: 0, y: sheetTop + 2, w: vw, h: sheetH - 2 };

  // =========================================================================
  // MODE B: LIVE 12–15s HD-2D PIXEL DIORAMA BATTLEFIELD OVERLAY
  // =========================================================================
  if (s.liveBattle) {
    const b = s.liveBattle;

    // Trigger Ult SFX for 2nd+ auto-casts & Enemy General Ultimates cleanly
    if (b.skillCastCount > lastObservedBattleCastCount) {
      if (lastObservedBattleCastCount > 0) {
        app.audio.playUltCast();
      }
      lastObservedBattleCastCount = b.skillCastCount;
    }
    if (b.enemyUltTriggerCount > lastObservedEnemyUltCount) {
      app.audio.playWarHorn();
      lastObservedEnemyUltCount = b.enemyUltTriggerCount;
    }

    const arenaW = innerW - 20;
    const arenaH = Math.round((arenaW * DIORAMA_BATTLE_H) / DIORAMA_BATTLE_W);
    const enemyUltRowH = b.isGreatEmpire && !b.finished ? 24 : 0;
    const liveFormRowH = b.finished ? 0 : 44;
    const ultRowH = 48;

    // Pre-calculate summary height if finished
    let summaryH = 0;
    if (b.finished) {
      ctx.font = fontSpec(600, 10.5);
      summaryH = 34;
      for (const ln of b.lines) {
        const wrapped = wrapTextLines(ctx, `• ${app.t(ln)}`, arenaW - 20, 3);
        summaryH += wrapped.length * 14.5 + 2;
      }
      summaryH += 50; // RETURN button + gap
    }

    const panelH =
      12 +
      22 +
      8 +
      arenaH +
      10 +
      34 +
      (enemyUltRowH > 0 ? 6 + enemyUltRowH : 0) +
      (liveFormRowH > 0 ? 8 + liveFormRowH : 0) +
      8 +
      ultRowH +
      (b.finished ? 10 + summaryH : 0) +
      12;
    const totalContentH = 12 + panelH + 24;
    const scrollState = app.scrolls.configure(WAR_SCROLL_KEY, scrollRect, totalContentH);

    ctx.save();
    ctx.beginPath();
    ctx.roundRect(0, sheetTop, vw, sheetH, [22, 22, 0, 0]);
    ctx.clip();

    const panelY = sheetTop + 12 - scrollState.offset;
    drawShadowCard(ctx, padX, panelY, innerW, panelH, {
      bg: '#ffffff',
      borderColor: UI_COLORS.cardBorder,
      borderWidth: 1,
      radius: 14,
      shadowColor: 'rgba(32, 26, 16, 0.08)',
      shadowBlur: 10,
      shadowOffsetY: 3,
    });

    let cy = panelY + 12;
    const contentX = padX + 10;

    // Header row: Battlefield Title + Live Enemy Name & Active Formation
    const enemyFormDef = FORMATIONS.find((f) => f.id === (b.enemyFormation ?? b.rival.formation)) ?? FORMATIONS[0];
    ctx.font = fontSpec(900, 10.5);
    ctx.fillStyle = '#6b5a3e';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(app.tr('war.battlefield_title'), contentX, cy + 8);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#b91c1c';
    ctx.font = fontSpec(900, 9.8);
    ctx.fillText(
      truncateText(ctx, `${app.t(b.rival.name)} · ${app.t(enemyFormDef.name)}`, arenaW * 0.62),
      contentX + arenaW,
      cy + 8
    );
    cy += 22;

    // Live HD-2D Pixel Battlefield Surface (`renderDioramaBattlefield`)
    const surf = ensureBattleSurface();
    surf.ctx.clearRect(0, 0, DIORAMA_BATTLE_W, DIORAMA_BATTLE_H);
    const spCanvas = b.activeSpiritCard ? app.getPortraitCanvas(b.activeSpiritCard, 'headshot') : null;
    const enemyGenCard =
      b.enemyGeneralCard ??
      (b.rival.enemyGeneralId ? buildEnemyGeneralCard(b.rival.enemyGeneralId) : null);
    const generalVisuals: BattleGeneralVisuals = {
      allyFullBody: getBattleFullBodySprite(b.activeSpiritCard, app),
      enemyPortrait: enemyGenCard ? app.getPortraitCanvas(enemyGenCard, 'headshot') : null,
      enemyFullBody: getBattleFullBodySprite(enemyGenCard, app),
      comboPartnerPortrait: b.comboPartnerCard
        ? app.getPortraitCanvas(b.comboPartnerCard, 'headshot')
        : null,
    };
    renderDioramaBattlefield(
      surf.ctx,
      app.assets.get('battle_arena'),
      b,
      s.ageIndex,
      app.fx.timeSec,
      spCanvas,
      app.lang,
      app.assets.images,
      generalVisuals
    );

    ctx.save();
    ctx.shadowColor = 'rgba(28, 20, 10, 0.30)';
    ctx.shadowBlur = 14;
    ctx.shadowOffsetY = 5;
    fillRoundRect(ctx, contentX, cy, arenaW, arenaH, 8, '#1e160d');
    ctx.restore();

    ctx.save();
    ctx.imageSmoothingEnabled = false;
    ctx.beginPath();
    ctx.roundRect(contentX, cy, arenaW, arenaH, 8);
    ctx.clip();
    ctx.drawImage(surf.canvas, 0, 0, DIORAMA_BATTLE_W, DIORAMA_BATTLE_H, contentX, cy, arenaW, arenaH);
    ctx.restore();

    drawPixelOrnamentFrame(ctx, contentX, cy, arenaW, arenaH, b.enemyWindupTimer > 0 ? 'cta' : 'gold', {
      compact: true,
      showFiligree: false,
      showInnerLine: false,
    });
    cy += arenaH + 10;

    // Animated Ally vs Enemy HP Bars
    const allyPct = Math.max(0, Math.min(1, b.yourHp / Math.max(1, b.yourMaxHp)));
    const enemyPct = Math.max(0, Math.min(1, b.enemyHp / Math.max(1, b.enemyMaxHp)));
    const vsW = 34;
    const barW = (arenaW - vsW - 10) * 0.5;

    ctx.font = fontSpec(800, 10);
    ctx.textBaseline = 'top';
    ctx.textAlign = 'left';
    ctx.fillStyle = '#2563eb';
    ctx.fillText(`${app.tr('war.ally')} ${Math.round(b.yourHp)}`, contentX, cy);

    ctx.textAlign = 'right';
    ctx.fillStyle = '#dc2626';
    ctx.fillText(`${Math.round(b.enemyHp)} ${app.tr('war.foe')}`, contentX + arenaW, cy);

    ctx.font = fontSpec(900, 10.5);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#9a5d0a';
    ctx.fillText(`${b.elapsed.toFixed(0)}s`, contentX + arenaW * 0.5, cy + 16);

    // Ally track
    const barY = cy + 15;
    fillRoundRect(ctx, contentX, barY, barW, 10, 5, '#e2e8f0');
    if (allyPct > 0.01) {
      drawLinearPill(ctx, contentX, barY, Math.max(8, barW * allyPct), 10, ['#2563eb', '#60a5fa'], {
        radius: 5,
      });
    }

    // Enemy track
    const enemyBarX = contentX + arenaW - barW;
    fillRoundRect(ctx, enemyBarX, barY, barW, 10, 5, '#e2e8f0');
    if (enemyPct > 0.01) {
      drawLinearPill(
        ctx,
        enemyBarX,
        barY,
        Math.max(8, barW * enemyPct),
        10,
        b.enemyStunTimer > 0 ? ['#f59e0b', '#fde047'] : ['#f87171', '#dc2626'],
        { radius: 5 }
      );
    }
    cy += 34;

    // Great Empire Enemy General Ultimate Auto-Charge Gauge!
    if (enemyUltRowH > 0) {
      cy += 6;
      const isWindup = b.enemyWindupTimer > 0;
      const enemySkillLabel = b.rival.enemySkillName
        ? app.t(b.rival.enemySkillName)
        : app.tr('war.enemy_ult_fired');
      const eGaugePct = Math.max(0, Math.min(1, b.enemyUltGauge / 100));

      fillRoundRect(
        ctx,
        contentX,
        cy,
        arenaW,
        enemyUltRowH,
        7,
        isWindup ? '#450a0a' : '#fef2f2'
      );
      strokeRoundRect(
        ctx,
        contentX,
        cy,
        arenaW,
        enemyUltRowH,
        7,
        isWindup ? '#ef4444' : '#fecaca',
        isWindup ? 1.6 : 1
      );

      const eGenName = b.rival.enemyGeneralName ? app.t(b.rival.enemyGeneralName) : '';
      const ePrefix = eGenName ? `👑 ${eGenName} · ${enemySkillLabel}` : `👑 ${enemySkillLabel}`;
      ctx.font = fontSpec(800, 8.8);
      ctx.fillStyle = isWindup ? '#fef08a' : '#991b1b';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(truncateText(ctx, ePrefix, arenaW - 60), contentX + 8, cy + 8.5);

      ctx.textAlign = 'right';
      ctx.fillStyle = isWindup ? '#fca5a5' : '#dc2626';
      ctx.fillText(
        isWindup ? `⚠ ${b.enemyWindupTimer.toFixed(1)}s` : `${Math.round(b.enemyUltGauge)}%`,
        contentX + arenaW - 8,
        cy + 8.5
      );

      const eTrkX = contentX + 8;
      const eTrkY = cy + 16;
      const eTrkW = arenaW - 16;
      fillRoundRect(ctx, eTrkX, eTrkY, eTrkW, 4, 2, isWindup ? 'rgba(255,255,255,0.18)' : '#fee2e2');
      if (eGaugePct > 0.01) {
        drawLinearPill(
          ctx,
          eTrkX,
          eTrkY,
          Math.max(6, eTrkW * eGaugePct),
          4,
          isWindup ? ['#fde047', '#ef4444'] : ['#f87171', '#b91c1c'],
          { radius: 2 }
        );
      }
      cy += enemyUltRowH;
    }

    // 3 Compact Live Mid-Battle Formation Switch Buttons (4s Cooldown)
    if (!b.finished) {
      cy += 8;
      const gap = 6;
      const fBtnW = (arenaW - gap * 2) / 3;
      const recommendedCounter = getFormationCounterFor(b.enemyFormation ?? b.rival.formation);
      const onCd = b.formationSwitchCd > 0;

      FORMATIONS.forEach((f, idx) => {
        const fx = contentX + idx * (fBtnW + gap);
        const isCurrent = b.formation === f.id;
        const isRecommended = f.id === recommendedCounter && !isCurrent;
        const pulseGlow = isRecommended && !onCd ? 0.55 + Math.sin(app.fx.timeSec * 8) * 0.45 : 0;

        drawShadowCard(ctx, fx, cy, fBtnW, liveFormRowH, {
          bg: isCurrent ? '#fff7e6' : isRecommended ? '#fefce8' : '#f8fafc',
          borderColor: isCurrent
            ? '#d97706'
            : isRecommended
            ? onCd
              ? '#eab308'
              : '#f59e0b'
            : '#cbd5e1',
          borderWidth: isCurrent || isRecommended ? 1.8 : 1.1,
          radius: 9,
          shadowColor:
            pulseGlow > 0
              ? `rgba(245, 158, 11, ${(0.38 * pulseGlow).toFixed(2)})`
              : 'rgba(32, 26, 16, 0.04)',
          shadowBlur: pulseGlow > 0 ? 10 : 4,
          shadowOffsetY: 2,
        });

        const cx = fx + fBtnW * 0.5;
        drawVectorIcon(
          ctx,
          FORMATION_ICON[f.id],
          fx + 14,
          cy + 14,
          12,
          isCurrent ? '#b45309' : isRecommended ? '#ca8a04' : '#64748b',
          2.0
        );

        ctx.font = fontSpec(800, 9.4);
        ctx.fillStyle = isCurrent ? '#92400e' : UI_COLORS.ink;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText(truncateText(ctx, app.t(f.name), fBtnW - 26), fx + 24, cy + 14);

        // Second line: active / recommended counter hint / cooldown timer
        ctx.font = fontSpec(800, 8.3);
        ctx.textAlign = 'center';
        if (isCurrent) {
          ctx.fillStyle = b.counterState === 'advantage' ? '#15803d' : '#b45309';
          ctx.fillText(
            b.counterState === 'advantage'
              ? app.tr('war.live_active_counter')
              : app.tr('war.live_active'),
            cx,
            cy + 31
          );
        } else if (onCd) {
          ctx.fillStyle = '#94a3b8';
          ctx.fillText(`${b.formationSwitchCd.toFixed(1)}s`, cx, cy + 31);
        } else if (isRecommended) {
          ctx.fillStyle = '#b45309';
          ctx.fillText(app.tr('war.live_switch_counter'), cx, cy + 31);
        } else {
          ctx.fillStyle = '#64748b';
          ctx.fillText(app.tr('war.live_switch'), cx, cy + 31);
        }

        if (!isCurrent && !onCd) {
          const hitTop = Math.max(scrollRect.y, cy);
          const hitBot = Math.min(sheetBottom, cy + liveFormRowH);
          if (hitBot > hitTop + 4) {
            app.hits.addHit(`battle-live-form-${f.id}`, fx, hitTop, fBtnW, hitBot - hitTop, () => {
              const res = app.engine.switchBattleFormation(f.id);
              if (res.switched) {
                app.selectedFormation = f.id;
                if (res.countered) {
                  app.audio.playWarHorn();
                  app.spawnParticles(cx, cy + 18, 14, ['#fde047', '#f59e0b', '#ffffff'], 110);
                } else {
                  app.audio.playFormationSelect();
                }
                app.markDirty();
              }
            });
          }
        }
      });

      cy += liveFormRowH;
    }

    // SS Eternal Spirit Skill Bar (STRICT: ONLY ascended SS Eternal Spirits have active battle skills!)
    cy += 8;
    const hasBattleSpirit = Boolean(b.activeSpiritCard);
    if (!hasBattleSpirit) {
      // Crisp locked preview bar — living mortals have NO active battle skill!
      drawLinearPill(ctx, contentX, cy, arenaW, ultRowH, ['#334155', '#1e293b'], {
        radius: 11,
        borderColor: '#64748b',
        borderWidth: 1.3,
      });

      ctx.font = fontSpec(800, 10.2);
      ctx.fillStyle = '#e2e8f0';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(
        truncateText(ctx, `✦ ${app.tr('war.no_spirit_locked')}`, arenaW - 22),
        contentX + 11,
        cy + 17
      );

      ctx.font = fontSpec(600, 8.6);
      ctx.fillStyle = '#94a3b8';
      ctx.fillText(
        truncateText(ctx, app.tr('war.no_spirit_banner'), arenaW - 22),
        contentX + 11,
        cy + 34
      );
    } else {
      const isCharged = !b.finished && b.skillCharge >= 100;
      const isPerfectWindow = isCharged && b.enemyWindupTimer > 0;
      const heroSkillName = b.activeSpiritCard?.activeSkill
        ? app.t(b.activeSpiritCard.activeSkill.name)
        : app.t(b.activeSpiritCard!.name);

      const pulse = isPerfectWindow
        ? 0.55 + Math.sin(app.fx.timeSec * 16) * 0.45
        : isCharged
        ? 0.65 + Math.sin(app.fx.timeSec * 8) * 0.35
        : 0;

      const btnColors: readonly string[] = isPerfectWindow
        ? ['#dc2626', '#d97706']
        : isCharged
        ? ['#b45309', '#d97706']
        : ['#1e1b2e', '#2d1c12'];

      drawLinearPill(ctx, contentX, cy, arenaW, ultRowH, btnColors, {
        radius: 11,
        borderColor: isPerfectWindow ? '#fef08a' : isCharged ? '#fde047' : '#b45309',
        borderWidth: isPerfectWindow ? 2.6 : isCharged ? 2.1 : 1.4,
        shadowColor: isPerfectWindow
          ? `rgba(239, 68, 68, ${(0.55 * pulse).toFixed(2)})`
          : isCharged
          ? `rgba(251, 191, 36, ${(0.5 * pulse).toFixed(2)})`
          : undefined,
        shadowBlur: isPerfectWindow ? 16 : isCharged ? 12 : 0,
      });

      const comboPrefix =
        b.comboPartnerCard && b.comboBondName
          ? `🔗 ${app.t(b.comboBondName)} +${Math.round((b.comboBonusPct ?? 0.3) * 100)}% · `
          : '';
      const statusText = b.finished
        ? `✦ ${heroSkillName} · ×${b.skillCastCount}`
        : isPerfectWindow
        ? app.tr('war.perfect_counter_cta')
        : isCharged
        ? `${comboPrefix}${app.tr('war.ult_ready_cta', { sec: Math.max(0.1, b.autoCastTimer).toFixed(1) })}`
        : `✦ ${comboPrefix}${heroSkillName} · ${app.tr('war.ult_charging')}`;

      ctx.font = fontSpec(900, isPerfectWindow ? 11.2 : 10.2);
      ctx.fillStyle = isPerfectWindow ? '#fef9c3' : '#fef3c7';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(truncateText(ctx, statusText, arenaW - 64), contentX + 11, cy + 16);

      ctx.font = fontSpec(900, 10.5);
      ctx.textAlign = 'right';
      ctx.fillStyle = isPerfectWindow ? '#ffffff' : isCharged ? '#fef08a' : '#fbbf24';
      ctx.fillText(
        isPerfectWindow ? '1.6×!' : `${Math.round(b.skillCharge)}%`,
        contentX + arenaW - 11,
        cy + 16
      );

      // Rage energy track
      const trkX = contentX + 11;
      const trkY = cy + 31;
      const trkW = arenaW - 22;
      fillRoundRect(ctx, trkX, trkY, trkW, 8, 4, 'rgba(0,0,0,0.28)');
      const fillFrac = Math.max(0, Math.min(1, b.skillCharge / 100));
      if (fillFrac > 0.01) {
        drawLinearPill(
          ctx,
          trkX,
          trkY,
          Math.max(8, trkW * fillFrac),
          8,
          isPerfectWindow ? ['#fef08a', '#ffffff'] : isCharged ? ['#fde047', '#f59e0b'] : ['#f59e0b', '#fbbf24'],
          { radius: 4 }
        );
      }

      if (!b.finished) {
        const hitTop = Math.max(scrollRect.y, cy);
        const hitBot = Math.min(sheetBottom, cy + ultRowH);
        if (hitBot > hitTop + 4) {
          app.hits.addHit('battle-ult-btn', contentX, hitTop, arenaW, hitBot - hitTop, () => {
            if (b.finished || !b.activeSpiritCard) return;
            if (b.skillCharge >= 100) {
              const res = app.engine.triggerBattleActiveSkill();
              if (res.fired) {
                lastObservedBattleCastCount = b.skillCastCount;
                app.audio.playUltCast();
                if (res.perfectCounter) {
                  app.audio.playJackpot();
                  app.spawnParticles(
                    contentX + arenaW * 0.5,
                    cy - 40,
                    24,
                    ['#fef08a', '#fbbf24', '#ef4444', '#ffffff'],
                    150
                  );
                } else {
                  app.spawnParticles(
                    contentX + arenaW * 0.5,
                    cy + ultRowH * 0.5,
                    14,
                    ['#fde047', '#f59e0b'],
                    110
                  );
                }
                app.markDirty();
              }
            } else {
              b.skillCharge = Math.min(100, b.skillCharge + 6);
              if (b.skillCharge >= 100) {
                b.autoCastTimer = 2.5;
              }
              app.audio.playClick();
              app.spawnParticles(contentX + arenaW * 0.5, cy + ultRowH * 0.5, 6, ['#fde047', '#f59e0b'], 70);
              app.markDirty();
            }
          });
        }
      }
    }
    cy += ultRowH + 10;

    // Crisp Victory / Defeat Summary Card + Bulletproof Return CTA (tapping card OR button dismisses cleanly!)
    if (b.finished) {
      const dismissBattle = () => {
        app.audio.playClick();
        app.engine.closeLiveBattle();
        app.scrolls.reset(WAR_SCROLL_KEY);
        app.saveNow(false);
        app.markDirty();
      };

      const boxH = summaryH - 50;
      drawShadowCard(ctx, contentX, cy, arenaW, boxH, {
        bg: b.won ? '#f0fdf4' : '#fff5f5',
        borderColor: b.won ? '#86efac' : '#fca5a5',
        borderWidth: 1.4,
        radius: 10,
        shadowBlur: 0,
      });

      ctx.font = fontSpec(900, 13);
      ctx.fillStyle = b.won ? '#15803d' : '#b91c1c';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillText(b.won ? app.tr('war.victory') : app.tr('war.defeat'), contentX + 10, cy + 9);

      let ly = cy + 28;
      for (const ln of b.lines) {
        ly += drawWrappedText(ctx, `• ${app.t(ln)}`, contentX + 10, ly, arenaW - 20, 14.5, {
          color: '#334155',
          font: fontSpec(600, 10.5),
          maxLines: 3,
        });
        ly += 2;
      }

      const btnY = cy + boxH + 10;
      const btnH = 42;
      drawGlossyButton(ctx, contentX, btnY, arenaW, btnH, {
        label: app.tr('war.return'),
        colors: b.won ? ['#16a34a', '#15803d'] : ['#df9323', '#b86c0e'],
        textColor: '#ffffff',
        borderColor: b.won ? 'rgba(187, 247, 208, 0.85)' : 'rgba(254, 240, 138, 0.75)',
        glowColor: b.won ? 'rgba(22, 163, 74, 0.35)' : 'rgba(184, 108, 14, 0.35)',
        glowBlur: 12,
        radius: 11,
        fontSize: 12.8,
        fontWeight: 900,
        vertical: true,
      });

      // Generous dismiss hit target covering summary card, RETURN button, and lower sheet area so taps NEVER miss!
      const hitTop = Math.max(scrollRect.y, cy - 4);
      const hitBot = Math.min(sheetBottom, Math.max(btnY + btnH + 24, sheetBottom - 4));
      if (hitBot > hitTop + 4) {
        app.hits.addHit('battle-return-btn', padX, hitTop, innerW, hitBot - hitTop, dismissBattle);
      }
    }

    app.scrolls.drawScrollbar(ctx, WAR_SCROLL_KEY);
    ctx.restore();
    strokeRoundRect(ctx, 0.5, sheetTop + 0.5, vw - 1, sheetH, [22, 22, 0, 0], 'rgba(255,255,255,0.55)', 1);
    return;
  }

  // =========================================================================
  // MODE A: HD-2D PIXEL CAMPAIGN MAP + FORMATION SELECTOR + RIVAL STRONGHOLDS
  // =========================================================================
  const mapH = Math.round((innerW * WAR_MAP_H) / WAR_MAP_W);
  const activeSpiritForLayout = app.engine.getActiveBattleSpirit();
  const powerCardH = activeSpiritForLayout ? 68 : 76;
  const formH = 56;
  const sectionRowH = 28;
  const rivalGap = 8;
  const adsEnabled = isRewardedAdUiEnabled();
  const adRowH = adsEnabled ? 40 : 0;
  const rivalCardHeightOf = (r: RivalPolisDef) => (r.isGreatEmpire ? 138 : 112);
  const rivalsTotalH = s.rivalBoard.reduce((acc, r) => acc + rivalCardHeightOf(r) + rivalGap, 0);

  const totalContentH =
    12 +
    mapH +
    10 +
    powerCardH +
    9 +
    formH +
    10 +
    sectionRowH +
    8 +
    rivalsTotalH +
    (adsEnabled ? 6 + adRowH : 0) +
    24;

  const scrollState = app.scrolls.configure(WAR_SCROLL_KEY, scrollRect, totalContentH);
  const cullTop = scrollRect.y - WAR_CULL_PAD;
  const cullBot = sheetBottom + WAR_CULL_PAD;

  ctx.save();
  ctx.beginPath();
  ctx.roundRect(0, sheetTop, vw, sheetH, [22, 22, 0, 0]);
  ctx.clip();

  let curY = sheetTop + 12 - scrollState.offset;

  // 1. Top Cached HD-2D Pixel Tactical Campaign Map (static base cached; lightweight 15Hz pulse overlay!)
  const mapY = curY;
  if (mapY + mapH >= cullTop && mapY <= cullBot) {
    const staticSurf = ensureWarMapStaticSurface();
    const surf = ensureWarMapSurface();
    const rivalSig = s.rivalBoard
      .slice(0, 3)
      .map(
        (r) =>
          `${r.id}:${r.tier}:${r.formation}:${r.isGreatEmpire ? 1 : 0}:${r.enemyGeneralId || ''}:${r.conquered ? 1 : 0}:${r.diplomacy?.tradeActive ? 1 : 0}`
      )
      .join(',');
    const staticKey = `${rivalSig}|${app.selectedFormation}|${app.lang}|${app.assets.loadedCount}`;
    const staticChanged = staticKey !== lastWarMapStaticKey;
    if (staticChanged) {
      lastWarMapStaticKey = staticKey;
      const enemyPortraits: Record<string, HTMLImageElement | HTMLCanvasElement | null> = {};
      for (const r of s.rivalBoard) {
        if (r.isGreatEmpire && r.enemyGeneralId) {
          const genCard = buildEnemyGeneralCard(r.enemyGeneralId);
          if (genCard) {
            enemyPortraits[r.enemyGeneralId] = app.getPortraitCanvas(genCard, 'headshot');
          }
        }
      }
      staticSurf.ctx.clearRect(0, 0, WAR_MAP_W, WAR_MAP_H);
      renderWarCampaignMapStatic(
        staticSurf.ctx,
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
      surf.ctx.clearRect(0, 0, WAR_MAP_W, WAR_MAP_H);
      surf.ctx.imageSmoothingEnabled = false;
      surf.ctx.drawImage(staticSurf.canvas, 0, 0);
      renderWarCampaignMapPulseOverlay(surf.ctx, s.rivalBoard, app.selectedFormation, app.fx.timeSec);
    }

    ctx.save();
    ctx.shadowColor = 'rgba(24, 18, 10, 0.28)';
    ctx.shadowBlur = 16;
    ctx.shadowOffsetY = 6;
    fillRoundRect(ctx, padX, mapY, innerW, mapH, 10, '#2a3b26');
    ctx.restore();

    ctx.save();
    ctx.imageSmoothingEnabled = false;
    ctx.beginPath();
    ctx.roundRect(padX, mapY, innerW, mapH, 10);
    ctx.clip();
    ctx.drawImage(surf.canvas, 0, 0, WAR_MAP_W, WAR_MAP_H, padX, mapY, innerW, mapH);

    // Compact top-right conquest progress pill inside map corner
    const conqueredOnBoard = s.rivalBoard.filter((r) => r.conquered).length;
    const pillTxt = `${conqueredOnBoard}/${Math.max(1, s.rivalBoard.length)} · ${s.conqueredCount}`;
    ctx.font = fontSpec(800, 9.2);
    const pillW = ctx.measureText(pillTxt).width + 26;
    const pillX = padX + innerW - pillW - 8;
    const pillY = mapY + 8;
    drawGlassPill(ctx, pillX, pillY, pillW, 20, {
      bg: 'rgba(15, 23, 38, 0.86)',
      borderColor: 'rgba(251, 191, 36, 0.65)',
      radius: 8,
    });
    drawVectorIcon(ctx, 'sword', pillX + 11, pillY + 10, 10, '#fde047', 2);
    ctx.fillStyle = '#fef3c7';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(pillTxt, pillX + 20, pillY + 10.5);
    ctx.restore();

    drawPixelOrnamentFrame(ctx, padX, mapY, innerW, mapH, 'bronze', {
      compact: true,
      showFiligree: false,
      showInnerLine: false,
    });

    // Clickable Rival Stronghold markers directly on the pixel map
    WAR_RIVAL_NODES.forEach((node, idx) => {
      const rival = s.rivalBoard[idx];
      if (!rival || rival.conquered) return;
      const sx = padX + (node.x / WAR_MAP_W) * innerW;
      const sy = mapY + (node.y / WAR_MAP_H) * mapH;
      const hitR = 28;
      const hitTop = Math.max(scrollRect.y, sy - hitR);
      const hitBot = Math.min(sheetBottom, sy + hitR);
      if (hitBot > hitTop + 4) {
        app.hits.addHit(`war-map-node-${idx}`, sx - hitR, hitTop, hitR * 2, hitBot - hitTop, () => {
          if (app.engine.startLiveBattle(rival.id, app.selectedFormation)) {
            app.audio.playWarHorn();
            app.scrolls.reset(WAR_SCROLL_KEY);
          } else {
            app.audio.playClick();
          }
        });
      }
    });
  }
  curY += mapH + 10;

  // 2. Power, Strategos & SS Battle Spirit Summary Card
  const myPower = app.engine.getArmyPower();
  const strategos = app.engine.getCouncilCard('general');
  const activeSpirit = activeSpiritForLayout;

  if (curY + powerCardH >= cullTop && curY <= cullBot) {
    drawShadowCard(ctx, padX, curY, innerW, powerCardH, {
      bg: activeSpirit ? '#fffdf7' : '#ffffff',
      borderColor: activeSpirit ? '#f59e0b' : UI_COLORS.cardBorder,
      borderWidth: activeSpirit ? 1.4 : 1,
      radius: 13,
      shadowColor: 'rgba(32, 26, 16, 0.05)',
      shadowBlur: 8,
      shadowOffsetY: 2,
    });

    const ordersW = 82;
    const leftW = innerW - 20 - ordersW - 8;
    const lx = padX + 11;

    ctx.font = fontSpec(700, 8.8);
    ctx.fillStyle = '#64748b';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText(truncateText(ctx, app.tr('war.power_head'), leftW), lx, curY + 8);

    const pwrStr = fmtCompact(myPower);
    ctx.font = fontSpec(900, 15.5);
    ctx.fillStyle = '#c93333';
    ctx.fillText(pwrStr, lx, curY + 20);
    const pwrW = ctx.measureText(pwrStr).width;

    const stratStr = strategos
      ? ` · ${app.t(strategos.name)} ${strategos.currentAge}y`
      : ` · ${app.tr('war.militia')}`;
    ctx.font = fontSpec(700, 10.5);
    ctx.fillStyle = UI_COLORS.ink;
    ctx.fillText(truncateText(ctx, stratStr, Math.max(40, leftW - pwrW)), lx + pwrW, curY + 24);

    if (activeSpirit && activeSpirit.activeSkill) {
      const skillLine = `✦ ${app.t(activeSpirit.name)} · ${app.t(activeSpirit.activeSkill.name)}`;
      ctx.font = fontSpec(800, 9.4);
      ctx.fillStyle = '#b45309';
      ctx.fillText(truncateText(ctx, skillLine, leftW), lx, curY + 45);
    } else {
      // Clear, motivating banner when player has no ascended SS Eternal Spirit yet
      fillRoundRect(ctx, lx, curY + 42, innerW - 22, 26, 7, '#fffbeb');
      strokeRoundRect(ctx, lx, curY + 42, innerW - 22, 26, 7, '#fcd34d', 1);
      ctx.font = fontSpec(700, 8.6);
      ctx.fillStyle = '#92400e';
      ctx.textBaseline = 'middle';
      ctx.fillText(
        truncateText(ctx, `✦ ${app.tr('war.no_spirit_banner')}`, innerW - 34),
        lx + 6,
        curY + 55
      );
      ctx.textBaseline = 'top';
    }

    // Right Orders Column
    const rx = padX + innerW - 11;
    ctx.textAlign = 'right';
    ctx.font = fontSpec(900, 11);
    ctx.fillStyle = '#9a5d0a';
    ctx.fillText(
      app.tr('war.orders', { cur: s.warOrders, max: s.maxWarOrders }),
      rx,
      curY + 14
    );
    ctx.font = fontSpec(600, 9.2);
    ctx.fillStyle = '#64748b';
    ctx.fillText(
      s.warOrders < s.maxWarOrders
        ? app.tr('war.orders_regen', { sec: s.warOrderRegenSec })
        : app.tr('war.orders_full'),
      rx,
      curY + 29
    );
  }
  curY += powerCardH + 9;

  // 3. 3-Column Formation Selector Strip (Rock-Paper-Scissors ±35% + Distinct Perks)
  const formGap = 6;
  const formW = (innerW - formGap * 2) / 3;
  if (curY + formH >= cullTop && curY <= cullBot) {
    FORMATIONS.forEach((f, idx) => {
      const fx = padX + idx * (formW + formGap);
      const active = app.selectedFormation === f.id;
      drawShadowCard(ctx, fx, curY, formW, formH, {
        bg: active ? '#fff7e6' : '#ffffff',
        borderColor: active ? '#d97706' : '#dfd7c7',
        borderWidth: active ? 1.8 : 1.2,
        radius: 10,
        shadowColor: active ? 'rgba(217, 119, 6, 0.20)' : 'rgba(32, 26, 16, 0.04)',
        shadowBlur: active ? 8 : 4,
        shadowOffsetY: 2,
      });

      const cx = fx + formW * 0.5;
      drawVectorIcon(
        ctx,
        FORMATION_ICON[f.id],
        cx,
        curY + 13,
        14,
        active ? '#9a5d0a' : '#64748b',
        2.1
      );

      ctx.font = fontSpec(800, 9.8);
      ctx.fillStyle = active ? '#9a5d0a' : UI_COLORS.ink;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(truncateText(ctx, app.t(f.name), formW - 10), cx, curY + 29);

      ctx.font = fontSpec(700, 8.0);
      ctx.fillStyle = active ? '#b45309' : '#64748b';
      ctx.fillText(truncateText(ctx, app.t(f.desc), formW - 8), cx, curY + 44);

      const hitTop = Math.max(scrollRect.y, curY);
      const hitBot = Math.min(sheetBottom, curY + formH);
      if (hitBot > hitTop + 4) {
        app.hits.addHit(`war-form-${f.id}`, fx, hitTop, formW, hitBot - hitTop, () => {
          app.audio.playFormationSelect();
          app.selectedFormation = f.id;
          app.markDirty();
        });
      }
    });
  }
  curY += formH + 10;

  // 4. Section Title + Scout Refresh Button
  if (curY + sectionRowH >= cullTop && curY <= cullBot) {
    const scoutLabel = app.tr('war.scout', { left: s.scoutRefreshesFree });
    ctx.font = fontSpec(800, 10.5);
    const scoutW = Math.max(72, ctx.measureText(scoutLabel).width + 20);
    const scoutX = padX + innerW - scoutW;
    const scoutDisabled = s.scoutRefreshesFree <= 0;

    ctx.font = fontSpec(800, 9.8);
    ctx.fillStyle = '#6b5a3e';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(
      truncateText(ctx, app.tr('war.map_hint'), scoutX - padX - 8),
      padX,
      curY + sectionRowH * 0.5
    );

    drawLinearPill(
      ctx,
      scoutX,
      curY + 1,
      scoutW,
      26,
      scoutDisabled ? ['#e2e8f0', '#cbd5e1'] : ['#18202f', '#0f172a'],
      { radius: 8 }
    );
    ctx.font = fontSpec(800, 10.5);
    ctx.fillStyle = scoutDisabled ? '#94a3b8' : '#ffffff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(scoutLabel, scoutX + scoutW * 0.5, curY + 14.5);

    if (!scoutDisabled) {
      const hitTop = Math.max(scrollRect.y, curY);
      const hitBot = Math.min(sheetBottom, curY + sectionRowH);
      if (hitBot > hitTop + 4) {
        app.hits.addHit('war-scout-free', scoutX, hitTop, scoutW, hitBot - hitTop, () => {
          app.audio.playClick();
          app.engine.scoutRefreshRivals(false);
        });
      }
    }
  }
  curY += sectionRowH + 8;

  // 5. Rival Stronghold Cards — Standard Frontier Rivals + 👑 GREAT EMPIRE Boss Card with Enemy General Portrait & Skill!
  const hasGrandTactics = app.engine.getPolicyBonus('counter_double') > 0;

  for (let i = 0; i < s.rivalBoard.length; i++) {
    const r = s.rivalBoard[i];
    const cardH = rivalCardHeightOf(r);
    const ry = curY;
    if (ry + cardH >= cullTop && ry <= cullBot) {
      const isEmpire = Boolean(r.isGreatEmpire);
      const enemyForm = FORMATIONS.find((f) => f.id === r.formation) ?? FORMATIONS[0];
      const counter = evaluateFormationCounter(app.selectedFormation, r.formation, hasGrandTactics);
      const isWinCounter = counter.state === 'advantage';
      const isLoseCounter = counter.state === 'disadvantage';
      const effectiveMy = Math.round(myPower * counter.mul);
      const barPct = Math.max(0.12, Math.min(0.92, effectiveMy / Math.max(1, effectiveMy + r.power)));

      ctx.save();
      if (r.conquered) ctx.globalAlpha = 0.6;

      drawShadowCard(ctx, padX, ry, innerW, cardH, {
        bg:
          isEmpire && !r.conquered
            ? '#fff7f2'
            : isWinCounter && !r.conquered
            ? '#f4fdf7'
            : r.tier === 'boss' && !r.conquered
            ? '#faf5ff'
            : '#ffffff',
        borderColor:
          isEmpire && !r.conquered
            ? '#dc2626'
            : isWinCounter && !r.conquered
            ? '#22c55e'
            : r.tier === 'boss' && !r.conquered
            ? '#a855f7'
            : '#e2d8c5',
        borderWidth: isEmpire ? 2.0 : 1.5,
        radius: 13,
        shadowColor: isEmpire ? 'rgba(185, 28, 28, 0.14)' : 'rgba(32, 26, 16, 0.06)',
        shadowBlur: isEmpire ? 12 : 9,
        shadowOffsetY: 3,
      });

      // Left Crest or Enemy General HD-2D Pixel Portrait for Great Empires!
      const mainAreaH = cardH - 34;
      const crestSize = isEmpire ? 54 : 42;
      const crestX = padX + 9;
      const crestY = ry + (mainAreaH - crestSize) * 0.5;
      if (isEmpire && r.enemyGeneralId) {
        const genCard = buildEnemyGeneralCard(r.enemyGeneralId);
        const genPortrait = genCard ? app.getPortraitCanvas(genCard, 'headshot') : null;
        drawLinearPill(ctx, crestX - 2, crestY - 2, crestSize + 4, crestSize + 4, ['#f59e0b', '#b91c1c'], {
          radius: 10,
          vertical: true,
        });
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
        // Mini formation pip on bottom-right corner of general portrait
        fillRoundRect(ctx, crestX + crestSize - 17, crestY + crestSize - 17, 17, 17, 5, '#7f1d1d');
        strokeRoundRect(ctx, crestX + crestSize - 17, crestY + crestSize - 17, 17, 17, 5, '#fde047', 1);
        drawVectorIcon(
          ctx,
          FORMATION_ICON[r.formation],
          crestX + crestSize - 8.5,
          crestY + crestSize - 8.5,
          10,
          '#fef08a',
          1.9
        );
      } else {
        drawRivalCrest(ctx, crestX, crestY, crestSize, r.tier, r.formation);
      }

      // STRICT Reserved Right Action Column (`btnW = 68`, 10px gutter to middle text!)
      const btnW = 68;
      const btnH = isEmpire ? 36 : 32;
      const btnX = padX + innerW - 9 - btnW;
      const btnY = ry + (mainAreaH - btnH) * 0.5;
      const btnDisabled = Boolean(r.conquered) || s.warOrders <= 0;

      drawGlossyButton(ctx, btnX, btnY, btnW, btnH, {
        label: r.conquered ? app.tr('war.conquered') : app.tr('war.fight'),
        colors: r.conquered
          ? ['#22c55e', '#15803d']
          : isEmpire
          ? ['#dc2626', '#7f1d1d']
          : r.tier === 'boss'
          ? ['#7c3aed', '#581c87']
          : ['#dc2626', '#b91c1c'],
        textColor: isEmpire && !r.conquered ? '#fef08a' : '#ffffff',
        borderColor: r.conquered
          ? 'rgba(187, 247, 208, 0.8)'
          : isEmpire
          ? 'rgba(253, 224, 71, 0.92)'
          : r.tier === 'boss'
          ? 'rgba(253, 224, 71, 0.72)'
          : 'rgba(254, 202, 202, 0.65)',
        glowColor: r.conquered ? undefined : isEmpire ? 'rgba(220, 38, 38, 0.42)' : 'rgba(220, 38, 38, 0.30)',
        glowBlur: r.conquered ? 0 : isEmpire ? 10 : 8,
        radius: 8,
        fontSize: 10.8,
        fontWeight: 900,
        disabled: btnDisabled && !r.conquered,
        vertical: true,
      });

      // Middle Column: strictly clipped & measured inside [infoX .. btnX - 10]
      const infoX = crestX + crestSize + 9;
      const infoW = Math.max(84, btnX - 10 - infoX);

      ctx.save();
      ctx.beginPath();
      ctx.rect(infoX, ry + 4, infoW, mainAreaH - 6);
      ctx.clip();

      const counterTxt = isWinCounter
        ? app.tr('war.counter_win', { pct: counter.pct })
        : isLoseCounter
        ? app.tr('war.counter_lose')
        : app.tr('war.counter_even');
      const counterCol = isWinCounter ? '#15803d' : isLoseCounter ? '#dc2626' : '#64748b';

      if (isEmpire) {
        // Line 1: 👑 GREAT EMPIRE pill + Empire Name + Counter badge
        const empTag = `👑 ${app.tr('war.great_empire_tag')}`;
        ctx.font = fontSpec(900, 7.8);
        const tagW = Math.min(98, ctx.measureText(empTag).width + 12);
        drawLinearPill(ctx, infoX, ry + 8, tagW, 14, ['#b91c1c', '#7f1d1d'], {
          radius: 4,
          borderColor: '#f59e0b',
          borderWidth: 1,
        });
        ctx.fillStyle = '#fef08a';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(truncateText(ctx, empTag, tagW - 4), infoX + tagW * 0.5, ry + 15.5);

        ctx.font = fontSpec(800, 8.4);
        const badgeW = Math.min(infoW * 0.42, ctx.measureText(counterTxt).width + 2);
        ctx.fillStyle = counterCol;
        ctx.textAlign = 'right';
        ctx.fillText(truncateText(ctx, counterTxt, badgeW), infoX + infoW, ry + 15.5);

        // Line 2: Empire Name + FOE Power
        const foeVal = fmtCompact(r.power);
        ctx.font = fontSpec(900, 9.6);
        const foeValW = ctx.measureText(foeVal).width;
        ctx.fillStyle = '#dc2626';
        ctx.textAlign = 'right';
        ctx.fillText(foeVal, infoX + infoW, ry + 32);

        const rivalName = r.conquered ? `${app.t(r.name)} ✓` : app.t(r.name);
        ctx.font = fontSpec(900, 11.4);
        ctx.fillStyle = '#7f1d1d';
        ctx.textAlign = 'left';
        ctx.fillText(truncateText(ctx, rivalName, Math.max(44, infoW - foeValW - 6)), infoX, ry + 32);

        // Line 3: Named Enemy General & Title + Enemy Formation
        const genName = r.enemyGeneralName ? app.t(r.enemyGeneralName) : '';
        const genTitle = r.enemyGeneralTitle ? app.t(r.enemyGeneralTitle) : '';
        const genLine = `${app.tr('war.enemy_general_prefix')}: ${genName}${genTitle ? ` · ${genTitle}` : ''} (${app.t(enemyForm.name)})`;
        ctx.font = fontSpec(700, 8.8);
        ctx.fillStyle = '#475569';
        ctx.textAlign = 'left';
        ctx.fillText(truncateText(ctx, genLine, infoW), infoX, ry + 48);

        // Line 4: Enemy Signature Skill Preview Pill!
        const skName = r.enemySkillName ? app.t(r.enemySkillName) : '';
        const sep = app.lang === 'zh' ? '：' : ': ';
        const skLine = `⚡ ${app.tr('war.enemy_skill_prefix')}${sep}${skName}`;
        fillRoundRect(ctx, infoX, ry + 57, infoW, 16, 5, '#fef2f2');
        strokeRoundRect(ctx, infoX, ry + 57, infoW, 16, 5, '#fca5a5', 0.9);
        ctx.font = fontSpec(800, 8.6);
        ctx.fillStyle = '#b91c1c';
        ctx.fillText(truncateText(ctx, skLine, infoW - 8), infoX + 5, ry + 65.5);

        // Line 5: Power VS Bar + Generous Great Empire Loot Preview
        const pBarY = ry + 78;
        fillRoundRect(ctx, infoX, pBarY, infoW, 4.5, 2, '#fecaca');
        drawLinearPill(ctx, infoX, pBarY, Math.max(8, infoW * barPct), 4.5, ['#2563eb', '#38bdf8'], {
          radius: 2,
        });

        const rewTxt = app.tr('war.reward_line', {
          gold: r.rewardGold,
          packs: r.rewardPacks,
          tribute: r.rewardTributePerSec,
        });
        ctx.font = fontSpec(800, 9.0);
        ctx.fillStyle = '#b45309';
        ctx.fillText(truncateText(ctx, rewTxt, infoW), infoX, ry + 92);
      } else {
        // Standard Frontier Rival Card (4 crisp lines)
        ctx.font = fontSpec(800, 8.8);
        const badgeW = Math.min(infoW * 0.46, ctx.measureText(counterTxt).width + 2);
        ctx.fillStyle = counterCol;
        ctx.textAlign = 'right';
        ctx.textBaseline = 'middle';
        ctx.fillText(truncateText(ctx, counterTxt, badgeW), infoX + infoW, ry + 15);

        const nameMaxW = Math.max(40, infoW - badgeW - 6);
        const rivalName = r.conquered ? `${app.t(r.name)} ✓` : app.t(r.name);
        ctx.font = fontSpec(900, 11.4);
        ctx.fillStyle = UI_COLORS.ink;
        ctx.textAlign = 'left';
        ctx.fillText(truncateText(ctx, rivalName, nameMaxW), infoX, ry + 15);

        const diffKey =
          r.tier === 'easy'
            ? 'war.diff_easy'
            : r.tier === 'boss'
            ? 'war.diff_boss'
            : 'war.diff_balanced';
        const diffTxt = app.tr(diffKey);
        const diffBg = r.tier === 'easy' ? '#dcfce7' : r.tier === 'boss' ? '#f3e8ff' : '#fef3c7';
        const diffFg = r.tier === 'easy' ? '#15803d' : r.tier === 'boss' ? '#7e22ce' : '#b45309';

        ctx.font = fontSpec(800, 8.2);
        const diffW = Math.min(58, ctx.measureText(diffTxt).width + 10);
        fillRoundRect(ctx, infoX, ry + 24, diffW, 14, 4, diffBg);
        ctx.fillStyle = diffFg;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(truncateText(ctx, diffTxt, diffW - 4), infoX + diffW * 0.5, ry + 31.5);

        const metaX = infoX + diffW + 5;
        const metaMaxW = Math.max(36, infoX + infoW - metaX);
        const foeVal = fmtCompact(r.power);
        ctx.font = fontSpec(800, 9.4);
        const foeValW = ctx.measureText(foeVal).width;
        const foePrefix = `${app.t(enemyForm.name)} · `;
        ctx.font = fontSpec(600, 9.0);
        const prefFit = truncateText(ctx, foePrefix, Math.max(24, metaMaxW - foeValW - 2));
        const prefW = ctx.measureText(prefFit).width;
        ctx.fillStyle = '#64748b';
        ctx.textAlign = 'left';
        ctx.fillText(prefFit, metaX, ry + 31.5);
        ctx.font = fontSpec(800, 9.5);
        ctx.fillStyle = '#dc2626';
        ctx.fillText(foeVal, metaX + prefW, ry + 31.5);

        const pBarY = ry + 43;
        fillRoundRect(ctx, infoX, pBarY, infoW, 5, 2.5, '#fecaca');
        drawLinearPill(ctx, infoX, pBarY, Math.max(8, infoW * barPct), 5, ['#2563eb', '#38bdf8'], {
          radius: 2.5,
        });

        const rewTxt = app.tr('war.reward_line', {
          gold: r.rewardGold,
          packs: r.rewardPacks,
          tribute: r.rewardTributePerSec,
        });
        ctx.font = fontSpec(700, 9.2);
        ctx.fillStyle = '#b4690e';
        ctx.fillText(truncateText(ctx, rewTxt, infoW), infoX, ry + 59);
      }

      ctx.restore(); // end middle clip
      ctx.restore(); // end conquered alpha

      // ── CIV V DIPLOMACY ACTION STRIP (Attitude · Trade Caravan · Research Pact · Tribute) ──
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

      const attLabel =
        dip.attitude === 'vassal'
          ? app.lang === 'zh'
            ? '附庸'
            : 'Vassal'
          : dip.attitude === 'friendly'
          ? app.lang === 'zh'
            ? '友好'
            : 'Friendly'
          : dip.attitude === 'hostile'
          ? app.lang === 'zh'
            ? '敌对'
            : 'Hostile'
          : app.lang === 'zh'
          ? '戒备'
          : 'Guarded';
      const attBg =
        dip.attitude === 'vassal'
          ? '#dcfce7'
          : dip.attitude === 'friendly'
          ? '#e0f2fe'
          : dip.attitude === 'hostile'
          ? '#fee2e2'
          : '#f1f5f9';
      const attFg =
        dip.attitude === 'vassal'
          ? '#15803d'
          : dip.attitude === 'friendly'
          ? '#0369a1'
          : dip.attitude === 'hostile'
          ? '#b91c1c'
          : '#475569';

      const attW = 46;
      fillRoundRect(ctx, dipX, dipY + 2, attW, dipH - 4, 6, attBg);
      ctx.font = fontSpec(800, 8.3);
      ctx.fillStyle = attFg;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(truncateText(ctx, attLabel, attW - 4), dipX + attW * 0.5, dipY + dipH * 0.5);

      const dGap = 4;
      const actX0 = dipX + attW + 5;
      const actW = (dipX + dipW - actX0 - dGap * 2) / 3;
      const tradeCount = app.engine.getActiveTradeRouteCount();
      const maxTrades = app.engine.getMaxTradeRoutes();
      const canTrade = dip.tradeActive || (dip.attitude !== 'hostile' && tradeCount < maxTrades);
      const pactCost = app.engine.getResearchPactCost();
      const canPact = !r.conquered && !dip.researchPact && dip.attitude !== 'hostile' && s.gold >= pactCost;
      const tribCheck = app.engine.canDemandTribute(r.id);

      const dipBtns: {
        key: string;
        label: string;
        bg: string;
        fg: string;
        border: string;
        enabled: boolean;
        onTap: () => void;
      }[] = [
        {
          key: 'trade',
          label: dip.tradeActive
            ? app.lang === 'zh'
              ? '✓ 商队中'
              : '✓ Trade'
            : app.lang === 'zh'
            ? `商队 ${tradeCount}/${maxTrades}`
            : `Trade ${tradeCount}/${maxTrades}`,
          bg: dip.tradeActive ? '#fef3c7' : canTrade ? '#fffbeb' : '#f1f5f9',
          fg: dip.tradeActive ? '#b45309' : canTrade ? '#92400e' : '#94a3b8',
          border: dip.tradeActive ? '#f59e0b' : canTrade ? '#fcd34d' : '#cbd5e1',
          enabled: canTrade,
          onTap: () => {
            if (app.engine.toggleTradeCaravan(r.id)) {
              app.audio.playCoin();
              app.saveNow(false);
              app.markDirty();
            }
          },
        },
        {
          key: 'pact',
          label: dip.researchPact
            ? app.lang === 'zh'
              ? '✓ 科研+16%'
              : '✓ +16% Sci'
            : app.lang === 'zh'
            ? `协定 ${fmtCompact(pactCost)}G`
            : `Pact ${fmtCompact(pactCost)}G`,
          bg: dip.researchPact ? '#dbeafe' : canPact ? '#eff6ff' : '#f1f5f9',
          fg: dip.researchPact ? '#1d4ed8' : canPact ? '#2563eb' : '#94a3b8',
          border: dip.researchPact ? '#3b82f6' : canPact ? '#93c5fd' : '#cbd5e1',
          enabled: canPact,
          onTap: () => {
            if (app.engine.signResearchPact(r.id)) {
              app.audio.playQuestClaim();
              app.saveNow(false);
              app.markDirty();
            }
          },
        },
        {
          key: 'tribute',
          label:
            dip.tributeCooldownSec > 0
              ? `${Math.ceil(dip.tributeCooldownSec)}s`
              : app.lang === 'zh'
              ? '索贡 +1包'
              : 'Tribute +1P',
          bg: tribCheck.ok ? '#dcfce7' : '#f1f5f9',
          fg: tribCheck.ok ? '#15803d' : '#94a3b8',
          border: tribCheck.ok ? '#4ade80' : '#cbd5e1',
          enabled: tribCheck.ok,
          onTap: () => {
            const res = app.engine.demandTribute(r.id);
            if (res.ok) {
              app.audio.playJackpot();
              app.spawnParticles(actX0 + actW * 2.5, dipY + 12, 16, ['#fde047', '#4ade80'], 110);
              app.saveNow(false);
              app.markDirty();
            }
          },
        },
      ];

      dipBtns.forEach((db, dIdx) => {
        const bx = actX0 + dIdx * (actW + dGap);
        fillRoundRect(ctx, bx, dipY + 2, actW, dipH - 4, 6, db.bg);
        strokeRoundRect(ctx, bx, dipY + 2, actW, dipH - 4, 6, db.border, 1);
        ctx.font = fontSpec(800, 8.2);
        ctx.fillStyle = db.fg;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(truncateText(ctx, db.label, actW - 4), bx + actW * 0.5, dipY + dipH * 0.5);

        if (db.enabled) {
          const hitTop = Math.max(scrollRect.y, dipY);
          const hitBot = Math.min(sheetBottom, dipY + dipH);
          if (hitBot > hitTop + 3) {
            app.hits.addHit(`war-dip-${i}-${db.key}`, bx, hitTop, actW, hitBot - hitTop, db.onTap);
          }
        }
      });

      // Hit region for FIGHT button (upper main card body — keeps Diplomacy strip below clickable independently!)
      if (!btnDisabled) {
        const hitTop = Math.max(scrollRect.y, ry);
        const hitBot = Math.min(sheetBottom, ry + mainAreaH);
        if (hitBot > hitTop + 4) {
          const rivalId = r.id;
          app.hits.addHit(`war-fight-${i}`, padX, hitTop, innerW, hitBot - hitTop, () => {
            if (app.engine.startLiveBattle(rivalId, app.selectedFormation)) {
              app.audio.playWarHorn();
              app.scrolls.reset(WAR_SCROLL_KEY);
            }
          });
        }
      }
    }
    curY += cardH + rivalGap;
  }

  curY += 4;

  // 6. Bottom 2-Column Ad Actions (`+3 Orders ▶ AD` | `Refresh ▶ AD`) — optional when ads enabled
  if (adsEnabled) {
    const adGap = 8;
    const adW = (innerW - adGap) * 0.5;
    if (curY + adRowH >= cullTop && curY <= cullBot) {
      drawAdActionCard(
        ctx,
        app,
        'war-ad-orders',
        padX,
        curY,
        adW,
        adRowH,
        app.tr('war.ad_orders'),
        s.adWarOrdersLeft <= 0,
        scrollRect.y,
        sheetBottom,
        () => {
          app.audio.playClick();
          app.triggerRewardedAd('war_orders', () => {
            app.engine.rewardAdWarOrders();
            app.audio.playQuestClaim();
          });
        }
      );

      drawAdActionCard(
        ctx,
        app,
        'war-ad-scout',
        padX + adW + adGap,
        curY,
        adW,
        adRowH,
        app.tr('war.ad_refresh'),
        s.adScoutRefreshLeft <= 0,
        scrollRect.y,
        sheetBottom,
        () => {
          app.audio.playClick();
          app.triggerRewardedAd('scout_refresh', () => {
            app.engine.scoutRefreshRivals(true);
            app.audio.playQuestClaim();
          });
        }
      );
    }
  }

  app.scrolls.drawScrollbar(ctx, WAR_SCROLL_KEY);
  ctx.restore();
  strokeRoundRect(ctx, 0.5, sheetTop + 0.5, vw - 1, sheetH, [22, 22, 0, 0], 'rgba(255,255,255,0.55)', 1);
}
