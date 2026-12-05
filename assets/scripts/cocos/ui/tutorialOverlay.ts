import { EventTouch, Graphics, Label, Mask, Node, Sprite, tween, Vec3 } from 'cc';
import { HEROIC_SPIRITS } from '../../core/gameData';
import { buildHeroicCard } from '../../core/gameEngine';
import { t, tr } from '../../core/i18n';
import { Lang, PersonCard } from '../../core/types';
import { getHeadshotSpriteFrame } from '../CocosArtBridge';
import { attachSpriteFrame, hex, listenTap, makeBtn, makeLabel, makeNode, makePanel, STAGE_W } from './uiKit';

export interface SpotlightRect {
  /** Center X in Cocos stage space (-360..360) */
  cx: number;
  /** Center Y in Cocos stage space (-stageH/2..stageH/2) */
  cy: number;
  w: number;
  h: number;
}

export interface TutorialStepSpec {
  rect: SpotlightRect;
  titleKey: string;
  bodyKey: string;
  cardAbove: boolean;
  ctaKey?: string;
}

let cachedGuideCard: PersonCard | null = null;
function getGuideCard(): PersonCard {
  if (!cachedGuideCard) {
    const tpl =
      HEROIC_SPIRITS.find((h) => h.id === 'herodotus') ??
      HEROIC_SPIRITS.find((h) => h.id === 'aristotle') ??
      HEROIC_SPIRITS[0];
    cachedGuideCard = buildHeroicCard(tpl, false, 38);
  }
  return cachedGuideCard;
}

/**
 * Draws a 4-quadrant dimmed mask leaving a clean luminous cutout around `rect` + pulsing golden focus ring!
 */
function renderSpotlightCutout(parent: Node, stageH: number, rect: SpotlightRect): Node {
  const halfW = STAGE_W / 2;
  const halfH = stageH / 2;
  const left = Math.max(-halfW, rect.cx - rect.w / 2);
  const right = Math.min(halfW, rect.cx + rect.w / 2);
  const bottom = Math.max(-halfH, rect.cy - rect.h / 2);
  const top = Math.min(halfH, rect.cy + rect.h / 2);

  const maskNode = makeNode(parent, 'TutMask', STAGE_W, stageH, 0, 0);
  const g = maskNode.addComponent(Graphics);
  g.fillColor = hex('#080C16B8');
  // Top bar
  if (halfH > top) g.rect(-halfW, top, STAGE_W, halfH - top);
  // Bottom bar
  if (bottom > -halfH) g.rect(-halfW, -halfH, STAGE_W, bottom - -halfH);
  // Left band
  if (left > -halfW) g.rect(-halfW, bottom, left - -halfW, top - bottom);
  // Right band
  if (halfW > right) g.rect(right, bottom, halfW - right, top - bottom);
  g.fill();

  // Swallow touches on dimmed area
  maskNode.on(Node.EventType.TOUCH_START, (e: EventTouch) => {
    e.propagationStopped = true;
  });

  // Pulsing golden spotlight frame
  const ring = makeNode(parent, 'SpotlightRing', rect.w + 10, rect.h + 10, rect.cx, rect.cy);
  const rg = ring.addComponent(Graphics);
  rg.strokeColor = hex('#FDE047');
  rg.lineWidth = 4;
  rg.roundRect(-(rect.w + 10) / 2, -(rect.h + 10) / 2, rect.w + 10, rect.h + 10, 18);
  rg.stroke();
  rg.strokeColor = hex('#F59E0B88');
  rg.lineWidth = 8;
  rg.roundRect(-(rect.w + 18) / 2, -(rect.h + 18) / 2, rect.w + 18, rect.h + 18, 22);
  rg.stroke();

  tween(ring)
    .repeatForever(
      tween()
        .to(0.65, { scale: new Vec3(1.03, 1.03, 1) }, { easing: 'sineInOut' })
        .to(0.65, { scale: new Vec3(0.99, 0.99, 1) }, { easing: 'sineInOut' })
    )
    .start();

  return ring;
}

/**
 * Interactive 6-Step Chief Historian Spotlight Tutorial!
 */
export function renderTutorialStepOverlay(
  host: Node,
  stageH: number,
  stepIndex: number,
  steps: TutorialStepSpec[],
  lang: Lang,
  onSkip: () => void,
  onNext: () => void
): void {
  host.removeAllChildren();
  if (stepIndex < 0 || stepIndex >= steps.length) return;

  const step = steps[stepIndex];
  const isLast = stepIndex === steps.length - 1;
  renderSpotlightCutout(host, stageH, step.rect);

  // Warm parchment Chief Historian card
  const cardW = 640;
  const cardH = 296;
  const halfH = stageH / 2;
  const rawY = step.cardAbove
    ? step.rect.cy + step.rect.h / 2 + cardH / 2 + 28
    : step.rect.cy - step.rect.h / 2 - cardH / 2 - 28;
  const cardY = Math.max(-halfH + cardH / 2 + 34, Math.min(halfH - cardH / 2 - 120, rawY));

  const card = makePanel(host, 'TutCard', 0, cardY, cardW, cardH, '#FFFBF0FA', 22, '#F59E0B', 3);
  card.on(Node.EventType.TOUCH_START, (e: EventTouch) => {
    e.propagationStopped = true;
  });

  // Chief Historian LEGO Portrait
  const avWrap = makePanel(card, 'GuideFrame', -246, 76, 94, 94, '#FEF3C7', 16, '#D97706', 2.5);
  const avMask = makeNode(avWrap, 'AvMask', 86, 86, 0, 0);
  avMask.addComponent(Mask).type = Mask.Type.GRAPHICS_RECT;
  attachSpriteFrame(avMask, 'GuideImg', getHeadshotSpriteFrame(getGuideCard()), 0, 0, 86, 86);

  // Step Badge + Title
  const badge = makePanel(card, 'StepBadge', -42, 104, 286, 30, '#FEF3C7', 15, '#F59E0B99', 1.5);
  makeLabel(badge, 'SBT', 0, 0, 270, 26, 15, '#B45309', Label.HorizontalAlign.CENTER, true).string = tr(
    'tut.badge',
    { step: stepIndex + 1, total: steps.length },
    lang
  );

  makeLabel(card, 'TutTitle', 54, 60, 472, 42, 23, '#0F172A', Label.HorizontalAlign.LEFT, true).string = tr(
    step.titleKey,
    undefined,
    lang
  );

  // Body Text
  const bodyLbl = makeLabel(card, 'TutBody', 0, -14, 588, 96, 18, '#334155', Label.HorizontalAlign.LEFT, false, true);
  bodyLbl.string = tr(step.bodyKey, { count: HEROIC_SPIRITS.length }, lang);

  // Progress Dots (bottom-left)
  for (let i = 0; i < steps.length; i++) {
    const active = i === stepIndex;
    const done = i < stepIndex;
    makePanel(
      card,
      `Dot_${i}`,
      -268 + i * 28,
      -104,
      active ? 22 : 12,
      12,
      active ? '#D97706' : done ? '#22C55E' : '#CBD5E1',
      6
    );
  }

  // Skip & Next / Claim +2 Packs buttons
  makeBtn(card, 'TutSkip', 52, -104, 114, 48, tr('tut.skip', undefined, lang), '#E2E8F0', '#475569', onSkip, undefined, 17, 12);
  const nextLabel = step.ctaKey
    ? tr(step.ctaKey, undefined, lang)
    : isLast
    ? tr('tut.finish', undefined, lang)
    : tr('tut.next', undefined, lang);
  makeBtn(
    card,
    'TutNext',
    206,
    -104,
    182,
    52,
    nextLabel,
    '#D97706',
    '#FFFFFF',
    onNext,
    '#FDE68A',
    17,
    12
  );
}

/**
 * First-Pull Hero Dossier Spotlight right over the 3+2 Pack Opening Grid!
 */
export function renderFirstPullDossierSpotlight(
  host: Node,
  stageH: number,
  targetCard: PersonCard,
  rect: SpotlightRect,
  lang: Lang,
  onOpenDossier: () => void,
  onSkip: () => void
): void {
  host.removeAllChildren();
  renderSpotlightCutout(host, stageH, rect);

  // Direct tap-through zone on the highlighted card
  const hit = makeNode(host, 'TutCardHit', rect.w, rect.h, rect.cx, rect.cy);
  listenTap(hit, onOpenDossier);

  const cardW = 640;
  const cardH = 290;
  const halfH = stageH / 2;
  const isLower = rect.cy < 0;
  const rawY = isLower ? rect.cy + rect.h / 2 + cardH / 2 + 24 : rect.cy - rect.h / 2 - cardH / 2 - 24;
  const cardY = Math.max(-halfH + cardH / 2 + 28, Math.min(halfH - cardH / 2 - 108, rawY));

  const card = makePanel(host, 'DosTutCard', 0, cardY, cardW, cardH, '#FFFBF0FA', 22, '#F59E0B', 3);
  card.on(Node.EventType.TOUCH_START, (e: EventTouch) => {
    e.propagationStopped = true;
  });

  const avWrap = makePanel(card, 'GuideFrame', -246, 72, 92, 92, '#FEF3C7', 16, '#D97706', 2.5);
  const avMask = makeNode(avWrap, 'AvMask', 84, 84, 0, 0);
  avMask.addComponent(Mask).type = Mask.Type.GRAPHICS_RECT;
  attachSpriteFrame(avMask, 'GuideImg', getHeadshotSpriteFrame(getGuideCard()), 0, 0, 84, 84);

  const badge = makePanel(card, 'DosBadge', 14, 102, 400, 30, '#FEF3C7', 15, '#F59E0B99', 1.5);
  makeLabel(badge, 'DBT', 0, 0, 384, 26, 15, '#B45309', Label.HorizontalAlign.CENTER, true).string = tr(
    'tut.dossier_badge',
    undefined,
    lang
  );

  makeLabel(card, 'DosTitle', 54, 58, 472, 42, 22, '#0F172A', Label.HorizontalAlign.LEFT, true).string = tr(
    'tut.dossier_title',
    { name: t(targetCard.name, lang) },
    lang
  );

  const bodyLbl = makeLabel(card, 'DosBody', 0, -14, 588, 92, 18, '#334155', Label.HorizontalAlign.LEFT, false, true);
  bodyLbl.string = tr('tut.dossier_body', undefined, lang);

  makeBtn(card, 'DosSkip', 16, -100, 146, 48, tr('tut.dossier_skip', undefined, lang), '#E2E8F0', '#475569', onSkip, undefined, 17, 12);
  makeBtn(card, 'DosOpen', 196, -100, 198, 52, tr('tut.dossier_open', undefined, lang), '#D97706', '#FFFFFF', onOpenDossier, '#FDE68A', 17, 12);
}
