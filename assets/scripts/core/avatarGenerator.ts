import { hexToRgba, PixelBuffer, RGBA } from './pixelBuffer';
import { PersonCard, RegionKey } from './types';

interface SkinPalette {
  base: RGBA;
  shade: RGBA;
  light: RGBA;
  hairOptions: RGBA[];
}

const SKIN_PALETTES: Record<RegionKey, SkinPalette> = {
  mediterranean: {
    base: hexToRgba('#e8b892'),
    shade: hexToRgba('#c58d68'),
    light: hexToRgba('#f6d3b4'),
    hairOptions: [hexToRgba('#2b1e17'), hexToRgba('#543622'), hexToRgba('#7a4f2c'), hexToRgba('#9a6d38')],
  },
  near_east: {
    base: hexToRgba('#d8a074'),
    shade: hexToRgba('#b0784f'),
    light: hexToRgba('#eab990'),
    hairOptions: [hexToRgba('#1d1715'), hexToRgba('#38261d'), hexToRgba('#4e3426')],
  },
  east_asia: {
    base: hexToRgba('#ecc39c'),
    shade: hexToRgba('#c99a71'),
    light: hexToRgba('#f8d8b8'),
    hairOptions: [hexToRgba('#191a22'), hexToRgba('#2b2628'), hexToRgba('#3a2e2a')],
  },
  indus: {
    base: hexToRgba('#bd8258'),
    shade: hexToRgba('#935e3a'),
    light: hexToRgba('#d59a6f'),
    hairOptions: [hexToRgba('#181414'), hexToRgba('#2a201d')],
  },
  mesoamerica: {
    base: hexToRgba('#c98e62'),
    shade: hexToRgba('#9f6741'),
    light: hexToRgba('#dfa77c'),
    hairOptions: [hexToRgba('#17161a'), hexToRgba('#2c221e')],
  },
  sub_saharan: {
    base: hexToRgba('#7d4f34'),
    shade: hexToRgba('#5a3621'),
    light: hexToRgba('#9a6749'),
    hairOptions: [hexToRgba('#141213'), hexToRgba('#241d1c')],
  },
};

const BG_THEMES: Record<string, { top: RGBA; bottom: RGBA; border: RGBA; inner: RGBA }> = {
  C: { top: hexToRgba('#424d61'), bottom: hexToRgba('#293140'), border: hexToRgba('#8c99b0'), inner: hexToRgba('#54627a') },
  B: { top: hexToRgba('#1f5446'), bottom: hexToRgba('#13332b'), border: hexToRgba('#34d399'), inner: hexToRgba('#2a725e') },
  A: { top: hexToRgba('#164e63'), bottom: hexToRgba('#172554'), border: hexToRgba('#22d3ee'), inner: hexToRgba('#0ea5e9') },
  S: { top: hexToRgba('#4c2470'), bottom: hexToRgba('#28123d'), border: hexToRgba('#c084fc'), inner: hexToRgba('#7e3af2') },
  SS: { top: hexToRgba('#784511'), bottom: hexToRgba('#3a1e06'), border: hexToRgba('#fbbf24'), inner: hexToRgba('#d97706') },
  prodigy: { top: hexToRgba('#115064'), bottom: hexToRgba('#221a4f'), border: hexToRgba('#22d3ee'), inner: hexToRgba('#fbbf24') },
};

const OUTFIT_COLORS: Record<string, { main: RGBA; trim: RGBA; dark: RGBA }> = {
  farmer: { main: hexToRgba('#6b8e4e'), trim: hexToRgba('#d8c38a'), dark: hexToRgba('#486233') },
  smith: { main: hexToRgba('#6c4b3c'), trim: hexToRgba('#9ea7b8'), dark: hexToRgba('#462f25') },
  sailor: { main: hexToRgba('#2f6496'), trim: hexToRgba('#e2e8f0'), dark: hexToRgba('#1d4166') },
  scholar: { main: hexToRgba('#d7dde8'), trim: hexToRgba('#3b82f6'), dark: hexToRgba('#9ba6ba') },
  hoplite: { main: hexToRgba('#b45309'), trim: hexToRgba('#dc2626'), dark: hexToRgba('#78350f') },
  healer: { main: hexToRgba('#2d8a68'), trim: hexToRgba('#fef3c7'), dark: hexToRgba('#1b5b44') },
  merchant: { main: hexToRgba('#8b3a62'), trim: hexToRgba('#f59e0b'), dark: hexToRgba('#5e2340') },
  architect: { main: hexToRgba('#475569'), trim: hexToRgba('#fbbf24'), dark: hexToRgba('#283344') },
  monarch: { main: hexToRgba('#991b1b'), trim: hexToRgba('#fbbf24'), dark: hexToRgba('#631010') },
};

const OUTLINE = hexToRgba('#141118');
const EYE_WHITE = hexToRgba('#f8fafc');
const EYE_PUPIL = hexToRgba('#16141c');
const GOLD = hexToRgba('#fbbf24');
const GOLD_HI = hexToRgba('#fef08a');
const SILVER = hexToRgba('#cbd5e1');
const CRIMSON = hexToRgba('#dc2626');
const CYAN_GLOW = hexToRgba('#38f2ff');

export function renderPixelAvatar(card: PersonCard): PixelBuffer {
  const buf = new PixelBuffer(32, 32);
  const spec = card.avatar;
  const themeKey = card.kind === 'prodigy' ? 'prodigy' : card.rarity;
  const theme = BG_THEMES[themeKey] ?? BG_THEMES.C;

  // 1. Background vertical gradient + subtle diagonal dither
  for (let y = 0; y < 32; y++) {
    const t = y / 31;
    const r = Math.round(theme.top[0] * (1 - t) + theme.bottom[0] * t);
    const g = Math.round(theme.top[1] * (1 - t) + theme.bottom[1] * t);
    const b = Math.round(theme.top[2] * (1 - t) + theme.bottom[2] * t);
    for (let x = 0; x < 32; x++) {
      const boost = (x + y) % 4 === 0 && (card.rarity === 'SS' || card.rarity === 'S' || card.kind === 'prodigy') ? 14 : 0;
      buf.setPixel(x, y, [Math.min(255, r + boost), Math.min(255, g + boost), Math.min(255, b + boost), 255]);
    }
  }

  // Heroic Spirit or Prodigy background aura rays
  if (card.isAscendedSpirit) {
    const aura = hexToRgba('#fde047', 125);
    buf.fillCircle(16, 15, 12, aura);
    buf.fillCircle(16, 15, 8, hexToRgba('#ffffff', 80));
  } else if (card.kind === 'hero') {
    const aura = card.rarity === 'SS' ? hexToRgba('#f59e0b', 95) : hexToRgba('#a855f7', 95);
    buf.fillCircle(16, 15, 11, aura);
    buf.fillCircle(16, 15, 8, hexToRgba('#fef08a', 55));
  } else if (card.kind === 'prodigy') {
    buf.fillCircle(16, 15, 11, hexToRgba('#22d3ee', 85));
    buf.setPixel(5, 6, GOLD_HI);
    buf.setPixel(26, 7, CYAN_GLOW);
    buf.setPixel(6, 22, CYAN_GLOW);
    buf.setPixel(25, 21, GOLD_HI);
  }

  const pal = SKIN_PALETTES[spec.region];
  let hairColor = pal.hairOptions[spec.seed % pal.hairOptions.length];
  if (spec.ageBracket === 'elder') {
    hairColor = hexToRgba('#9ca3af');
  } else if (spec.ageBracket === 'venerable') {
    hairColor = hexToRgba('#e2e8f0');
  }
  if (spec.heroIconId === 'newton' || spec.heroIconId === 'davinci' || spec.heroIconId === 'archimedes' || spec.heroIconId === 'hippocrates') {
    hairColor = hexToRgba('#e2e8f0');
  }
  const hairShade: RGBA = [
    Math.max(0, hairColor[0] - 32),
    Math.max(0, hairColor[1] - 32),
    Math.max(0, hairColor[2] - 32),
    255,
  ];

  // 2. Shoulders & Torso (y = 21..30)
  const outfit = OUTFIT_COLORS[spec.occupation] ?? OUTFIT_COLORS.farmer;
  const shoulderW = spec.ageBracket === 'youth' ? 14 : 18;
  const sx = Math.floor(16 - shoulderW / 2);
  buf.fillRect(sx - 1, 22, shoulderW + 2, 9, OUTLINE);
  buf.fillRect(sx, 23, shoulderW, 8, outfit.main);
  buf.fillRect(sx, 23, 3, 8, outfit.dark);
  buf.fillRect(sx + shoulderW - 3, 23, 3, 8, outfit.dark);
  // Collar / scarf / sash trim
  buf.fillRect(13, 23, 6, 3, outfit.trim);
  buf.fillRect(14, 26, 4, 4, outfit.trim);

  // Neck
  buf.fillRect(13, 19, 6, 4, OUTLINE);
  buf.fillRect(14, 20, 4, 3, pal.shade);

  // Back hair side-locks for female or long styles (avoids chin-strap artifact!)
  if (spec.gender === 'f' || spec.hairStyle === 2 || spec.heroIconId === 'newton') {
    buf.fillRect(8, 10, 3, 13, OUTLINE);
    buf.fillRect(21, 10, 3, 13, OUTLINE);
    buf.fillRect(9, 11, 2, 11, hairShade);
    buf.fillRect(21, 11, 2, 11, hairShade);
  }

  // 3. Head shape (smaller/rounder for youth)
  const headY = spec.ageBracket === 'youth' ? 9 : 8;
  const headH = spec.ageBracket === 'youth' ? 11 : 12;
  buf.fillRect(10, headY, 12, headH, OUTLINE);
  buf.fillRect(11, headY + 1, 10, headH - 2, pal.base);
  // Forehead highlight + cheek shadow
  buf.fillRect(12, headY + 1, 6, 2, pal.light);
  buf.fillRect(11, headY + headH - 3, 10, 2, pal.shade);
  // Ears
  buf.fillRect(9, headY + 4, 2, 3, pal.shade);
  buf.fillRect(21, headY + 4, 2, 3, pal.shade);

  // 4. Eyes & Expression
  const eyeY = headY + 5;
  buf.setPixel(13, eyeY, EYE_WHITE);
  buf.setPixel(14, eyeY, EYE_PUPIL);
  buf.setPixel(18, eyeY, EYE_WHITE);
  buf.setPixel(17, eyeY, EYE_PUPIL);
  // Eyebrows
  buf.fillRect(12, eyeY - 2, 3, 1, hairShade);
  buf.fillRect(17, eyeY - 2, 3, 1, hairShade);
  if (spec.expression === 'sharp') {
    buf.setPixel(14, eyeY - 1, hairShade);
    buf.setPixel(17, eyeY - 1, hairShade);
  }
  // Mouth / wrinkles
  const mouthY = headY + 8;
  if (spec.expression === 'joy') {
    buf.fillRect(14, mouthY, 4, 1, hexToRgba('#8c4338'));
    buf.setPixel(13, mouthY - 1, hexToRgba('#8c4338'));
    buf.setPixel(18, mouthY - 1, hexToRgba('#8c4338'));
  } else if (spec.expression === 'fragile') {
    buf.fillRect(14, mouthY, 3, 1, pal.shade);
    buf.setPixel(12, eyeY + 1, hexToRgba('#7c6a99', 140));
    buf.setPixel(19, eyeY + 1, hexToRgba('#7c6a99', 140));
  } else {
    buf.fillRect(14, mouthY, 4, 1, pal.shade);
  }
  if (spec.ageBracket === 'elder' || spec.ageBracket === 'venerable') {
    buf.setPixel(12, eyeY + 2, pal.shade);
    buf.setPixel(19, eyeY + 2, pal.shade);
  }

  // 5. Hair top styles
  const style = spec.hairStyle % 5;
  if (style !== 4 || spec.gender === 'f') {
    buf.fillRect(10, headY - 1, 12, 3, OUTLINE);
    buf.fillRect(11, headY, 10, 2, hairColor);
    if (style === 1) {
      // Curly / fuller top
      buf.fillRect(11, headY - 2, 10, 2, hairColor);
      buf.setPixel(10, headY + 2, hairColor);
      buf.setPixel(21, headY + 2, hairColor);
    } else if (style === 2) {
      // Topknot / bun
      buf.fillRect(14, headY - 4, 4, 3, OUTLINE);
      buf.fillRect(15, headY - 3, 2, 2, hairColor);
    } else if (style === 3) {
      // Swept bangs
      buf.fillRect(11, headY + 1, 4, 2, hairColor);
      buf.fillRect(19, headY + 1, 2, 3, hairColor);
    }
  }

  // 6. Beards for adult/elder males
  if (spec.gender === 'm' && spec.ageBracket !== 'youth') {
    const bStyle = spec.beardStyle % 4;
    if (bStyle === 1) {
      buf.fillRect(13, mouthY - 1, 6, 1, hairShade);
    } else if (bStyle === 2) {
      buf.fillRect(11, mouthY - 1, 10, 4, hairColor);
      buf.fillRect(14, mouthY, 4, 1, pal.base);
      buf.fillRect(13, mouthY + 2, 6, 2, hairShade);
    } else if (bStyle === 3) {
      buf.fillRect(12, mouthY, 8, 5, hairColor);
      buf.fillRect(14, mouthY + 4, 4, 2, hairShade);
    }
  }

  // 7. Occupation headgear OR Signature Heroic Spirit Props!
  if (spec.heroIconId) {
    drawHeroProps(buf, spec.heroIconId, headY);
  } else {
    drawOccupationProp(buf, spec.occupation, headY);
  }

  // 8. Ornate Frame Border
  buf.strokeRect(0, 0, 32, 32, OUTLINE);
  buf.strokeRect(1, 1, 30, 30, theme.border);
  buf.setPixel(2, 2, GOLD_HI);
  buf.setPixel(29, 2, GOLD_HI);
  buf.setPixel(2, 29, GOLD_HI);
  buf.setPixel(29, 29, GOLD_HI);

  return buf;
}

function drawOccupationProp(buf: PixelBuffer, occ: string, headY: number): void {
  if (occ === 'hoplite') {
    // Bronze helmet
    buf.fillRect(10, headY - 2, 12, 4, hexToRgba('#b45309'));
    buf.fillRect(12, headY - 4, 8, 2, CRIMSON);
    buf.fillRect(15, headY + 1, 2, 4, hexToRgba('#b45309'));
  } else if (occ === 'farmer') {
    // Straw brim
    buf.fillRect(8, headY - 1, 16, 2, hexToRgba('#eab308'));
    buf.fillRect(11, headY - 3, 10, 2, hexToRgba('#ca8a04'));
  } else if (occ === 'sailor') {
    // Headband
    buf.fillRect(10, headY, 12, 2, CRIMSON);
    buf.fillRect(22, headY + 1, 2, 3, CRIMSON);
  } else if (occ === 'healer') {
    // Leaf emblem at corner
    buf.fillRect(24, 23, 4, 4, hexToRgba('#22c55e'));
    buf.setPixel(25, 24, hexToRgba('#bbf7d0'));
  } else if (occ === 'architect') {
    // Square drafting tool
    buf.fillRect(4, 22, 2, 6, GOLD);
    buf.fillRect(4, 26, 5, 2, GOLD);
  }
}

function drawHeroProps(buf: PixelBuffer, id: string, headY: number): void {
  switch (id) {
    case 'caesar':
      // Golden laurel wreath + crimson shoulder clasp
      buf.fillRect(10, headY, 12, 2, GOLD);
      buf.setPixel(11, headY - 1, GOLD_HI);
      buf.setPixel(20, headY - 1, GOLD_HI);
      buf.fillRect(20, 23, 3, 3, GOLD);
      break;
    case 'leonidas':
      // Spartan crimson plumed bronze helm
      buf.fillRect(11, headY - 5, 10, 3, CRIMSON);
      buf.fillRect(10, headY - 2, 12, 4, hexToRgba('#d97706'));
      buf.fillRect(15, headY + 1, 2, 5, hexToRgba('#d97706'));
      buf.fillRect(10, headY + 3, 2, 4, hexToRgba('#b45309'));
      buf.fillRect(20, headY + 3, 2, 4, hexToRgba('#b45309'));
      break;
    case 'cleopatra':
      // Golden cobra diadem + turquoise royal collar
      buf.fillRect(10, headY - 1, 12, 2, GOLD);
      buf.fillRect(15, headY - 3, 2, 3, GOLD_HI);
      buf.fillRect(11, 23, 10, 3, hexToRgba('#06b6d4'));
      buf.fillRect(13, 24, 6, 1, GOLD);
      break;
    case 'qinshihuang':
      // Imperial flat mortarboard crown with hanging pearl beads
      buf.fillRect(7, headY - 3, 18, 2, OUTLINE);
      buf.fillRect(8, headY - 2, 16, 1, GOLD);
      buf.setPixel(10, headY, GOLD_HI);
      buf.setPixel(13, headY, GOLD_HI);
      buf.setPixel(18, headY, GOLD_HI);
      buf.setPixel(21, headY, GOLD_HI);
      break;
    case 'curie':
      // Glowing cyan radium flask
      buf.fillRect(23, 21, 5, 7, OUTLINE);
      buf.fillRect(24, 22, 3, 5, CYAN_GLOW);
      buf.setPixel(25, 20, SILVER);
      buf.setPixel(25, 23, hexToRgba('#ffffff'));
      break;
    case 'newton':
      // Iconic red apple in hand
      buf.fillCircle(25, 25, 2.5, CRIMSON);
      buf.setPixel(25, 22, hexToRgba('#22c55e'));
      buf.setPixel(24, 24, hexToRgba('#fca5a5'));
      break;
    case 'davinci':
      // Renaissance beret + blueprint scroll
      buf.fillRect(9, headY - 3, 14, 3, hexToRgba('#7c2d12'));
      buf.fillRect(4, 22, 4, 7, hexToRgba('#fef3c7'));
      buf.fillRect(5, 24, 2, 3, hexToRgba('#3b82f6'));
      break;
    case 'aristotle':
    case 'suntzu':
      // Ancient scroll / bamboo slips
      buf.fillRect(23, 21, 5, 7, hexToRgba('#fde68a'));
      buf.fillRect(24, 23, 3, 1, hexToRgba('#92400e'));
      buf.fillRect(24, 25, 3, 1, hexToRgba('#92400e'));
      break;
    case 'tesla':
      // Electric blue spark arcs
      buf.drawLine(4, 10, 7, 13, CYAN_GLOW);
      buf.drawLine(7, 13, 5, 16, CYAN_GLOW);
      buf.drawLine(27, 9, 24, 13, CYAN_GLOW);
      buf.drawLine(24, 13, 27, 16, CYAN_GLOW);
      break;
    case 'joan':
      // Silver plate armor + golden banner lance
      buf.fillRect(9, 22, 14, 8, SILVER);
      buf.drawLine(26, 5, 26, 29, GOLD);
      buf.fillRect(21, 6, 5, 4, hexToRgba('#2563eb'));
      buf.setPixel(23, 8, GOLD_HI);
      break;
    case 'archimedes':
      // Golden geometric compass
      buf.drawLine(5, 20, 3, 28, GOLD);
      buf.drawLine(5, 20, 8, 28, GOLD);
      buf.setPixel(5, 19, GOLD_HI);
      break;
    case 'hannibal':
      // Carthaginian plumed helm
      buf.fillRect(10, headY - 2, 12, 3, SILVER);
      buf.fillRect(13, headY - 5, 6, 3, hexToRgba('#7e22ce'));
      break;
    case 'hippocrates':
      // Golden medical staff
      buf.drawLine(25, 16, 25, 29, GOLD);
      buf.setPixel(24, 18, hexToRgba('#22c55e'));
      buf.setPixel(26, 20, hexToRgba('#22c55e'));
      buf.setPixel(24, 22, hexToRgba('#22c55e'));
      break;
    case 'zhenghe':
      // Admiral winged hat
      buf.fillRect(9, headY - 3, 14, 3, hexToRgba('#1e3a8a'));
      buf.fillRect(6, headY - 1, 20, 1, GOLD);
      break;
    case 'lovelace':
      // Mechanical brass gear halo
      buf.fillCircle(25, 24, 3, GOLD);
      buf.fillCircle(25, 24, 1, hexToRgba('#492567'));
      break;
  }
}
