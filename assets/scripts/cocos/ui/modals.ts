import { EventTouch, Label, Mask, Node } from 'cc';
import {
  AGES,
  COUNCIL_SEATS,
  POLICY_CARDS,
  REGION_NAMES,
  SETTLEMENT_META,
  STAT_META,
  WONDERS,
} from '../../core/gameData';
import { GameEngine, getAgeMultiplier, shardsNeededForLevel } from '../../core/gameEngine';
import { t, tr } from '../../core/i18n';
import { getPlatformDisplayName, UserSettings } from '../../core/storageAdapter';
import { CouncilSeatId, Lang, PersonCard, PolicySlotType, SettlementId } from '../../core/types';
import {
  getAgeCurveSpriteFrame,
  getFullBodySpriteFrame,
  getFullRadarSpriteFrame,
} from '../CocosArtBridge';
import { diffCalendarDays, getLocalDateKey, hasReturnedFromSidebar } from '../TikTokMinisBridge';
import { buildTcgCardNode } from './tcgCard';
import {
  attachSpriteFrame,
  fmtCompact,
  listenTap,
  makeBtn,
  makeLabel,
  makeNode,
  makePanel,
  makeProgressBar,
  makeScrollContainer,
  RARITY_COLOR,
  STAGE_W,
} from './uiKit';

export type ModalKind =
  | 'none'
  | 'settings'
  | 'dossier'
  | 'settlement'
  | 'seatPicker'
  | 'policies'
  | 'crisis'
  | 'techDiscovery'
  | 'offline'
  | 'ttRetention';

export type RetentionModalType = 'desktop' | 'sidebar' | 'day2';

export interface ModalContext {
  engine: GameEngine;
  settings: UserSettings;
  stageH: number;
  screenMode: 'title' | 'game';
  modalKind: ModalKind;
  dossierCardUid: string | null;
  settlementModalId: SettlementId | null;
  seatPickerId: CouncilSeatId | null;
  retentionType: RetentionModalType;
  confirmResetArmed: boolean;
  offlineReward: { elapsedSec: number; gold: number; science: number; pop: number } | null;
  scrollOffsets: Record<string, number>;

  onClose: () => void;
  onSetBgmMuted: (muted: boolean) => void;
  onSetSfxMuted: (muted: boolean) => void;
  onSetSpeed: (spd: 1 | 2) => void;
  onSetZoom: (zoom: number) => void;
  onSetSeason: (mode: UserSettings['seasonMode']) => void;
  onSetLang: (lang: Lang) => void;
  onSaveNow: () => void;
  onReplayTutorial: () => void;
  onGoTitle: () => void;
  onResetSaveTap: () => void;

  onTrainCard: (card: PersonCard) => void;
  onStarUpCard: (card: PersonCard) => void;
  onExtendReignAd: (card: PersonCard) => void;
  onInspectCard: (card: PersonCard) => void;

  onExpandCity: (id: SettlementId) => void;
  onBuildWonder: (wonderId: string, settlementId: SettlementId) => void;
  onOpenSeatPicker: (seatId: CouncilSeatId) => void;
  onAssignSeat: (seatId: CouncilSeatId, uid: string) => void;
  onJumpTech: () => void;
  onSetPolicy: (slot: PolicySlotType, id: string) => void;

  onResolveCrisis: (choiceIdx: 0 | 1) => void;
  onCrisisAdAid: () => void;
  onViewTechOnMap: () => void;
  onClaimOffline: () => void;

  onDesktopAction: () => void;
  onSidebarAction: () => void;
  onDay2Claim: (doubled: boolean) => void;
}

export function renderActiveModalView(modalLayer: Node, ctx: ModalContext): void {
  modalLayer.removeAllChildren();
  if (ctx.modalKind === 'none') return;

  const scrim = makePanel(modalLayer, 'ModalBackdrop', 0, 0, STAGE_W, ctx.stageH, '#070B14CC', 0);
  scrim.on(Node.EventType.TOUCH_START, (e: EventTouch) => {
    e.propagationStopped = true;
  });
  listenTap(scrim, () => {
    if (ctx.modalKind !== 'offline') ctx.onClose();
  });

  const maxCardH = Math.min(ctx.stageH - 120, 1080);
  const cardH =
    ctx.modalKind === 'dossier' || ctx.modalKind === 'settings' || ctx.modalKind === 'seatPicker' || ctx.modalKind === 'policies'
      ? Math.min(maxCardH, 1020)
      : ctx.modalKind === 'settlement' || ctx.modalKind === 'crisis'
      ? Math.min(maxCardH, 920)
      : ctx.modalKind === 'offline' || ctx.modalKind === 'techDiscovery'
      ? 540
      : 660;

  const card = makePanel(scrim, 'ModalCard', 0, 0, 668, cardH, '#F8F4ECFA', 24, '#D97706', 2.5);
  card.on(Node.EventType.TOUCH_START, (e: EventTouch) => {
    e.propagationStopped = true;
  });
  card.on(Node.EventType.TOUCH_END, (e: EventTouch) => {
    e.propagationStopped = true;
  });

  // Fixed non-scrolling Header bar so Close button NEVER scrolls out of sight
  const headH = 74;
  const headY = cardH / 2 - headH / 2;
  const headBg = makePanel(card, 'ModalHead', 0, headY, 664, headH, '#F3EDE0', 22);
  makePanel(headBg, 'HeadDivider', 0, -headH / 2 + 1, 664, 2, '#E2D9C6', 0);

  if (ctx.modalKind !== 'offline') {
    makeBtn(headBg, 'CloseModal', 292, 0, 52, 52, '✕', '#E2DDD0', '#0F172A', ctx.onClose, '#CBD5E1', 22, 26);
  }

  const bodyH = cardH - headH - 12;
  const bodyCy = -headH / 2;

  if (ctx.modalKind === 'dossier') renderDossierModal(headBg, card, bodyCy, bodyH, ctx);
  else if (ctx.modalKind === 'settings') renderSettingsModal(headBg, card, bodyCy, bodyH, ctx);
  else if (ctx.modalKind === 'settlement') renderSettlementModal(headBg, card, bodyCy, bodyH, ctx);
  else if (ctx.modalKind === 'seatPicker') renderSeatPickerModal(headBg, card, bodyCy, bodyH, ctx);
  else if (ctx.modalKind === 'policies') renderPoliciesModal(headBg, card, bodyCy, bodyH, ctx);
  else if (ctx.modalKind === 'crisis') renderCrisisModal(headBg, card, bodyCy, bodyH, ctx);
  else if (ctx.modalKind === 'techDiscovery') renderTechDiscoveryModal(headBg, card, bodyCy, bodyH, ctx);
  else if (ctx.modalKind === 'offline') renderOfflineModal(headBg, card, bodyCy, bodyH, ctx);
  else if (ctx.modalKind === 'ttRetention') renderRetentionModal(headBg, card, bodyCy, bodyH, ctx);
}

// =========================================================================
// 1. FULL CHARACTER DOSSIER MODAL (FULL-BODY LEGO + RADAR + PEAK CURVE!)
// =========================================================================
function renderDossierModal(head: Node, card: Node, bodyCy: number, bodyH: number, ctx: ModalContext): void {
  const s = ctx.engine.state;
  const lang = s.lang;
  const person =
    s.livingRoster.find((c) => c.uid === ctx.dossierCardUid) ??
    s.heroicSpirits.find((c) => c.uid === ctx.dossierCardUid) ??
    s.lastPull?.find((c) => c.uid === ctx.dossierCardUid);
  if (!person) return;

  const pctOfPeak = Math.round(getAgeMultiplier(person) * 100);
  const hdrTxt = person.isAscendedSpirit
    ? `SS · ${tr('card.eternal_spirit', undefined, lang)} Lv.${person.level}`
    : `${person.rarity} · Lv.${person.level} · ${Math.floor(person.currentAge)}/${person.lifespan}y (${pctOfPeak}%)`;
  const rarPill = makePanel(head, 'DosRarPill', -76, 0, 444, 42, RARITY_COLOR[person.rarity], 12);
  makeLabel(rarPill, 'DRT', 0, 0, 426, 34, 18, '#FFFFFF', Label.HorizontalAlign.CENTER, true).string = hdrTxt;

  const hasMilestone = Boolean(person.milestone);
  const hasActions = person.kind !== 'citizen' && !person.isDuplicateShard;
  const hasExtendAd = hasActions && !person.isAscendedSpirit;
  const contentH = 1230 + (hasMilestone ? 110 : 0) + (hasActions ? 220 : 0) + (hasExtendAd ? 84 : 0);

  const { content } = makeScrollContainer(
    card,
    'DossierScroll',
    0,
    bodyCy,
    642,
    bodyH,
    contentH,
    ctx.scrollOffsets.dossier ?? 0,
    (off) => {
      ctx.scrollOffsets.dossier = off;
    }
  );

  let y = -16;

  // Top Hero Showcase: Full-Body LEGO Portrait (left) + Name/Title/Tags/Trait/Meta Chips (right)
  const portW = 204;
  const portH = 278;
  const portFrame = makePanel(content, 'FullBodyFrame', -208, y - portH / 2, portW, portH, '#1E1B2E', 16, '#D97706', 3);
  const portMask = makeNode(portFrame, 'PBMask', portW - 8, portH - 8, 0, 0);
  portMask.addComponent(Mask).type = Mask.Type.GRAPHICS_RECT;
  attachSpriteFrame(portMask, 'FullBodyImg', getFullBodySpriteFrame(person), 0, 0, portW - 8, portH - 8);

  const rx = 112;
  const rw = 398;
  makeLabel(content, 'DosName', rx, y - 22, rw, 38, 28, '#0F172A', Label.HorizontalAlign.LEFT, true).string = t(person.name, lang);
  makeLabel(content, 'DosTitle', rx, y - 56, rw, 28, 19, '#64748B', Label.HorizontalAlign.LEFT, true).string = t(person.title, lang);

  // #LEGO Tags Chips
  let metaCursorY = y - 92;
  if (person.tags && person.tags.length > 0) {
    const tags = person.tags.slice(0, 3);
    const chipW = 126;
    tags.forEach((tg, i) => {
      const cx = rx - rw / 2 + chipW / 2 + i * (chipW + 8);
      const chip = makePanel(content, `Tag_${i}`, cx, metaCursorY, chipW, 28, '#F1ECE0', 14, '#DFD3BC', 1.5);
      makeLabel(chip, 'TL', 0, 0, chipW - 10, 24, 14, '#78350F', Label.HorizontalAlign.CENTER, true).string = `#${t(tg, lang)}`;
    });
    metaCursorY -= 36;
  }

  // Trait Callout
  makeLabel(content, 'TraitNm', rx, metaCursorY, rw, 26, 18, '#B45309', Label.HorizontalAlign.LEFT, true).string = `★ ${t(person.trait.name, lang)}`;
  makeLabel(content, 'TraitDs', rx, metaCursorY - 28, rw, 34, 15, '#475569', Label.HorizontalAlign.LEFT, false, true).string = t(person.trait.desc, lang);

  // 2x2 Meta Chips (ERA, LIFESPAN, ORIGIN, PEAK)
  const chipGridY = y - portH + 54;
  const metaPairs: [string, string][] = [
    [tr('card.era', undefined, lang), t(person.eraLabel, lang)],
    [tr('card.lifespan', undefined, lang), tr('card.lifespan_val', { years: person.lifespan }, lang)],
    [tr('card.origin', undefined, lang), t(REGION_NAMES[person.region].label, lang)],
    [tr('card.peak', undefined, lang), tr('card.peak_range', { start: person.peakStart, end: person.peakEnd }, lang)],
  ];
  metaPairs.forEach(([k, v], idx) => {
    const col = idx % 2;
    const row = Math.floor(idx / 2);
    const cw = 194;
    const ch = 50;
    const cx = rx - rw / 2 + cw / 2 + col * (cw + 10);
    const cy = chipGridY - row * (ch + 8);
    const box = makePanel(content, `Meta_${idx}`, cx, cy, cw, ch, '#FFFFFF', 10, '#E5DED0', 1.5);
    makeLabel(box, 'MK', 0, 12, cw - 14, 18, 13, '#64748B', Label.HorizontalAlign.LEFT, true).string = k;
    makeLabel(box, 'MV', 0, -10, cw - 14, 24, 16, '#0F172A', Label.HorizontalAlign.LEFT, true).string = v;
  });

  y -= portH + 22;

  // Milestone Box
  if (person.milestone) {
    const mBox = makePanel(content, 'MilestoneBox', 0, y - 48, 616, 96, '#FEF3C7', 14, '#F59E0B', 2);
    makeLabel(mBox, 'MHdr', 0, 28, 588, 24, 15, '#B45309', Label.HorizontalAlign.LEFT, true).string = `✦ ${tr(
      'card.milestone',
      undefined,
      lang
    )}`;
    makeLabel(mBox, 'MTxt', 0, -12, 588, 54, 17, '#78350F', Label.HorizontalAlign.LEFT, false, true).string = t(person.milestone, lang);
    y -= 110;
  }

  // Biography Box (+ SS-Only Spirit Skill Banner)
  const hasSsSkill = person.rarity === 'SS' && Boolean(person.activeSkill);
  const bioH = hasSsSkill ? 172 : 132;
  const bioBox = makePanel(content, 'BioBox', 0, y - bioH / 2, 616, bioH, '#FFFFFF', 14, '#E5DED0', 1.5);
  makeLabel(bioBox, 'BHdr', 0, bioH / 2 - 20, 588, 24, 15, '#64748B', Label.HorizontalAlign.LEFT, true).string = tr(
    'card.biography',
    undefined,
    lang
  );
  makeLabel(bioBox, 'BTxt', 0, hasSsSkill ? 8 : -12, 588, 86, 17, '#334155', Label.HorizontalAlign.LEFT, false, true).string = t(
    person.bio,
    lang
  );
  if (hasSsSkill && person.activeSkill) {
    makePanel(bioBox, 'SkLine', 0, -bioH / 2 + 48, 588, 1.5, '#E5DED0', 0);
    const skPrefix = tr(
      person.isAscendedSpirit ? 'card.spirit_skill_active' : 'card.spirit_skill_locked',
      { skill: t(person.activeSkill.name, lang) },
      lang
    );
    makeLabel(bioBox, 'SkTxt', 0, -bioH / 2 + 24, 588, 38, 16, '#B45309', Label.HorizontalAlign.LEFT, true, true).string =
      `${skPrefix} · ${t(person.activeSkill.desc, lang)}`;
  }
  y -= bioH + 16;

  // Full 6-Stat Radar Box (`getFullRadarSpriteFrame`)
  const radarBoxH = 382;
  const radarBox = makePanel(content, 'RadarBox', 0, y - radarBoxH / 2, 616, radarBoxH, '#FFFFFF', 16, '#E5DED0', 1.5);
  makeLabel(radarBox, 'RLeg', 0, radarBoxH / 2 - 22, 588, 28, 15, '#64748B', Label.HorizontalAlign.CENTER, true).string = tr(
    'card.radar_legend',
    undefined,
    lang
  );
  attachSpriteFrame(radarBox, 'FullRadarImg', getFullRadarSpriteFrame(person, lang), 0, -14, 466, 338);
  y -= radarBoxH + 16;

  // Age Peak Growth Curve Box (`getAgeCurveSpriteFrame`)
  const curveBoxH = 204;
  const curveBox = makePanel(content, 'CurveBox', 0, y - curveBoxH / 2, 616, curveBoxH, '#FFFFFF', 16, '#E5DED0', 1.5);
  makeLabel(curveBox, 'CNote', 0, curveBoxH / 2 - 22, 588, 28, 16, '#9A5D0A', Label.HorizontalAlign.CENTER, true).string = t(
    person.peakNote,
    lang
  );
  attachSpriteFrame(curveBox, 'AgeCurveImg', getAgeCurveSpriteFrame(person, lang), 0, -16, 566, 148);
  y -= curveBoxH + 18;

  // Train + Star Up + Extend Reign AD
  if (hasActions) {
    const trainCost = ctx.engine.getTrainCost(person);
    const canTrain = s.gold >= trainCost && person.level < 30;
    const tBox = makePanel(content, 'TrainBox', 0, y - 46, 616, 92, '#F0FDF4', 14, '#86EFAC', 2);
    makeLabel(tBox, 'TT', -82, 16, 420, 28, 19, '#15803D', Label.HorizontalAlign.LEFT, true).string = tr(
      'card.train_title',
      { cur: person.level, next: person.level + 1 },
      lang
    );
    makeLabel(tBox, 'TS', -82, -16, 420, 26, 15, '#475569', Label.HorizontalAlign.LEFT, false).string = tr(
      'card.train_sub',
      undefined,
      lang
    );
    makeBtn(
      tBox,
      'TrainDo',
      212,
      0,
      166,
      54,
      tr('card.train_btn', { cost: fmtCompact(trainCost) }, lang),
      canTrain ? '#15803D' : '#CBD5E1',
      canTrain ? '#FFFFFF' : '#64748B',
      () => {
        if (canTrain) ctx.onTrainCard(person);
      },
      undefined,
      17,
      12
    );
    y -= 106;

    const need = shardsNeededForLevel(person.level);
    const canStar = person.shards >= need;
    const sBox = makePanel(content, 'StarBox', 0, y - 46, 616, 92, '#FFFFFF', 14, '#E5DED0', 1.5);
    makeLabel(sBox, 'ST', -82, 16, 420, 28, 18, '#0F172A', Label.HorizontalAlign.LEFT, true).string = tr(
      'card.star_title',
      { cur: person.shards, need },
      lang
    );
    makeProgressBar(sBox, 'SBar', -82, -16, 412, 12, Math.min(100, (person.shards / need) * 100), '#E2E8F0', '#F59E0B');
    makeBtn(
      sBox,
      'StarDo',
      212,
      0,
      166,
      54,
      tr('card.star_btn', undefined, lang),
      canStar ? '#D97706' : '#CBD5E1',
      canStar ? '#FFFFFF' : '#64748B',
      () => {
        if (canStar) ctx.onStarUpCard(person);
      },
      undefined,
      17,
      12
    );
    y -= 106;
  }

  if (hasExtendAd) {
    makeBtn(
      content,
      'ExtendAdBtn',
      0,
      y - 34,
      616,
      66,
      `▶ [AD] ${tr('card.extend_life', undefined, lang)} (${s.adExtendReignLeft})`,
      s.adExtendReignLeft > 0 ? '#2563EB' : '#94A3B8',
      '#FFFFFF',
      () => {
        if (s.adExtendReignLeft > 0) ctx.onExtendReignAd(person);
      },
      '#93C5FD',
      18,
      14
    );
  }
}

// =========================================================================
// 2. SETTINGS MODAL (SEPARATE BGM & SFX TOGGLES + ZOOM + 4 SEASONS + LANG + SAVE)
// =========================================================================
function renderSettingsModal(head: Node, card: Node, bodyCy: number, bodyH: number, ctx: ModalContext): void {
  const s = ctx.engine.state;
  const lang = s.lang;
  const set = ctx.settings;

  makeLabel(head, 'SetHdr', -42, 0, 520, 44, 24, '#0F172A', Label.HorizontalAlign.LEFT, true).string = `⚙ ${tr(
    'settings.title',
    undefined,
    lang
  )}`;

  const contentH = 1040;
  const { content } = makeScrollContainer(
    card,
    'SettingsScroll',
    0,
    bodyCy,
    642,
    bodyH,
    contentH,
    ctx.scrollOffsets.settings ?? 0,
    (off) => {
      ctx.scrollOffsets.settings = off;
    }
  );

  let y = -22;

  const makeToggleRow = (title: string, sub: string, isOn: boolean, onLabel: string, offLabel: string, onYes: () => void, onNo: () => void) => {
    const row = makePanel(content, `Row_${title}`, 0, y - 38, 616, 76, '#FFFFFF', 14, '#E5DED0', 1.5);
    makeLabel(row, 'L1', -116, 13, 356, 28, 19, '#0F172A', Label.HorizontalAlign.LEFT, true).string = title;
    makeLabel(row, 'L2', -116, -15, 356, 24, 14, '#64748B', Label.HorizontalAlign.LEFT, false).string = sub;
    makeBtn(row, 'BtnOn', 132, 0, 108, 46, onLabel, isOn ? '#D97706' : '#E2E8F0', isOn ? '#FFFFFF' : '#475569', onYes, undefined, 16, 10);
    makeBtn(row, 'BtnOff', 246, 0, 108, 46, offLabel, !isOn ? '#1E293B' : '#E2E8F0', !isOn ? '#FFFFFF' : '#475569', onNo, undefined, 16, 10);
    y -= 88;
  };

  // Separate BGM Music toggle
  const bgmTitle = lang === 'zh' ? '背景音乐 (BGM)' : lang === 'es' ? 'Música (BGM)' : 'Background Music (BGM)';
  const bgmSub = lang === 'zh' ? '温暖古风文明竖琴环绕配乐' : lang === 'es' ? 'Melodía ambiental de civilización' : 'Warm civilization ambient harp loop';
  makeToggleRow(
    bgmTitle,
    bgmSub,
    !set.bgmMuted,
    tr('settings.on', undefined, lang),
    tr('settings.off', undefined, lang),
    () => ctx.onSetBgmMuted(false),
    () => ctx.onSetBgmMuted(true)
  );

  // Separate Sound Effects toggle
  makeToggleRow(
    tr('settings.sfx', undefined, lang),
    tr('settings.sfx_sub', undefined, lang),
    !set.muted,
    tr('settings.on', undefined, lang),
    tr('settings.off', undefined, lang),
    () => ctx.onSetSfxMuted(false),
    () => ctx.onSetSfxMuted(true)
  );

  // Time Speed (1x / 2x)
  makeToggleRow(
    tr('settings.speed', undefined, lang),
    tr('settings.speed_sub', undefined, lang),
    s.timeScale === 1,
    '1×',
    '2×',
    () => ctx.onSetSpeed(1),
    () => ctx.onSetSpeed(2)
  );

  // Map Zoom (Close / Wide)
  makeToggleRow(
    tr('settings.zoom', undefined, lang),
    tr('settings.zoom_sub', undefined, lang),
    set.mapZoom >= 0.9,
    tr('settings.zoom_near', undefined, lang),
    tr('settings.zoom_far', undefined, lang),
    () => ctx.onSetZoom(1.0),
    () => ctx.onSetZoom(0.74)
  );

  // 5-Option Seasonal Cycle Row
  const seasBox = makePanel(content, 'SeasonRow', 0, y - 54, 616, 108, '#FFFFFF', 14, '#E5DED0', 1.5);
  makeLabel(seasBox, 'SHdr', 0, 32, 584, 28, 18, '#0F172A', Label.HorizontalAlign.LEFT, true).string = tr(
    'settings.seasons',
    undefined,
    lang
  );
  const sOpts: { id: UserSettings['seasonMode']; lbl: string }[] = [
    { id: 'auto', lbl: tr('settings.season_auto', undefined, lang) },
    { id: 'spring', lbl: `🌸${tr('season.spring', undefined, lang)}` },
    { id: 'summer', lbl: `☀️${tr('season.summer', undefined, lang)}` },
    { id: 'autumn', lbl: `🍁${tr('season.autumn', undefined, lang)}` },
    { id: 'winter', lbl: `❄️${tr('season.winter', undefined, lang)}` },
  ];
  sOpts.forEach((opt, idx) => {
    const active = set.seasonMode === opt.id;
    const bx = -236 + idx * 118;
    makeBtn(
      seasBox,
      `SM_${opt.id}`,
      bx,
      -18,
      110,
      46,
      opt.lbl,
      active ? '#D97706' : '#E2E8F0',
      active ? '#FFFFFF' : '#334155',
      () => ctx.onSetSeason(opt.id),
      undefined,
      15,
      10
    );
  });
  y -= 120;

  // Language Switcher (EN / 中文 / ES)
  const langBox = makePanel(content, 'LangRow', 0, y - 52, 616, 104, '#FFFFFF', 14, '#E5DED0', 1.5);
  makeLabel(langBox, 'LHdr', 0, 30, 584, 28, 18, '#0F172A', Label.HorizontalAlign.LEFT, true).string = tr(
    'settings.language',
    undefined,
    lang
  );
  const langs: { id: Lang; lbl: string }[] = [
    { id: 'en', lbl: 'English' },
    { id: 'zh', lbl: '简体中文' },
    { id: 'es', lbl: 'Español' },
  ];
  langs.forEach((opt, idx) => {
    const active = lang === opt.id;
    makeBtn(
      langBox,
      `Lang_${opt.id}`,
      -196 + idx * 196,
      -16,
      184,
      46,
      opt.lbl,
      active ? '#D97706' : '#E2E8F0',
      active ? '#FFFFFF' : '#334155',
      () => ctx.onSetLang(opt.id),
      undefined,
      17,
      10
    );
  });
  y -= 118;

  // Save Group
  makeLabel(content, 'SavGrp', 0, y - 14, 608, 28, 17, '#64748B', Label.HorizontalAlign.LEFT, true).string = tr(
    'settings.group_save',
    { platform: getPlatformDisplayName(lang) },
    lang
  );
  y -= 36;
  makeBtn(
    content,
    'SaveNowBtn',
    0,
    y - 32,
    616,
    62,
    `💾 ${tr('settings.save_now', undefined, lang)}`,
    ctx.screenMode === 'game' ? '#15803D' : '#94A3B8',
    '#FFFFFF',
    () => {
      if (ctx.screenMode === 'game') ctx.onSaveNow();
    },
    undefined,
    19,
    14
  );
  y -= 78;

  // Replay Tutorial & Return to Title
  makeBtn(
    content,
    'ReplayTutBtn',
    -156,
    y - 30,
    300,
    60,
    tr('settings.replay_tut', undefined, lang),
    ctx.screenMode === 'game' ? '#D97706' : '#94A3B8',
    '#FFFFFF',
    () => {
      if (ctx.screenMode === 'game') ctx.onReplayTutorial();
    },
    undefined,
    18,
    14
  );
  makeBtn(
    content,
    'GoTitleBtn',
    156,
    y - 30,
    300,
    60,
    tr('settings.go_title', undefined, lang),
    ctx.screenMode === 'game' ? '#334155' : '#94A3B8',
    '#FFFFFF',
    () => {
      if (ctx.screenMode === 'game') ctx.onGoTitle();
    },
    undefined,
    18,
    14
  );
  y -= 78;

  // 2-Tap Reset Save
  makeBtn(
    content,
    'ResetSaveBtn',
    0,
    y - 30,
    616,
    60,
    ctx.confirmResetArmed ? tr('settings.reset_confirm', undefined, lang) : tr('settings.reset_save', undefined, lang),
    ctx.confirmResetArmed ? '#B91C1C' : '#FEE2E2',
    ctx.confirmResetArmed ? '#FFFFFF' : '#991B1B',
    ctx.onResetSaveTap,
    '#FCA5A5',
    18,
    14
  );
}

// =========================================================================
// 3. SETTLEMENT EXPANSION & WORLD WONDER MODAL
// =========================================================================
function renderSettlementModal(head: Node, card: Node, bodyCy: number, bodyH: number, ctx: ModalContext): void {
  const id = ctx.settlementModalId ?? 'capital';
  const s = ctx.engine.state;
  const lang = s.lang;
  const meta = SETTLEMENT_META[id];
  const upLv = ctx.engine.getSettlementUpgradeLevel(id);
  const upCost = ctx.engine.getSettlementUpgradeCost(id);
  const seat = COUNCIL_SEATS.find((x) => x.settlement === id) ?? COUNCIL_SEATS[0];
  const seated = ctx.engine.getCouncilCard(seat.id);
  const wonder = WONDERS.find((w) => w.settlement === id);

  makeLabel(head, 'StHdr', -42, 0, 520, 44, 24, '#0F172A', Label.HorizontalAlign.LEFT, true).string =
    `${t(meta.name, lang)} · Lv.${upLv}`;

  const contentH = 880;
  const { content } = makeScrollContainer(
    card,
    'SettleScroll',
    0,
    bodyCy,
    642,
    bodyH,
    contentH,
    ctx.scrollOffsets.settlement ?? 0,
    (off) => {
      ctx.scrollOffsets.settlement = off;
    }
  );

  let y = -16;
  makeLabel(content, 'StDesc', 0, y - 22, 608, 44, 18, '#475569', Label.HorizontalAlign.LEFT, false, true).string = t(meta.desc, lang);
  y -= 54;

  const adjBox = makePanel(content, 'AdjBox', 0, y - 28, 616, 54, '#F0FDF4', 12, '#86EFAC', 1.5);
  makeLabel(adjBox, 'AdjTxt', 0, 0, 588, 42, 16, '#15803D', Label.HorizontalAlign.LEFT, true, true).string = `✦ ${t(meta.adjacency, lang)}`;
  y -= 68;

  // Expand City card
  const canUp = upLv < 10 && s.gold >= upCost;
  const expBox = makePanel(content, 'ExpBox', 0, y - 48, 616, 96, '#FEF3C7', 14, '#F59E0B', 2);
  makeLabel(expBox, 'ET', -84, 16, 420, 28, 19, '#B45309', Label.HorizontalAlign.LEFT, true).string = tr(
    'settlement.expand_title',
    { cur: upLv, arrow: upLv < 10 ? ` → Lv.${upLv + 1}` : '' },
    lang
  );
  makeLabel(expBox, 'ES', -84, -16, 420, 26, 15, '#475569', Label.HorizontalAlign.LEFT, false).string = tr(
    'settlement.expand_sub',
    undefined,
    lang
  );
  makeBtn(
    expBox,
    'ExpandGo',
    214,
    0,
    160,
    56,
    upLv >= 10 ? 'MAX' : `${fmtCompact(upCost)}G`,
    canUp ? '#D97706' : '#CBD5E1',
    canUp ? '#FFFFFF' : '#64748B',
    () => {
      if (canUp) ctx.onExpandCity(id);
    },
    undefined,
    19,
    12
  );
  y -= 112;

  // City World Wonder
  if (wonder) {
    const built = s.builtWonderIds.includes(wonder.id);
    const canBuild = !built && s.ageIndex >= wonder.unlockAge && s.gold >= wonder.goldCost && s.science >= wonder.sciCost;
    const wBox = makePanel(content, 'WonderBox', 0, y - 74, 616, 148, built ? '#FFFBEB' : '#FFFFFF', 14, built ? '#F59E0B' : '#E2D8C5', 2);
    makeLabel(wBox, 'WK', -82, 46, 420, 24, 15, '#B45309', Label.HorizontalAlign.LEFT, true).string = `★ ${tr(
      'settlement.wonder_kicker',
      undefined,
      lang
    )}`;
    makeLabel(wBox, 'WN', -82, 16, 420, 30, 21, '#0F172A', Label.HorizontalAlign.LEFT, true).string = t(wonder.name, lang);
    makeLabel(wBox, 'WD', -82, -16, 420, 30, 16, '#475569', Label.HorizontalAlign.LEFT, false).string = t(wonder.desc, lang);
    if (!built) {
      makeLabel(wBox, 'WC', -82, -46, 420, 24, 15, '#64748B', Label.HorizontalAlign.LEFT, true).string =
        `${fmtCompact(wonder.goldCost)}G · ${fmtCompact(wonder.sciCost)}S`;
    }
    makeBtn(
      wBox,
      'BuildWonderBtn',
      214,
      0,
      160,
      58,
      built ? tr('settlement.wonder_built', undefined, lang) : tr('settlement.wonder_build', undefined, lang),
      built ? '#15803D' : canBuild ? '#D97706' : '#CBD5E1',
      built || canBuild ? '#FFFFFF' : '#64748B',
      () => {
        if (canBuild) ctx.onBuildWonder(wonder.id, id);
      },
      undefined,
      17,
      12
    );
    y -= 164;
  }

  // Seated Official Showcase
  makeLabel(content, 'SeatHdr', 0, y - 14, 608, 28, 18, '#9A5D0A', Label.HorizontalAlign.LEFT, true).string =
    `${t(seat.name, lang)} · ${t(STAT_META[seat.stat].label, lang)} ${ctx.engine.getSeatScore(seat.id)}`;
  y -= 36;

  if (seated) {
    buildTcgCardNode(content, {
      card: seated,
      lang,
      w: 248,
      h: 320,
      x: 0,
      y: y - 160,
      compact: true,
      onInspect: ctx.onInspectCard,
    });
    y -= 338;
  } else {
    const vac = makePanel(content, 'VacBox', 0, y - 34, 616, 68, '#FFFFFF', 14, '#E2D8C5', 1.5);
    makeLabel(vac, 'VT', 0, 0, 584, 48, 17, '#64748B', Label.HorizontalAlign.CENTER, false, true).string = tr(
      'settlement.seat_vacant',
      undefined,
      lang
    );
    y -= 84;
  }

  makeBtn(content, 'StAssignBtn', -156, y - 32, 300, 62, tr('settlement.assign_seat', undefined, lang), '#D97706', '#FFFFFF', () =>
    ctx.onOpenSeatPicker(seat.id), '#FDE68A', 19, 14);
  makeBtn(content, 'StTechBtn', 156, y - 32, 300, 62, tr('settlement.tech_tree', undefined, lang), '#1E293B', '#FFFFFF', ctx.onJumpTech, undefined, 19, 14);
}

// =========================================================================
// 4. SEAT PICKER MODAL (2-COLUMN UPRIGHT TCG CARDS!)
// =========================================================================
function renderSeatPickerModal(head: Node, card: Node, bodyCy: number, bodyH: number, ctx: ModalContext): void {
  const seatId = ctx.seatPickerId ?? 'archon';
  const seat = COUNCIL_SEATS.find((x) => x.id === seatId) ?? COUNCIL_SEATS[0];
  const lang = ctx.engine.state.lang;

  makeLabel(head, 'PickHdr', -42, 0, 520, 44, 21, '#0F172A', Label.HorizontalAlign.LEFT, true).string = tr(
    'council.pick_seat_title',
    { seat: t(seat.name, lang), stat: t(STAT_META[seat.stat].label, lang) },
    lang
  );

  const sorted = [...ctx.engine.state.livingRoster].sort((a, b) => b.stats[seat.stat] - a.stats[seat.stat]);
  const cardW = 300;
  const cardH = 382;
  const gap = 14;
  const rows = Math.max(1, Math.ceil(sorted.length / 2));
  const contentH = rows * (cardH + gap) + 28;

  const { content } = makeScrollContainer(
    card,
    'PickerScroll',
    0,
    bodyCy,
    642,
    bodyH,
    contentH,
    ctx.scrollOffsets.seatPicker ?? 0,
    (off) => {
      ctx.scrollOffsets.seatPicker = off;
    }
  );

  sorted.forEach((c, idx) => {
    const col = idx % 2;
    const row = Math.floor(idx / 2);
    const cx = col === 0 ? -(cardW / 2 + gap / 2) : cardW / 2 + gap / 2;
    const cy = -14 - cardH / 2 - row * (cardH + gap);
    buildTcgCardNode(content, {
      card: c,
      lang,
      w: cardW,
      h: cardH,
      x: cx,
      y: cy,
      onInspect: ctx.onInspectCard,
      actions: [
        {
          text: tr('council.seat_btn', undefined, lang),
          fillHex: '#D97706',
          inkHex: '#FFFFFF',
          onClick: () => ctx.onAssignSeat(seatId, c.uid),
        },
      ],
    });
  });
}

// =========================================================================
// 5. 3-SLOT GOVERNMENT POLICY DECK MODAL
// =========================================================================
function renderPoliciesModal(head: Node, card: Node, bodyCy: number, bodyH: number, ctx: ModalContext): void {
  const s = ctx.engine.state;
  const lang = s.lang;
  makeLabel(head, 'PolHdr', -42, 0, 520, 44, 22, '#0F172A', Label.HorizontalAlign.LEFT, true).string = `✦ ${tr(
    'policy.modal_title',
    undefined,
    lang
  )}`;

  const slotMeta: { id: PolicySlotType; titleKey: string; color: string }[] = [
    { id: 'military', titleKey: 'policy.slot_military', color: '#DC2626' },
    { id: 'economic', titleKey: 'policy.slot_economic', color: '#CA8A04' },
    { id: 'science', titleKey: 'policy.slot_science', color: '#2563EB' },
  ];

  const contentH = 980;
  const { content } = makeScrollContainer(
    card,
    'PoliciesScroll',
    0,
    bodyCy,
    642,
    bodyH,
    contentH,
    ctx.scrollOffsets.policies ?? 0,
    (off) => {
      ctx.scrollOffsets.policies = off;
    }
  );

  let y = -16;
  for (const sl of slotMeta) {
    makeLabel(content, `SH_${sl.id}`, 0, y - 14, 608, 28, 19, sl.color, Label.HorizontalAlign.LEFT, true).string = tr(
      sl.titleKey,
      undefined,
      lang
    );
    y -= 36;
    const cards = POLICY_CARDS.filter((p) => p.slot === sl.id);
    for (const p of cards) {
      const active = s.activePolicies[sl.id] === p.id;
      const locked = s.ageIndex < p.unlockAge;
      const row = makePanel(
        content,
        `Pol_${p.id}`,
        0,
        y - 42,
        616,
        84,
        active ? '#FFFBEB' : locked ? '#F1F5F9' : '#FFFFFF',
        14,
        active ? '#F59E0B' : '#D7CEBC',
        active ? 2.5 : 1.5
      );
      makePanel(row, 'Stripe', -303, 0, 10, 80, sl.color, 4);
      makeLabel(row, 'PN', -62, 16, 442, 28, 19, locked ? '#94A3B8' : '#0F172A', Label.HorizontalAlign.LEFT, true).string =
        `${t(p.name, lang)}${active ? ` ${tr('policy.active_tag', undefined, lang)}` : ''}`;
      makeLabel(row, 'PD', -62, -16, 442, 26, 15, locked ? '#94A3B8' : '#475569', Label.HorizontalAlign.LEFT, false).string = t(p.desc, lang);
      const badgeTxt = locked
        ? tr('policy.unlock_age', { age: p.unlockAge + 1 }, lang)
        : active
        ? tr('policy.equipped', undefined, lang)
        : tr('policy.equip', undefined, lang);
      makeLabel(row, 'PB', 236, 0, 124, 34, 16, locked ? '#94A3B8' : active ? '#B45309' : '#2563EB', Label.HorizontalAlign.RIGHT, true).string =
        badgeTxt;

      if (!locked) {
        listenTap(row, () => ctx.onSetPolicy(sl.id, p.id));
      }
      y -= 94;
    }
    y -= 10;
  }
}

// =========================================================================
// 6. CRISIS / CONTINENTAL EVENT MODAL (FIXED type + baseThreshold!)
// =========================================================================
function renderCrisisModal(head: Node, card: Node, bodyCy: number, bodyH: number, ctx: ModalContext): void {
  const s = ctx.engine.state;
  const lang = s.lang;
  const c = s.activeCrisis;
  if (!c) return;

  const isGood = c.type === 'opportunity' || c.type === 'discovery' || c.type === 'festival';
  makeLabel(head, 'CrHdr', -42, 0, 520, 40, 20, isGood ? '#B45309' : '#DC2626', Label.HorizontalAlign.LEFT, true).string =
    `${isGood ? '✦' : '!'} ${tr(isGood ? 'crisis.header_good' : 'crisis.header', undefined, lang)}`;

  const contentH = 820;
  const { content } = makeScrollContainer(
    card,
    'CrisisScroll',
    0,
    bodyCy,
    642,
    bodyH,
    contentH,
    0
  );

  let y = -18;
  makeLabel(content, 'CrTitle', 0, y - 18, 608, 38, 25, '#0F172A', Label.HorizontalAlign.LEFT, true).string = t(c.title, lang);
  y -= 48;
  makeLabel(content, 'CrDesc', 0, y - 34, 608, 72, 18, '#475569', Label.HorizontalAlign.LEFT, false, true).string = t(c.desc, lang);
  y -= 86;

  c.choices.forEach((ch, idx) => {
    const seatMeta = COUNCIL_SEATS.find((x) => x.id === ch.seat)!;
    const seated = ctx.engine.getCouncilCard(ch.seat);
    const curScore = ctx.engine.getSeatScore(ch.seat);
    const req = ctx.engine.getCrisisThreshold(ch.baseThreshold);
    const chance = ctx.engine.getCrisisWinChance(ch.seat, ch.baseThreshold);
    const isStrong = curScore >= req;

    const optH = 224;
    const box = makePanel(
      content,
      `CrOpt_${idx}`,
      0,
      y - optH / 2,
      616,
      optH,
      isStrong ? '#F4FDF7' : '#FFF7F7',
      16,
      isStrong ? '#22C55E' : '#FCA5A5',
      2
    );
    makeLabel(box, 'CL', -84, 80, 420, 30, 20, '#0F172A', Label.HorizontalAlign.LEFT, true).string = `${idx + 1}. ${t(ch.label, lang)}`;
    makeLabel(box, 'CCh', 216, 80, 160, 30, 18, isStrong ? '#15803D' : '#DC2626', Label.HorizontalAlign.RIGHT, true).string = tr(
      'crisis.chance',
      { chance },
      lang
    );
    makeLabel(box, 'CChk', 0, 42, 584, 30, 16, '#475569', Label.HorizontalAlign.LEFT, false).string = tr(
      'crisis.check_line',
      {
        seat: t(seatMeta.name, lang),
        stat: t(STAT_META[seatMeta.stat].label, lang),
        holder: seated ? t(seated.name, lang) : tr('crisis.vacant', undefined, lang),
        score: curScore,
        req,
      },
      lang
    );
    makeProgressBar(box, 'CBar', 0, 12, 584, 12, Math.min(100, (curScore / Math.max(1, req)) * 100), '#E2E8F0', isStrong ? '#22C55E' : '#EF4444');
    makeLabel(box, 'COut', 0, -20, 584, 30, 15, '#64748B', Label.HorizontalAlign.LEFT, false).string = tr(
      'crisis.outcome_line',
      {
        gold: Math.round(ch.rewardGold * AGES[s.ageIndex].popMultiplier),
        packs: ch.rewardPacks,
        pop: Math.round(ch.failPopLossPct * 100),
        goldLoss: Math.round(ch.failGoldLossPct * 100),
      },
      lang
    );

    if (isStrong) {
      makeBtn(box, `Exec_${idx}`, 0, -72, 584, 54, tr('crisis.execute', undefined, lang), '#15803D', '#FFFFFF', () =>
        ctx.onResolveCrisis(idx as 0 | 1), undefined, 18, 12);
    } else {
      makeBtn(box, `Exec_${idx}`, -110, -72, 360, 54, tr('crisis.risk_it', undefined, lang), '#DC2626', '#FFFFFF', () =>
        ctx.onResolveCrisis(idx as 0 | 1), undefined, 18, 12);
      makeBtn(box, `Swap_${idx}`, 192, -72, 200, 54, tr('crisis.swap_official', undefined, lang), '#D97706', '#FFFFFF', () =>
        ctx.onOpenSeatPicker(ch.seat), undefined, 17, 12);
    }
    y -= optH + 14;
  });

  makeBtn(
    content,
    'CrisisAdBtn',
    0,
    y - 36,
    616,
    68,
    `▶ [AD] ${tr('crisis.ad_aid', undefined, lang)}`,
    '#2563EB',
    '#FFFFFF',
    ctx.onCrisisAdAid,
    '#93C5FD',
    18,
    14
  );
}

// =========================================================================
// 7. TECH DISCOVERY CELEBRATION MODAL -> JUMP TO MAP SKY-PILLAR!
// =========================================================================
function renderTechDiscoveryModal(head: Node, card: Node, bodyCy: number, _bodyH: number, ctx: ModalContext): void {
  const node = ctx.engine.state.recentTechUnlock;
  const lang = ctx.engine.state.lang;
  if (!node) return;

  makeLabel(head, 'TDK', -42, 0, 520, 40, 19, '#15803D', Label.HorizontalAlign.LEFT, true).string = `✦ ${tr(
    'tech.discovery_kicker',
    undefined,
    lang
  )}`;

  makeLabel(card, 'TDName', 0, bodyCy + 114, 600, 48, 32, '#0F172A', Label.HorizontalAlign.CENTER, true).string = t(node.name, lang);
  makeLabel(card, 'TDMap', 0, bodyCy + 56, 600, 38, 22, '#2563EB', Label.HorizontalAlign.CENTER, true).string = t(node.mapUnlockLabel, lang);
  makeLabel(card, 'TDDesc', 0, bodyCy - 18, 580, 74, 19, '#475569', Label.HorizontalAlign.CENTER, false, true).string = t(node.desc, lang);

  makeBtn(
    card,
    'SeeOnMapBtn',
    0,
    bodyCy - 134,
    560,
    78,
    `✦ ${tr('tech.view_map', undefined, lang)}`,
    '#15803D',
    '#FFFFFF',
    ctx.onViewTechOnMap,
    '#86EFAC',
    21,
    18
  );
}

// =========================================================================
// 8. OFFLINE IDLE EARNINGS WELCOME BACK MODAL
// =========================================================================
function renderOfflineModal(head: Node, card: Node, bodyCy: number, _bodyH: number, ctx: ModalContext): void {
  const rw = ctx.offlineReward;
  const lang = ctx.engine.state.lang;
  if (!rw) return;

  const mins = Math.max(1, Math.round(rw.elapsedSec / 60));
  const durTxt =
    mins >= 60 ? tr('offline.dur_hm', { h: Math.floor(mins / 60), m: mins % 60 }, lang) : tr('offline.dur_m', { m: mins }, lang);

  makeLabel(head, 'OffK', 0, 0, 620, 40, 19, '#B45309', Label.HorizontalAlign.CENTER, true).string = tr('offline.kicker', undefined, lang);
  makeLabel(card, 'OffT', 0, bodyCy + 124, 600, 44, 30, '#0F172A', Label.HorizontalAlign.CENTER, true).string = tr(
    'offline.title',
    undefined,
    lang
  );
  makeLabel(card, 'OffD', 0, bodyCy + 76, 580, 34, 19, '#64748B', Label.HorizontalAlign.CENTER, false).string = tr(
    'offline.desc',
    { duration: durTxt },
    lang
  );

  const items: [string, string, string][] = [
    [tr('offline.gold', undefined, lang), `+${fmtCompact(rw.gold)}`, '#D97706'],
    [tr('offline.science', undefined, lang), `+${fmtCompact(rw.science)}`, '#2563EB'],
    [tr('offline.pop', undefined, lang), `+${fmtCompact(rw.pop)}`, '#15803D'],
  ];
  items.forEach(([k, v, col], idx) => {
    const box = makePanel(card, `Off_${idx}`, -198 + idx * 198, bodyCy - 14, 184, 108, '#FFFFFF', 14, '#E5DED0', 1.5);
    makeLabel(box, 'K', 0, 24, 166, 26, 17, '#64748B', Label.HorizontalAlign.CENTER, true).string = k;
    makeLabel(box, 'V', 0, -16, 166, 40, 28, col, Label.HorizontalAlign.CENTER, true).string = v;
  });

  makeBtn(
    card,
    'ClaimOfflineBtn',
    0,
    bodyCy - 138,
    560,
    78,
    tr('offline.claim', undefined, lang),
    '#D97706',
    '#FFFFFF',
    ctx.onClaimOffline,
    '#FDE68A',
    22,
    18
  );
}

// =========================================================================
// 9. TIKTOK MINIS RETENTION MODALS (DESKTOP / SIDEBAR / DAY-2)
// =========================================================================
function renderRetentionModal(head: Node, card: Node, bodyCy: number, _bodyH: number, ctx: ModalContext): void {
  const s = ctx.engine.state;
  const lang = s.lang;
  const set = ctx.settings;
  const today = getLocalDateKey();
  const ageMul = AGES[s.ageIndex].popMultiplier;

  if (ctx.retentionType === 'desktop') {
    const gold = Math.round(250 * ageMul);
    makeLabel(head, 'RT', -42, 0, 520, 40, 22, '#B45309', Label.HorizontalAlign.LEFT, true).string = `✦ ${tr(
      'tt.desktop_title',
      undefined,
      lang
    )}`;
    makeLabel(card, 'RD', 0, bodyCy + 116, 592, 100, 20, '#334155', Label.HorizontalAlign.CENTER, false, true).string = tr(
      'tt.desktop_desc',
      { packs: 2, gold },
      lang
    );
    const box = makePanel(card, 'RBox', 0, bodyCy + 4, 520, 96, '#FFFBEB', 16, '#F59E0B', 2);
    makeLabel(box, 'R1', -126, 0, 230, 56, 26, '#D97706', Label.HorizontalAlign.CENTER, true).string = `+2 ${tr('nav.packs', undefined, lang)}`;
    makeLabel(box, 'R2', 126, 0, 230, 56, 26, '#15803D', Label.HorizontalAlign.CENTER, true).string = `+${fmtCompact(gold)}G`;

    const claimed = set.desktopClaimed;
    makeBtn(
      card,
      'DeskGo',
      0,
      bodyCy - 130,
      560,
      78,
      claimed ? tr('tt.desktop_done', undefined, lang) : tr('tt.desktop_cta', undefined, lang),
      claimed ? '#64748B' : '#D97706',
      '#FFFFFF',
      () => {
        if (!claimed) ctx.onDesktopAction();
      },
      claimed ? undefined : '#FDE68A',
      21,
      16
    );
    return;
  }

  if (ctx.retentionType === 'sidebar') {
    const gold = Math.round(200 * ageMul);
    const claimed = set.sidebarClaimedDate === today;
    const ready = !claimed && hasReturnedFromSidebar();
    makeLabel(head, 'RT', -42, 0, 520, 40, 22, '#2563EB', Label.HorizontalAlign.LEFT, true).string = `✦ ${tr(
      'tt.sidebar_title',
      undefined,
      lang
    )}`;
    makeLabel(card, 'RD', 0, bodyCy + 116, 592, 100, 20, '#334155', Label.HorizontalAlign.CENTER, false, true).string = tr(
      'tt.sidebar_desc',
      { packs: 2, gold },
      lang
    );
    const box = makePanel(card, 'RBox', 0, bodyCy + 4, 520, 96, '#EFF6FF', 16, '#3B82F6', 2);
    makeLabel(box, 'R1', -126, 0, 230, 56, 26, '#2563EB', Label.HorizontalAlign.CENTER, true).string = `+2 ${tr('nav.packs', undefined, lang)}`;
    makeLabel(box, 'R2', 126, 0, 230, 56, 26, '#15803D', Label.HorizontalAlign.CENTER, true).string = `+${fmtCompact(gold)}G`;

    makeBtn(
      card,
      'SideGo',
      0,
      bodyCy - 130,
      560,
      78,
      claimed
        ? tr('tt.sidebar_done', undefined, lang)
        : ready
        ? tr('tt.sidebar_claim', undefined, lang)
        : tr('tt.sidebar_go', undefined, lang),
      claimed ? '#64748B' : ready ? '#15803D' : '#2563EB',
      '#FFFFFF',
      () => {
        if (!claimed) ctx.onSidebarAction();
      },
      '#BFDBFE',
      21,
      16
    );
    return;
  }

  // Day-2 Milestone
  const gold = Math.round(350 * ageMul);
  const claimed = set.day2Claimed;
  const unlocked = diffCalendarDays(set.firstLoginDate, today) >= 1;
  makeLabel(head, 'RT', -42, 0, 520, 40, 22, '#B45309', Label.HorizontalAlign.LEFT, true).string = `✦ ${tr(
    'tt.day2_title',
    undefined,
    lang
  )}`;
  makeLabel(card, 'RD', 0, bodyCy + 126, 592, 92, 20, '#334155', Label.HorizontalAlign.CENTER, false, true).string = unlocked
    ? tr('tt.day2_desc_ready', { packs: 3, gold }, lang)
    : tr('tt.day2_desc_locked', { packs: 3, gold }, lang);

  const box = makePanel(card, 'RBox', 0, bodyCy + 26, 520, 88, '#FFFBEB', 16, '#F59E0B', 2);
  makeLabel(box, 'R1', -126, 0, 230, 52, 24, '#D97706', Label.HorizontalAlign.CENTER, true).string = `+3 / +6 ${tr('nav.packs', undefined, lang)}`;
  makeLabel(box, 'R2', 126, 0, 230, 52, 24, '#15803D', Label.HorizontalAlign.CENTER, true).string = `+${fmtCompact(gold)}G`;

  if (!claimed && unlocked) {
    makeBtn(
      card,
      'Day2Ad2x',
      0,
      bodyCy - 86,
      560,
      72,
      `▶ [2× AD] ${tr('tt.day2_claim_2x', { packs: 6 }, lang)}`,
      '#D97706',
      '#FFFFFF',
      () => ctx.onDay2Claim(true),
      '#FDE68A',
      20,
      16
    );
    makeBtn(
      card,
      'Day2Norm',
      0,
      bodyCy - 172,
      560,
      68,
      tr('tt.day2_claim', { packs: 3, gold: fmtCompact(gold) }, lang),
      '#15803D',
      '#FFFFFF',
      () => ctx.onDay2Claim(false),
      '#86EFAC',
      19,
      16
    );
  } else {
    makeBtn(
      card,
      'Day2Done',
      0,
      bodyCy - 122,
      560,
      76,
      claimed ? tr('tt.day2_done', undefined, lang) : tr('tt.day2_tomorrow', undefined, lang),
      '#64748B',
      '#FFFFFF',
      () => {},
      undefined,
      20,
      16
    );
  }
}
