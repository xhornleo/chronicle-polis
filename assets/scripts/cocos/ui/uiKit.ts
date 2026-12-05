import {
  Color,
  EventTouch,
  Graphics,
  Label,
  Layers,
  Mask,
  Node,
  Sprite,
  SpriteFrame,
  tween,
  UIOpacity,
  UITransform,
  Vec3,
} from 'cc';
import { formatNum } from '../../core/gameData';
import { FormationId, PersonCard, Rarity } from '../../core/types';

export const STAGE_W = 720;

export const RARITY_COLOR: Record<Rarity, string> = {
  SS: '#D97706',
  S: '#7C3AED',
  A: '#0891B2',
  B: '#2563EB',
  C: '#64748B',
};

export const RARITY_BORDER: Record<Rarity, string> = {
  SS: '#FBBF24',
  S: '#C084FC',
  A: '#22D3EE',
  B: '#38BDF8',
  C: '#D7CEBC',
};

export const RARITY_CARD_BG: Record<Rarity, string> = {
  SS: '#2E1B08',
  S: '#25133D',
  A: '#0E2B3A',
  B: '#EBF6FF',
  C: '#FAF6EE',
};

export const RARITY_IS_DARK: Record<Rarity, boolean> = {
  SS: true,
  S: true,
  A: true,
  B: false,
  C: false,
};

export const RARITY_ORDER: Record<Rarity, number> = {
  SS: 5,
  S: 4,
  A: 3,
  B: 2,
  C: 1,
};

export function hex(code: string): Color {
  return Color.fromHEX(new Color(), code);
}

export function fmtCompact(n: number): string {
  return formatNum(n);
}

export function sortRosterByRarity(cards: PersonCard[]): PersonCard[] {
  return [...cards].sort((a, b) => {
    const rDiff = RARITY_ORDER[b.rarity] - RARITY_ORDER[a.rarity];
    if (rDiff !== 0) return rDiff;
    if (b.level !== a.level) return b.level - a.level;
    const sumA = Object.values(a.peakStats).reduce((s, v) => s + v, 0);
    const sumB = Object.values(b.peakStats).reduce((s, v) => s + v, 0);
    return sumB - sumA;
  });
}

export function formationAdvantage(mine: FormationId, foe: FormationId): 'win' | 'lose' | 'even' {
  if (mine === foe) return 'even';
  if (
    (mine === 'phalanx' && foe === 'cavalry') ||
    (mine === 'cavalry' && foe === 'volley') ||
    (mine === 'volley' && foe === 'phalanx')
  ) {
    return 'win';
  }
  return 'lose';
}

export function makeNode(parent: Node | null, name: string, w: number, h: number, x = 0, y = 0): Node {
  const n = new Node(name);
  n.layer = Layers.Enum.UI_2D;
  n.addComponent(UITransform).setContentSize(w, h);
  n.setPosition(x, y, 0);
  if (parent) parent.addChild(n);
  return n;
}

export function makePanel(
  parent: Node,
  name: string,
  x: number,
  y: number,
  w: number,
  h: number,
  fillHex: string,
  radius = 14,
  strokeHex?: string,
  lineWidth = 2
): Node {
  const n = makeNode(parent, name, w, h, x, y);
  const g = n.addComponent(Graphics);
  g.fillColor = hex(fillHex);
  const r = Math.min(radius, w / 2, h / 2);
  if (r > 0) g.roundRect(-w / 2, -h / 2, w, h, r);
  else g.rect(-w / 2, -h / 2, w, h);
  g.fill();
  if (strokeHex) {
    g.strokeColor = hex(strokeHex);
    g.lineWidth = lineWidth;
    const inset = lineWidth / 2;
    if (r > 0) g.roundRect(-w / 2 + inset, -h / 2 + inset, w - lineWidth, h - lineWidth, Math.max(0, r - inset));
    else g.rect(-w / 2 + inset, -h / 2 + inset, w - lineWidth, h - lineWidth);
    g.stroke();
  }
  return n;
}

export function makeLabel(
  parent: Node,
  name: string,
  x: number,
  y: number,
  w: number,
  h: number,
  fontSize: number,
  colorHex: string,
  align: number,
  bold = false,
  wrap = false
): Label {
  const n = makeNode(parent, name, w, h, x, y);
  const lbl = n.addComponent(Label);
  lbl.useSystemFont = true;
  lbl.fontFamily = 'sans-serif';
  lbl.fontSize = fontSize;
  lbl.lineHeight = Math.round(fontSize * 1.32);
  lbl.color = hex(colorHex);
  lbl.isBold = bold;
  lbl.horizontalAlign = align;
  lbl.verticalAlign = Label.VerticalAlign.CENTER;
  if (wrap) {
    lbl.enableWrapText = true;
    lbl.overflow = Label.Overflow.CLAMP;
  } else {
    lbl.overflow = Label.Overflow.SHRINK;
  }
  return lbl;
}

export function listenTap(node: Node, action: (e: EventTouch) => void, maxDragDist = 18): void {
  node.on(Node.EventType.TOUCH_END, (e: EventTouch) => {
    const p = e.getUILocation();
    const st = e.getUIStartLocation();
    if (Math.hypot(p.x - st.x, p.y - st.y) < maxDragDist) {
      e.propagationStopped = true;
      action(e);
    }
  });
}

export function makeBtn(
  parent: Node,
  name: string,
  x: number,
  y: number,
  w: number,
  h: number,
  text: string,
  fillHex: string,
  inkHex: string,
  onClick: () => void,
  strokeHex?: string,
  fontSize = 20,
  radius = 14
): { node: Node; label: Label } {
  const n = makePanel(parent, name, x, y, w, h, fillHex, radius, strokeHex);
  const label = makeLabel(n, 'Lbl', 0, 0, w - 16, h - 8, fontSize, inkHex, Label.HorizontalAlign.CENTER, true);
  label.string = text;
  n.on(Node.EventType.TOUCH_START, () => {
    tween(n).stop();
    tween(n).to(0.06, { scale: new Vec3(0.96, 0.96, 1) }).start();
  });
  const release = () => {
    if (!n.isValid) return;
    tween(n).stop();
    tween(n).to(0.08, { scale: new Vec3(1, 1, 1) }).start();
  };
  n.on(Node.EventType.TOUCH_CANCEL, release);
  n.on(Node.EventType.TOUCH_END, (e: EventTouch) => {
    release();
    const p = e.getUILocation();
    const st = e.getUIStartLocation();
    if (Math.hypot(p.x - st.x, p.y - st.y) < 18) {
      e.propagationStopped = true;
      onClick();
    }
  });
  return { node: n, label };
}

export function makeProgressBar(
  parent: Node,
  name: string,
  x: number,
  y: number,
  w: number,
  h: number,
  pct: number,
  trackHex = '#FFFFFF26',
  fillHex = '#F59E0B'
): { root: Node; setPct: (nextPct: number, nextFillHex?: string) => void } {
  const root = makeNode(parent, name, w, h, x, y);
  const g = root.addComponent(Graphics);
  const r = h / 2;
  const draw = (val: number, fHex: string) => {
    g.clear();
    g.fillColor = hex(trackHex);
    g.roundRect(-w / 2, -h / 2, w, h, r);
    g.fill();
    const clamped = Math.max(0, Math.min(100, val));
    const fw = Math.round((w * clamped) / 100);
    if (fw > 2) {
      g.fillColor = hex(fHex);
      g.roundRect(-w / 2, -h / 2, Math.max(h, fw), h, r);
      g.fill();
    }
  };
  draw(pct, fillHex);
  return {
    root,
    setPct: (nextPct: number, nextFillHex?: string) => draw(nextPct, nextFillHex ?? fillHex),
  };
}

export function attachSpriteFrame(
  parent: Node,
  name: string,
  sf: SpriteFrame | null,
  x: number,
  y: number,
  w: number,
  h: number
): Sprite {
  const n = makeNode(parent, name, w, h, x, y);
  const sp = n.addComponent(Sprite);
  sp.sizeMode = Sprite.SizeMode.CUSTOM;
  if (sf) sp.spriteFrame = sf;
  return sp;
}

/**
 * Lightweight, 100% reliable vertical touch-scrollable container with Mask clipping & scroll offset persistence.
 * Avoids Cocos ScrollView touch-capture quirks with nested buttons on TikTok Minis native.
 */
export function makeScrollContainer(
  parent: Node,
  name: string,
  x: number,
  y: number,
  viewW: number,
  viewH: number,
  contentH: number,
  initialOffset = 0,
  onScrollChange?: (offset: number) => void
): { viewport: Node; content: Node } {
  const viewport = makeNode(parent, name, viewW, viewH, x, y);
  viewport.addComponent(Mask).type = Mask.Type.GRAPHICS_RECT;
  // Draw explicit mask rect so GRAPHICS_RECT clips cleanly
  const mg = viewport.getComponent(Graphics);
  if (mg) {
    mg.fillColor = hex('#FFFFFF');
    mg.rect(-viewW / 2, -viewH / 2, viewW, viewH);
    mg.fill();
  }

  const maxScroll = Math.max(0, contentH - viewH);
  let scrollY = Math.max(0, Math.min(maxScroll, initialOffset));

  // Content origin is at the TOP of the viewport so children can be placed at negative y (0 .. -contentH)
  const content = makeNode(viewport, 'ScrollContent', viewW, Math.max(viewH, contentH), 0, viewH / 2 + scrollY);

  let lastTouchY = 0;
  let active = false;

  viewport.on(
    Node.EventType.TOUCH_START,
    (e: EventTouch) => {
      active = true;
      lastTouchY = e.getUILocation().y;
    },
    undefined,
    true
  );

  viewport.on(
    Node.EventType.TOUCH_MOVE,
    (e: EventTouch) => {
      if (!active || maxScroll <= 0) return;
      const curY = e.getUILocation().y;
      const dy = curY - lastTouchY;
      lastTouchY = curY;
      scrollY = Math.max(0, Math.min(maxScroll, scrollY + dy));
      content.setPosition(0, viewH / 2 + scrollY, 0);
      onScrollChange?.(scrollY);
    },
    undefined,
    true
  );

  const endDrag = () => {
    active = false;
  };
  viewport.on(Node.EventType.TOUCH_END, endDrag, undefined, true);
  viewport.on(Node.EventType.TOUCH_CANCEL, endDrag, undefined, true);

  return { viewport, content };
}

/**
 * Bursts animated glowing particles outward from (x, y) on `vfxLayer` + optional floating text pop!
 */
export function spawnBurstParticles(
  vfxLayer: Node,
  x: number,
  y: number,
  colorHex: string,
  floatText?: string,
  count = 14
): void {
  if (!vfxLayer?.isValid) return;

  for (let i = 0; i < count; i++) {
    const size = 8 + (i % 3) * 4;
    const p = makeNode(vfxLayer, 'VfxP', size, size, x, y);
    const g = p.addComponent(Graphics);
    g.fillColor = hex(i % 2 === 0 ? colorHex : '#FEF08A');
    if (i % 3 === 0) g.circle(0, 0, size * 0.5);
    else g.rect(-size / 2, -size / 2, size, size);
    g.fill();
    const op = p.addComponent(UIOpacity);
    op.opacity = 255;

    const ang = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.4;
    const dist = 46 + Math.random() * 78;
    const tx = x + Math.cos(ang) * dist;
    const ty = y + Math.sin(ang) * dist + 18;
    const dur = 0.52 + Math.random() * 0.24;

    tween(p)
      .to(dur, { position: new Vec3(tx, ty, 0), scale: new Vec3(0.2, 0.2, 1), angle: (i % 2 === 0 ? 1 : -1) * 140 }, { easing: 'quadOut' })
      .call(() => {
        if (p.isValid) p.destroy();
      })
      .start();

    tween(op).to(dur, { opacity: 0 }, { easing: 'quadIn' }).start();
  }

  if (floatText) {
    const f = makeNode(vfxLayer, 'FloatPop', 320, 48, x, y + 14);
    const bg = f.addComponent(Graphics);
    bg.fillColor = hex('#0F172AD8');
    bg.roundRect(-124, -20, 248, 40, 20);
    bg.fill();
    bg.strokeColor = hex(colorHex);
    bg.lineWidth = 2;
    bg.roundRect(-124, -20, 248, 40, 20);
    bg.stroke();

    makeLabel(f, 'PopTxt', 0, 0, 236, 36, 22, '#FEF9C3', Label.HorizontalAlign.CENTER, true).string = floatText;
    const op = f.addComponent(UIOpacity);
    op.opacity = 255;
    f.setScale(0.75, 0.75, 1);

    tween(f)
      .to(0.14, { scale: new Vec3(1.08, 1.08, 1), position: new Vec3(x, y + 40, 0) }, { easing: 'backOut' })
      .to(0.72, { scale: new Vec3(0.98, 0.98, 1), position: new Vec3(x, y + 116, 0) }, { easing: 'quadOut' })
      .call(() => {
        if (f.isValid) f.destroy();
      })
      .start();

    tween(op).delay(0.45).to(0.42, { opacity: 0 }).start();
  }
}

/**
 * Full-screen radiant `✦ NEW SS · [Name] ✦` banner flash + spark explosion!
 */
export function showNewPullFlash(
  vfxLayer: Node,
  stageH: number,
  rarity: 'S' | 'SS',
  cardName: string,
  originX = 0,
  originY = 40
): void {
  if (!vfxLayer?.isValid) return;

  const root = makeNode(vfxLayer, 'NewPullFlash', STAGE_W, stageH, 0, 0);
  const g = root.addComponent(Graphics);
  g.fillColor = hex(rarity === 'SS' ? '#F59E0B55' : '#9333EA55');
  g.rect(-STAGE_W / 2, -stageH / 2, STAGE_W, stageH);
  g.fill();
  g.fillColor = hex(rarity === 'SS' ? '#FEF08A66' : '#E9D5FF55');
  g.circle(0, 40, 280);
  g.fill();

  const bannerFill = rarity === 'SS' ? '#F59E0B' : '#7C3AED';
  const bannerStroke = rarity === 'SS' ? '#FFFFFF' : '#E9D5FF';
  const textCol = rarity === 'SS' ? '#1C1306' : '#FFFFFF';
  const banner = makePanel(root, 'FlashBanner', 0, 40, 580, 74, bannerFill, 37, bannerStroke, 3);
  makeLabel(banner, 'BannerTxt', 0, 0, 540, 60, 28, textCol, Label.HorizontalAlign.CENTER, true).string =
    `✦ NEW ${rarity} · ${cardName} ✦`;

  const op = root.addComponent(UIOpacity);
  op.opacity = 0;
  banner.setScale(0.55, 0.55, 1);

  tween(op)
    .to(0.14, { opacity: 255 })
    .delay(0.68)
    .to(0.28, { opacity: 0 })
    .call(() => {
      if (root.isValid) root.destroy();
    })
    .start();

  tween(banner)
    .to(0.18, { scale: new Vec3(1.08, 1.08, 1) }, { easing: 'backOut' })
    .to(0.6, { scale: new Vec3(1.0, 1.0, 1) })
    .to(0.28, { scale: new Vec3(1.08, 1.08, 1) })
    .start();

  spawnBurstParticles(
    vfxLayer,
    originX,
    originY,
    rarity === 'SS' ? '#FBBF24' : '#C084FC',
    `✦ NEW ${rarity} ✦`,
    rarity === 'SS' ? 30 : 22
  );
}

/**
 * Floating `✦ POWER ▲ +XXX` surge popup centered over the screen!
 */
export function showPowerSurgeBanner(vfxLayer: Node, text: string): void {
  if (!vfxLayer?.isValid) return;
  const pill = makePanel(vfxLayer, 'PowerSurge', 0, 72, 420, 68, '#101826F5', 22, '#FDE047', 3);
  makeLabel(pill, 'SurgeTxt', 0, 0, 396, 56, 26, '#FEF08A', Label.HorizontalAlign.CENTER, true).string = text;
  const op = pill.addComponent(UIOpacity);
  op.opacity = 0;
  pill.setScale(0.7, 0.7, 1);

  tween(op)
    .to(0.16, { opacity: 255 })
    .delay(0.95)
    .to(0.35, { opacity: 0 })
    .call(() => {
      if (pill.isValid) pill.destroy();
    })
    .start();

  tween(pill)
    .to(0.22, { scale: new Vec3(1.06, 1.06, 1), position: new Vec3(0, 118, 0) }, { easing: 'backOut' })
    .to(1.24, { scale: new Vec3(0.98, 0.98, 1), position: new Vec3(0, 178, 0) }, { easing: 'quadOut' })
    .start();
}
