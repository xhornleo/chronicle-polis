import { isDrawableImage } from '../../core/canvas2d';
import { AGES, formatNum } from '../../core/gameData';
import {
  clearSavedGame,
  computeOfflineEarnings,
  getDailyCheckInStatus,
} from '../../core/storageAdapter';
import { NativeAppContext } from '../nativeTypes';
import {
  drawDividerWithDiamond,
  drawGlassPill,
  fontSpec,
  traceChamferedRect,
  truncateText,
} from '../uiPrimitives';
import { drawVectorIcon } from '../vectorIcons';
import { drawTopLevelPerkButton, Rect } from './realmHud';

export interface TitleLayoutRects {
  settingsBtn: Rect;
  dailyGiftBtn: Rect;
  primaryCta: Rect;
  secondaryCta: Rect | null;
}

export interface TitleScreenRenderOptions {
  staticForGpuOverlay?: boolean;
  skipCoverBackground?: boolean;
}

function drawSpacedCenteredText(ctx: CanvasRenderingContext2D, text: string, cx: number, y: number, spacing: number): void {
  if (!text) return;
  if (spacing <= 0) {
    ctx.textAlign = 'center';
    ctx.fillText(text, cx, y);
    return;
  }
  const chars = Array.from(text);
  const widths = chars.map((ch) => ctx.measureText(ch).width);
  const totalW = widths.reduce((a, b) => a + b, 0) + spacing * Math.max(0, chars.length - 1);
  ctx.textAlign = 'left';
  let cur = cx - totalW * 0.5;
  for (let i = 0; i < chars.length; i++) {
    ctx.fillText(chars[i], cur, y);
    cur += widths[i] + spacing;
  }
}

function drawMetallicTitleText(
  ctx: CanvasRenderingContext2D,
  text: string,
  cx: number,
  cy: number,
  fontSize: number,
  letterSpacing: number,
  viewportW: number
): void {
  ctx.save();
  ctx.font = fontSpec(900, fontSize);
  ctx.textBaseline = 'middle';
  const chars = Array.from(text);
  const rawW = chars.reduce((sum, ch, i) => sum + ctx.measureText(ch).width + (i < chars.length - 1 ? letterSpacing : 0), 0);
  const maxW = Math.max(240, viewportW - 24);
  let effSize = fontSize;
  let effSpacing = letterSpacing;
  if (rawW > maxW && rawW > 0) {
    const ratio = maxW / rawW;
    effSize = Math.max(24, Math.floor(fontSize * ratio));
    effSpacing = letterSpacing * ratio;
    ctx.font = fontSpec(900, effSize);
  }

  ctx.save();
  ctx.fillStyle = 'rgba(12, 8, 4, 0.72)';
  ctx.shadowColor = 'rgba(0, 0, 0, 0.78)';
  ctx.shadowBlur = 16;
  ctx.shadowOffsetY = 4;
  drawSpacedCenteredText(ctx, text, cx, cy + 1, effSpacing);
  ctx.restore();

  const grad = ctx.createLinearGradient(0, cy - effSize * 0.52, 0, cy + effSize * 0.52);
  grad.addColorStop(0.0, '#FFFDF2');
  grad.addColorStop(0.22, '#FFF8DC');
  grad.addColorStop(0.52, '#FDE68A');
  grad.addColorStop(0.84, '#F59E0B');
  grad.addColorStop(1.0, '#D97706');
  ctx.fillStyle = grad;
  drawSpacedCenteredText(ctx, text, cx, cy, effSpacing);
  ctx.restore();
}

function drawTitlePrimaryCta(ctx: CanvasRenderingContext2D, r: Rect, label: string, timeSec: number): void {
  const { x, y, w, h } = r;
  const ch = 6;
  ctx.save();
  ctx.fillStyle = 'rgba(12, 7, 3, 0.72)';
  traceChamferedRect(ctx, x, y + 4, w, h, ch);
  ctx.fill();

  const grad = ctx.createLinearGradient(x, y, x, y + h);
  grad.addColorStop(0, '#FEF08A');
  grad.addColorStop(0.38, '#F5B932');
  grad.addColorStop(0.84, '#D97706');
  grad.addColorStop(1, '#B45309');
  ctx.shadowColor = 'rgba(245, 158, 11, 0.36)';
  ctx.shadowBlur = 12;
  ctx.shadowOffsetY = 2;
  ctx.fillStyle = grad;
  traceChamferedRect(ctx, x, y, w, h, ch);
  ctx.fill();
  ctx.shadowColor = 'transparent';
  ctx.shadowBlur = 0;
  ctx.shadowOffsetY = 0;

  ctx.save();
  traceChamferedRect(ctx, x, y, w, h, ch);
  ctx.clip();
  ctx.fillStyle = 'rgba(255, 253, 232, 0.42)';
  ctx.fillRect(x, y, w, 3);
  ctx.fillStyle = 'rgba(92, 41, 8, 0.36)';
  ctx.fillRect(x, y + h - 4, w, 4);

  const phase = (timeSec % 3.4) / 3.4;
  if (phase > 0.62) {
    const p = (phase - 0.62) / 0.38;
    const sheenW = w * 0.38;
    const sx = x - sheenW + p * (w + sheenW * 2.2);
    ctx.save();
    ctx.transform(1, 0, -0.42, 1, sx, y);
    const sg = ctx.createLinearGradient(0, 0, sheenW, 0);
    sg.addColorStop(0, 'rgba(255,255,255,0)');
    sg.addColorStop(0.5, 'rgba(255,252,224,0.42)');
    sg.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = sg;
    ctx.fillRect(0, 0, sheenW, h);
    ctx.restore();
  }
  ctx.restore();

  ctx.strokeStyle = '#3A210B';
  ctx.lineWidth = 2;
  traceChamferedRect(ctx, x + 0.5, y + 0.5, w - 1, h - 1, ch);
  ctx.stroke();
  ctx.strokeStyle = '#FEF3C7';
  ctx.lineWidth = 1.4;
  traceChamferedRect(ctx, x + 2.5, y + 2.5, w - 5, h - 5, ch - 2);
  ctx.stroke();

  ctx.fillStyle = '#78350F';
  for (const [rx, ry] of [[x + 7, y + 7], [x + w - 9.5, y + 7], [x + 7, y + h - 9.5], [x + w - 9.5, y + h - 9.5]]) {
    ctx.fillRect(rx, ry, 2.5, 2.5);
  }

  ctx.fillStyle = '#1C1208';
  ctx.font = fontSpec(900, 14.5);
  ctx.textBaseline = 'middle';
  drawSpacedCenteredText(ctx, label, x + w * 0.5, y + h * 0.5, 1.5);
  ctx.restore();
}

function enterGameFromTitle(app: NativeAppContext, forceNew: boolean): void {
  app.audio.unlock();
  app.audio.switchBgm('realm');
  app.audio.playEraUp();

  const existingEnv = app.savedEnvelope;
  if (forceNew || !existingEnv) {
    clearSavedGame();
    app.savedEnvelope = null;
    app.settings.cardInspectTutDone = false;
    app.persistSettings();
    app.tutorial.cardInspectUid = null;
    app.startGame(true);
    app.engine.recomputeDerived();
    app.activeTab = 'realm';
    app.packModal.open = false;
    app.tutorial.step = 0;
    app.saveNow(false);
    app.markDirty();
    return;
  }

  app.startGame(false);
  app.engine.recomputeDerived();
  const off = computeOfflineEarnings(existingEnv.savedAt, app.engine.getRates());
  app.activeTab = 'realm';
  app.packModal.open = false;
  if (off) app.openModal({ kind: 'offline', reward: off });
  else if (!app.settings.tutorialDone) app.tutorial.step = 0;
  app.saveNow(false);
  app.markDirty();
}

export function getTitleLayout(app: NativeAppContext): TitleLayoutRects {
  const { width: w, height: h } = app.viewport;
  const topY = app.safe.topInset;
  const barH = 28;
  const setW = 86;
  const settingsBtn: Rect = { x: Math.max(12, w - app.safe.row1RightClear - 4 - setW), y: topY + 1, w: setW, h: barH };

  const bottomPad = Math.max(22, app.safe.bottomInset + 18);
  const ctaX = 22;
  const ctaW = Math.max(220, w - 44);
  const ctaH = 50;
  const hasSave = Boolean(app.savedEnvelope);
  const secH = 38;
  const secondaryCta: Rect | null = hasSave ? { x: ctaX, y: h - bottomPad - secH, w: ctaW, h: secH } : null;
  const primaryCta: Rect = { x: ctaX, y: secondaryCta ? secondaryCta.y - 10 - ctaH : h - bottomPad - ctaH, w: ctaW, h: ctaH };

  const ctaBlockTop = app.savedEnvelope?.summary ? primaryCta.y - 53 : primaryCta.y;
  const singleW = Math.min(210, w - 44);
  const dailyGiftBtn: Rect = { x: Math.round((w - singleW) * 0.5), y: ctaBlockTop - 42, w: singleW, h: 32 };

  return { settingsBtn, dailyGiftBtn, primaryCta, secondaryCta };
}

export function renderTitleScreen(ctx: CanvasRenderingContext2D, app: NativeAppContext, opts?: TitleScreenRenderOptions): void {
  const { width: w, height: h } = app.viewport;
  const timeSec = opts?.staticForGpuOverlay ? 0 : app.fx.timeSec;
  const topY = app.safe.topInset;

  if (!opts?.skipCoverBackground) {
    ctx.fillStyle = '#141C24';
    ctx.fillRect(0, 0, w, h);
    const cover = app.assets.get('title_cover');
    if (isDrawableImage(cover)) {
      const iw = cover.naturalWidth || cover.width || w;
      const ih = cover.naturalHeight || cover.height || h;
      const sc = Math.max(w / iw, h / ih) * 1.02;
      ctx.drawImage(cover, (w - iw * sc) * 0.5, (h - ih * sc) * 0.5 - 4, iw * sc, ih * sc);
    }
  }

  const vig = ctx.createLinearGradient(0, 0, 0, h);
  vig.addColorStop(0.0, 'rgba(12, 18, 28, 0.72)');
  vig.addColorStop(0.3, 'rgba(12, 18, 28, 0.14)');
  vig.addColorStop(0.58, 'rgba(12, 18, 28, 0.08)');
  vig.addColorStop(0.88, 'rgba(12, 18, 28, 0.88)');
  vig.addColorStop(1.0, 'rgba(10, 14, 22, 0.96)');
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, w, h);

  // Settings pill
  const setLabel = app.tr('title.settings');
  ctx.save();
  ctx.font = fontSpec(800, 11);
  const setTextW = ctx.measureText(setLabel).width;
  const setW = Math.max(76, Math.ceil(setTextW) + 34);
  const barY = topY + 1;
  const barH = 28;
  const setX = Math.max(12, w - app.safe.row1RightClear - 4 - setW);
  drawGlassPill(ctx, setX, barY, setW, barH, { bg: 'rgba(28, 20, 13, 0.88)', borderColor: '#C9983E', borderWidth: 1.2, radius: 4 });
  const contentStart = setX + (setW - (17 + setTextW)) * 0.5;
  drawVectorIcon(ctx, 'gear', contentStart + 6, barY + barH * 0.5, 12, '#FFF9EB', 2);
  ctx.fillStyle = '#FFF9EB';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(setLabel, contentStart + 17, barY + barH * 0.5 + 0.5);
  ctx.restore();
  app.hits.addHit('title-settings', setX - 4, barY - 4, setW + 8, barH + 8, () => {
    app.audio.unlock();
    app.audio.playClick();
    app.openModal({ kind: 'settings', confirmResetArmed: false, feedbackMsg: '' });
  });

  // Title Crest Cluster
  const kickerY = barY + barH + 22;
  ctx.save();
  ctx.font = fontSpec(900, 10.5);
  ctx.fillStyle = '#FDE68A';
  ctx.textBaseline = 'middle';
  ctx.shadowColor = 'rgba(0,0,0,0.8)';
  ctx.shadowBlur = 10;
  ctx.shadowOffsetY = 2;
  drawSpacedCenteredText(ctx, app.tr('app.kicker'), w * 0.5, kickerY, 3.2);
  ctx.restore();

  const titleY = kickerY + 34;
  drawMetallicTitleText(ctx, app.tr('app.title'), w * 0.5, titleY, 37, app.lang === 'zh' ? 6 : 2.2, w);

  const divY = titleY + 30;
  ctx.save();
  ctx.shadowColor = 'rgba(253, 224, 71, 0.75)';
  ctx.shadowBlur = 10;
  drawDividerWithDiamond(ctx, w * 0.5, divY, 92, '#FDE047', 4.2);
  ctx.restore();

  ctx.save();
  ctx.font = fontSpec(700, 11.8);
  ctx.fillStyle = '#F8FAFC';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.shadowColor = 'rgba(0,0,0,0.88)';
  ctx.shadowBlur = 10;
  ctx.shadowOffsetY = 2;
  ctx.fillText(truncateText(ctx, app.tr('app.tagline'), w - 28), w * 0.5, divY + 19);
  ctx.restore();

  // Daily Packs Gift button
  const layout = getTitleLayout(app);
  const checkIn = getDailyCheckInStatus(app.settings);
  const gRect = layout.dailyGiftBtn;
  drawTopLevelPerkButton(ctx, {
    rect: gRect,
    icon: 'gift',
    label: checkIn.todayCheckedIn ? app.tr('perk.daily_done') : app.tr('perk.daily_label'),
    theme: checkIn.todayCheckedIn ? 'done' : 'daily',
    showRedDot: !checkIn.todayCheckedIn,
    timeSec,
  });
  app.hits.addHit('title-perk-daily', gRect.x - 1, gRect.y - 2, gRect.w + 2, gRect.h + 4, () => {
    app.audio.unlock();
    app.audio.playClick();
    app.openModal({ kind: 'daily_checkin', day: checkIn.nextDay, streak: checkIn.streak, alreadyClaimed: checkIn.todayCheckedIn });
  });

  // Save Preview & CTA Dock
  const env = app.savedEnvelope;
  if (env?.summary) {
    const sum = env.summary;
    const savedAge = AGES[Math.min(AGES.length - 1, sum.ageIndex)] ?? AGES[0];
    const pillY = layout.primaryCta.y - 53;
    const { x: pillX, w: pillW } = layout.primaryCta;
    drawGlassPill(ctx, pillX, pillY, pillW, 44, { bg: 'rgba(15,24,38,0.8)', borderColor: 'rgba(251,191,36,0.48)', borderWidth: 1, radius: 6 });
    ctx.save();
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    ctx.font = fontSpec(900, 11.5);
    ctx.fillStyle = '#FDE68A';
    ctx.fillText(truncateText(ctx, app.tr('title.save_meta', { age: app.t(savedAge.name), year: sum.year }), pillW - 96), pillX + 12, pillY + 15);
    ctx.font = fontSpec(600, 9.5);
    ctx.fillStyle = '#CBD5E1';
    ctx.fillText(truncateText(ctx, app.tr('title.save_detail', { cities: sum.cityCount, pop: formatNum(sum.population), heroes: sum.heroCount }), pillW - 96), pillX + 12, pillY + 31);
    ctx.textAlign = 'right';
    ctx.font = fontSpec(800, 9.5);
    ctx.fillStyle = '#86EFAC';
    ctx.fillText(app.tr('title.save_ready'), pillX + pillW - 12, pillY + 22);
    ctx.restore();

    drawTitlePrimaryCta(ctx, layout.primaryCta, app.tr('title.continue'), timeSec);
    app.hits.addHit('title-continue', layout.primaryCta.x, layout.primaryCta.y, layout.primaryCta.w, layout.primaryCta.h, () => enterGameFromTitle(app, false));

    if (layout.secondaryCta) {
      const sc = layout.secondaryCta;
      drawGlassPill(ctx, sc.x, sc.y, sc.w, sc.h, { bg: 'rgba(15,23,38,0.72)', borderColor: 'rgba(255,255,255,0.3)', borderWidth: 1, radius: 6 });
      ctx.save();
      ctx.fillStyle = '#F1F5F9';
      ctx.font = fontSpec(800, 12);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(app.tr('title.new_game'), sc.x + sc.w * 0.5, sc.y + sc.h * 0.5 + 0.5);
      ctx.restore();
      app.hits.addHit('title-new-game', sc.x, sc.y, sc.w, sc.h, () => {
        app.audio.unlock();
        app.audio.playClick();
        app.openModal({ kind: 'originPicker', mode: 'new', selectedOrigin: 'river_cradle' });
      });
    }
  } else {
    drawTitlePrimaryCta(ctx, layout.primaryCta, app.tr('title.start'), timeSec);
    app.hits.addHit('title-start', layout.primaryCta.x, layout.primaryCta.y, layout.primaryCta.w, layout.primaryCta.h, () => {
      app.audio.unlock();
      app.audio.playClick();
      app.openModal({ kind: 'originPicker', mode: 'new', selectedOrigin: 'river_cradle' });
    });
  }
}
