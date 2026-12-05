/**
 * Chronicle Polis — Crisp Canvas2D Monochrome Vector Icon Renderer
 * Matches every SVG icon in `preview/main.ts` + `preview/styles.css` 1:1.
 * ZERO system emojis in UI chrome — every icon is rendered as sharp 2× Retina vector strokes.
 */

export type VectorIconName =
  // Bottom Nav
  | 'map'
  | 'crown'
  | 'pack'
  | 'tech'
  | 'sword'
  // General UI
  | 'gear'
  | 'close'
  | 'lock'
  | 'sparkle'
  | 'play'
  | 'chevron'
  | 'check'
  | 'warning'
  | 'star'
  | 'gift'
  | 'phone'
  | 'sidebar'
  // Tech, Resources & War
  | 'wheat'
  | 'scroll'
  | 'spear'
  | 'irrigation'
  | 'archive'
  | 'palisade'
  | 'aqueduct'
  | 'tower'
  | 'fortress'
  | 'ship'
  | 'dome'
  | 'citadel'
  | 'phalanx'
  | 'cavalry'
  | 'archer'
  | 'compass'
  | 'book'
  | 'coin'
  | 'pop'
  | 'sci'
  | 'army'
  // TechNodeDef['icon'] & FormationId aliases + Season vector badges
  | 'wall'
  | 'cannon'
  | 'lighthouse'
  | 'volley'
  | 'spring'
  | 'summer'
  | 'autumn'
  | 'winter';

export function drawVectorIcon(
  ctx: CanvasRenderingContext2D,
  name: VectorIconName,
  cx: number,
  cy: number,
  size: number,
  color: string,
  lineWidth = 2
): void {
  const s = size / 24;
  ctx.save();
  ctx.translate(cx - size * 0.5, cy - size * 0.5);
  ctx.scale(s, s);
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = lineWidth;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  switch (name) {
    // ── Bottom Nav ──────────────────────────────────────────────────────────
    case 'map': {
      ctx.beginPath();
      ctx.moveTo(3, 7);
      ctx.lineTo(9, 4);
      ctx.lineTo(15, 7);
      ctx.lineTo(21, 4);
      ctx.lineTo(21, 17);
      ctx.lineTo(15, 20);
      ctx.lineTo(9, 17);
      ctx.lineTo(3, 20);
      ctx.closePath();
      ctx.moveTo(9, 4);
      ctx.lineTo(9, 17);
      ctx.moveTo(15, 7);
      ctx.lineTo(15, 20);
      ctx.stroke();
      break;
    }

    case 'crown': {
      ctx.beginPath();
      ctx.moveTo(3, 10);
      ctx.lineTo(7, 13);
      ctx.lineTo(12, 6);
      ctx.lineTo(17, 13);
      ctx.lineTo(21, 10);
      ctx.lineTo(19, 19);
      ctx.lineTo(5, 19);
      ctx.closePath();
      ctx.stroke();
      break;
    }

    case 'pack': {
      ctx.beginPath();
      ctx.roundRect(4, 3, 16, 18, 2);
      ctx.moveTo(8, 8);
      ctx.lineTo(16, 8);
      ctx.moveTo(8, 12);
      ctx.lineTo(16, 12);
      ctx.moveTo(8, 16);
      ctx.lineTo(13, 16);
      ctx.stroke();
      break;
    }

    case 'tech': {
      ctx.beginPath();
      ctx.arc(12, 5, 2.5, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(6, 18, 2.5, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(18, 18, 2.5, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(12, 7.5);
      ctx.lineTo(12, 12);
      ctx.lineTo(7.4, 15.8);
      ctx.moveTo(12, 12);
      ctx.lineTo(16.6, 15.8);
      ctx.stroke();
      break;
    }

    case 'sword': {
      ctx.beginPath();
      ctx.moveTo(14.5, 17.5);
      ctx.lineTo(3, 6);
      ctx.lineTo(3, 3);
      ctx.lineTo(6, 3);
      ctx.lineTo(17.5, 14.5);
      ctx.moveTo(13, 19);
      ctx.lineTo(19, 13);
      ctx.moveTo(16, 16);
      ctx.lineTo(20, 20);
      ctx.moveTo(19, 21);
      ctx.lineTo(21, 19);
      ctx.stroke();
      break;
    }

    // ── General UI ──────────────────────────────────────────────────────────
    case 'gear': {
      ctx.beginPath();
      ctx.arc(12, 12, 3.2, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(12, 12, 6.8, 0, Math.PI * 2);
      ctx.stroke();
      for (let i = 0; i < 8; i++) {
        const a = (i * Math.PI) / 4;
        ctx.beginPath();
        ctx.moveTo(12 + Math.cos(a) * 6.8, 12 + Math.sin(a) * 6.8);
        ctx.lineTo(12 + Math.cos(a) * 9.8, 12 + Math.sin(a) * 9.8);
        ctx.stroke();
      }
      break;
    }

    case 'close': {
      ctx.beginPath();
      ctx.moveTo(6, 6);
      ctx.lineTo(18, 18);
      ctx.moveTo(18, 6);
      ctx.lineTo(6, 18);
      ctx.stroke();
      break;
    }

    case 'lock': {
      ctx.beginPath();
      ctx.roundRect(5, 11, 14, 10, 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(12, 11, 4, Math.PI, 0, false);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(12, 16, 1.3, 0, Math.PI * 2);
      ctx.fill();
      break;
    }

    case 'sparkle': {
      ctx.beginPath();
      ctx.moveTo(12, 2.5);
      ctx.quadraticCurveTo(13.2, 10.8, 21.5, 12);
      ctx.quadraticCurveTo(13.2, 13.2, 12, 21.5);
      ctx.quadraticCurveTo(10.8, 13.2, 2.5, 12);
      ctx.quadraticCurveTo(10.8, 10.8, 12, 2.5);
      ctx.closePath();
      ctx.fill();
      break;
    }

    case 'play': {
      ctx.beginPath();
      ctx.moveTo(7, 5);
      ctx.lineTo(19, 12);
      ctx.lineTo(7, 19);
      ctx.closePath();
      ctx.fill();
      break;
    }

    case 'chevron': {
      ctx.beginPath();
      ctx.moveTo(9, 5);
      ctx.lineTo(16, 12);
      ctx.lineTo(9, 19);
      ctx.stroke();
      break;
    }

    case 'check': {
      ctx.beginPath();
      ctx.moveTo(4.5, 12.5);
      ctx.lineTo(9.5, 17.5);
      ctx.lineTo(19.5, 6.5);
      ctx.stroke();
      break;
    }

    case 'warning': {
      ctx.beginPath();
      ctx.moveTo(12, 3.5);
      ctx.lineTo(21, 19.5);
      ctx.lineTo(3, 19.5);
      ctx.closePath();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(12, 9.5);
      ctx.lineTo(12, 14);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(12, 16.8, 1.1, 0, Math.PI * 2);
      ctx.fill();
      break;
    }

    case 'star': {
      ctx.beginPath();
      for (let i = 0; i < 10; i++) {
        const a = -Math.PI / 2 + (i * Math.PI) / 5;
        const r = i % 2 === 0 ? 9.2 : 4.2;
        const px = 12 + Math.cos(a) * r;
        const py = 12 + Math.sin(a) * r;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
      break;
    }

    case 'gift': {
      ctx.beginPath();
      ctx.roundRect(3.5, 8.5, 17, 4, 1);
      ctx.stroke();
      ctx.beginPath();
      ctx.roundRect(5, 12.5, 14, 8, 1.5);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(12, 8.5);
      ctx.lineTo(12, 20.5);
      ctx.moveTo(12, 8.5);
      ctx.bezierCurveTo(8, 8.5, 6.5, 4, 9.5, 4);
      ctx.bezierCurveTo(11.5, 4, 12, 7, 12, 8.5);
      ctx.bezierCurveTo(12, 7, 12.5, 4, 14.5, 4);
      ctx.bezierCurveTo(17.5, 4, 16, 8.5, 12, 8.5);
      ctx.stroke();
      break;
    }

    case 'phone': {
      ctx.beginPath();
      ctx.roundRect(6.5, 2.5, 11, 19, 2.2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(10, 5.5);
      ctx.lineTo(14, 5.5);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(12, 18.2, 1.1, 0, Math.PI * 2);
      ctx.fill();
      break;
    }

    case 'sidebar': {
      ctx.beginPath();
      ctx.roundRect(3, 4, 18, 16, 2.5);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(9.5, 4);
      ctx.lineTo(9.5, 20);
      ctx.moveTo(5.5, 8.5);
      ctx.lineTo(7.5, 8.5);
      ctx.moveTo(5.5, 12);
      ctx.lineTo(7.5, 12);
      ctx.moveTo(5.5, 15.5);
      ctx.lineTo(7.5, 15.5);
      ctx.stroke();
      break;
    }

    // ── Tech, Resources & War ───────────────────────────────────────────────
    case 'wheat': {
      ctx.beginPath();
      ctx.moveTo(12, 21.5);
      ctx.lineTo(12, 4);
      ctx.moveTo(12, 8);
      ctx.quadraticCurveTo(15.5, 5, 18, 6);
      ctx.quadraticCurveTo(18.5, 9, 15, 11.5);
      ctx.moveTo(12, 13);
      ctx.quadraticCurveTo(8.5, 10, 6, 11);
      ctx.quadraticCurveTo(5.5, 14, 9, 16.5);
      ctx.moveTo(12, 15.5);
      ctx.quadraticCurveTo(15.5, 13, 18, 14);
      ctx.quadraticCurveTo(18, 17, 14.5, 18.5);
      ctx.stroke();
      break;
    }

    case 'scroll': {
      ctx.beginPath();
      ctx.moveTo(7, 4);
      ctx.lineTo(18, 4);
      ctx.arc(18, 6.5, 2.5, -Math.PI / 2, Math.PI / 2);
      ctx.lineTo(17, 9);
      ctx.lineTo(17, 19);
      ctx.lineTo(6, 19);
      ctx.arc(6, 16.5, 2.5, Math.PI / 2, -Math.PI / 2);
      ctx.moveTo(7, 4);
      ctx.lineTo(7, 14);
      ctx.moveTo(10, 9.5);
      ctx.lineTo(14.5, 9.5);
      ctx.moveTo(10, 13.5);
      ctx.lineTo(14.5, 13.5);
      ctx.stroke();
      break;
    }

    case 'spear': {
      ctx.beginPath();
      ctx.moveTo(4, 20);
      ctx.lineTo(17, 7);
      ctx.moveTo(14, 4);
      ctx.lineTo(20, 4);
      ctx.lineTo(20, 10);
      ctx.lineTo(14, 4);
      ctx.stroke();
      break;
    }

    case 'irrigation': {
      ctx.beginPath();
      ctx.moveTo(12, 3.5);
      ctx.bezierCurveTo(12, 3.5, 6.5, 10.5, 6.5, 14.5);
      ctx.arc(12, 14.5, 5.5, Math.PI, 0, true);
      ctx.bezierCurveTo(17.5, 10.5, 12, 3.5, 12, 3.5);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(9.5, 15);
      ctx.quadraticCurveTo(11, 17, 13.5, 16.5);
      ctx.stroke();
      break;
    }

    case 'archive': {
      ctx.beginPath();
      ctx.moveTo(3, 9);
      ctx.lineTo(12, 4);
      ctx.lineTo(21, 9);
      ctx.closePath();
      ctx.moveTo(4, 20);
      ctx.lineTo(20, 20);
      ctx.moveTo(6.5, 9);
      ctx.lineTo(6.5, 20);
      ctx.moveTo(12, 9);
      ctx.lineTo(12, 20);
      ctx.moveTo(17.5, 9);
      ctx.lineTo(17.5, 20);
      ctx.stroke();
      break;
    }

    case 'palisade':
    case 'wall': {
      ctx.beginPath();
      ctx.moveTo(3, 20);
      ctx.lineTo(21, 20);
      ctx.lineTo(21, 8);
      ctx.lineTo(17, 8);
      ctx.lineTo(17, 11);
      ctx.lineTo(14, 11);
      ctx.lineTo(14, 8);
      ctx.lineTo(10, 8);
      ctx.lineTo(10, 11);
      ctx.lineTo(7, 11);
      ctx.lineTo(7, 8);
      ctx.lineTo(3, 8);
      ctx.closePath();
      ctx.stroke();
      break;
    }

    case 'aqueduct': {
      ctx.beginPath();
      ctx.moveTo(2, 7);
      ctx.lineTo(22, 7);
      ctx.moveTo(4, 7);
      ctx.lineTo(4, 20);
      ctx.moveTo(12, 7);
      ctx.lineTo(12, 20);
      ctx.moveTo(20, 7);
      ctx.lineTo(20, 20);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(8, 13, 4, Math.PI, 0, false);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(16, 13, 4, Math.PI, 0, false);
      ctx.stroke();
      break;
    }

    case 'tower':
    case 'lighthouse': {
      ctx.beginPath();
      ctx.moveTo(7.5, 21);
      ctx.lineTo(9.5, 8);
      ctx.lineTo(14.5, 8);
      ctx.lineTo(16.5, 21);
      ctx.moveTo(6, 21);
      ctx.lineTo(18, 21);
      ctx.moveTo(8.5, 8);
      ctx.lineTo(15.5, 8);
      ctx.moveTo(10, 4);
      ctx.lineTo(14, 4);
      ctx.lineTo(15, 8);
      ctx.moveTo(10, 4);
      ctx.lineTo(9, 8);
      ctx.moveTo(4, 6);
      ctx.lineTo(6.5, 6);
      ctx.moveTo(17.5, 6);
      ctx.lineTo(20, 6);
      ctx.stroke();
      break;
    }

    case 'fortress': {
      ctx.beginPath();
      ctx.moveTo(3, 20);
      ctx.lineTo(21, 20);
      ctx.moveTo(4, 20);
      ctx.lineTo(4, 6);
      ctx.lineTo(8, 6);
      ctx.lineTo(8, 10);
      ctx.lineTo(16, 10);
      ctx.lineTo(16, 6);
      ctx.lineTo(20, 6);
      ctx.lineTo(20, 20);
      ctx.moveTo(10, 20);
      ctx.lineTo(10, 15);
      ctx.arc(12, 15, 2, Math.PI, 0, false);
      ctx.lineTo(14, 20);
      ctx.stroke();
      break;
    }

    case 'ship': {
      ctx.beginPath();
      ctx.moveTo(3, 17);
      ctx.lineTo(5.5, 20);
      ctx.lineTo(18.5, 20);
      ctx.lineTo(21, 17);
      ctx.closePath();
      ctx.moveTo(12, 3.5);
      ctx.lineTo(12, 17);
      ctx.moveTo(12, 4.5);
      ctx.lineTo(19, 13.5);
      ctx.lineTo(12, 13.5);
      ctx.stroke();
      break;
    }

    case 'dome': {
      ctx.beginPath();
      ctx.moveTo(3.5, 20);
      ctx.lineTo(20.5, 20);
      ctx.moveTo(6, 20);
      ctx.lineTo(6, 14);
      ctx.arc(12, 14, 6, Math.PI, 0, false);
      ctx.lineTo(18, 20);
      ctx.moveTo(12, 8);
      ctx.lineTo(12, 4);
      ctx.stroke();
      break;
    }

    case 'citadel': {
      ctx.beginPath();
      ctx.moveTo(3, 20);
      ctx.lineTo(21, 20);
      ctx.moveTo(5, 20);
      ctx.lineTo(5, 11);
      ctx.lineTo(9, 11);
      ctx.lineTo(9, 6);
      ctx.lineTo(12, 3.5);
      ctx.lineTo(15, 6);
      ctx.lineTo(15, 11);
      ctx.lineTo(19, 11);
      ctx.lineTo(19, 20);
      ctx.moveTo(12, 20);
      ctx.lineTo(12, 15);
      ctx.stroke();
      break;
    }

    case 'phalanx': {
      ctx.beginPath();
      ctx.moveTo(12, 3);
      ctx.lineTo(19, 6);
      ctx.lineTo(19, 12);
      ctx.bezierCurveTo(19, 17, 15.5, 20, 12, 21);
      ctx.bezierCurveTo(8.5, 20, 5, 17, 5, 12);
      ctx.lineTo(5, 6);
      ctx.closePath();
      ctx.stroke();
      break;
    }

    case 'cavalry': {
      ctx.beginPath();
      ctx.moveTo(13, 3);
      ctx.lineTo(20, 10);
      ctx.lineTo(11, 19);
      ctx.lineTo(5, 21);
      ctx.lineTo(7, 15);
      ctx.closePath();
      ctx.moveTo(14, 6);
      ctx.lineTo(18, 10);
      ctx.stroke();
      break;
    }

    case 'archer':
    case 'volley': {
      ctx.beginPath();
      ctx.moveTo(4, 20);
      ctx.lineTo(20, 4);
      ctx.moveTo(14, 4);
      ctx.lineTo(20, 4);
      ctx.lineTo(20, 10);
      ctx.moveTo(4, 10);
      ctx.quadraticCurveTo(14, 10, 14, 20);
      ctx.stroke();
      break;
    }

    case 'cannon': {
      ctx.beginPath();
      ctx.arc(9, 16, 4, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(7, 12);
      ctx.lineTo(18, 7);
      ctx.lineTo(20, 11);
      ctx.lineTo(9, 16);
      ctx.stroke();
      break;
    }

    case 'compass': {
      ctx.beginPath();
      ctx.arc(12, 12, 9, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(16.2, 7.8);
      ctx.lineTo(14, 14);
      ctx.lineTo(7.8, 16.2);
      ctx.lineTo(10, 10);
      ctx.closePath();
      ctx.stroke();
      break;
    }

    case 'book': {
      ctx.beginPath();
      ctx.moveTo(4, 19.5);
      ctx.arc(6.5, 19.5, 2.5, Math.PI, Math.PI * 1.5, false);
      ctx.lineTo(20, 17);
      ctx.moveTo(4, 19.5);
      ctx.lineTo(4, 4.5);
      ctx.arc(6.5, 4.5, 2.5, Math.PI, Math.PI * 1.5, false);
      ctx.lineTo(20, 2);
      ctx.lineTo(20, 22);
      ctx.lineTo(6.5, 22);
      ctx.arc(6.5, 19.5, 2.5, Math.PI * 0.5, Math.PI, false);
      ctx.stroke();
      break;
    }

    case 'coin': {
      ctx.beginPath();
      ctx.arc(12, 12, 8.5, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(12, 12, 5.2, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(12, 9.2);
      ctx.lineTo(12, 14.8);
      ctx.stroke();
      break;
    }

    case 'pop': {
      ctx.beginPath();
      ctx.arc(9.5, 8.5, 3.2, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(16.5, 9.5, 2.4, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(3.5, 19.5);
      ctx.quadraticCurveTo(3.5, 14, 9.5, 14);
      ctx.quadraticCurveTo(15.5, 14, 15.5, 19.5);
      ctx.moveTo(15.5, 14.5);
      ctx.quadraticCurveTo(20.5, 14.5, 20.5, 19.5);
      ctx.stroke();
      break;
    }

    case 'sci': {
      ctx.beginPath();
      ctx.moveTo(9, 3.5);
      ctx.lineTo(15, 3.5);
      ctx.moveTo(10, 3.5);
      ctx.lineTo(10, 9.5);
      ctx.lineTo(5.2, 18.2);
      ctx.quadraticCurveTo(4.5, 19.8, 6.2, 20);
      ctx.lineTo(17.8, 20);
      ctx.quadraticCurveTo(19.5, 19.8, 18.8, 18.2);
      ctx.lineTo(14, 9.5);
      ctx.lineTo(14, 3.5);
      ctx.moveTo(7.5, 15);
      ctx.lineTo(16.5, 15);
      ctx.stroke();
      break;
    }

    case 'army': {
      // Crossed twin blades emblem
      ctx.beginPath();
      ctx.moveTo(5, 5);
      ctx.lineTo(19, 19);
      ctx.moveTo(19, 5);
      ctx.lineTo(5, 19);
      ctx.moveTo(14.5, 17.5);
      ctx.lineTo(17.5, 14.5);
      ctx.moveTo(9.5, 17.5);
      ctx.lineTo(6.5, 14.5);
      ctx.stroke();
      break;
    }

    // ── Season Monochrome Vector Glyphs (no system emoji!) ──────────────────
    case 'spring': {
      for (let i = 0; i < 5; i++) {
        const a = -Math.PI / 2 + (i * Math.PI * 2) / 5;
        ctx.beginPath();
        ctx.arc(12 + Math.cos(a) * 5, 12 + Math.sin(a) * 5, 3.1, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.arc(12, 12, 2, 0, Math.PI * 2);
      ctx.fill();
      break;
    }

    case 'summer': {
      ctx.beginPath();
      ctx.arc(12, 12, 4.6, 0, Math.PI * 2);
      ctx.stroke();
      for (let i = 0; i < 8; i++) {
        const a = (i * Math.PI) / 4;
        ctx.beginPath();
        ctx.moveTo(12 + Math.cos(a) * 7.2, 12 + Math.sin(a) * 7.2);
        ctx.lineTo(12 + Math.cos(a) * 9.8, 12 + Math.sin(a) * 9.8);
        ctx.stroke();
      }
      break;
    }

    case 'autumn': {
      ctx.beginPath();
      ctx.moveTo(12, 3);
      ctx.lineTo(15, 9);
      ctx.lineTo(20, 9.5);
      ctx.lineTo(16, 14);
      ctx.lineTo(17.5, 18.5);
      ctx.lineTo(12, 16);
      ctx.lineTo(6.5, 18.5);
      ctx.lineTo(8, 14);
      ctx.lineTo(4, 9.5);
      ctx.lineTo(9, 9);
      ctx.closePath();
      ctx.moveTo(12, 16);
      ctx.lineTo(12, 21.5);
      ctx.stroke();
      break;
    }

    case 'winter': {
      for (let i = 0; i < 6; i++) {
        const a = (i * Math.PI) / 3;
        const ex = 12 + Math.cos(a) * 8.8;
        const ey = 12 + Math.sin(a) * 8.8;
        ctx.beginPath();
        ctx.moveTo(12, 12);
        ctx.lineTo(ex, ey);
        const bx = 12 + Math.cos(a) * 5.6;
        const by = 12 + Math.sin(a) * 5.6;
        ctx.moveTo(bx, by);
        ctx.lineTo(bx + Math.cos(a + 0.7) * 2.5, by + Math.sin(a + 0.7) * 2.5);
        ctx.moveTo(bx, by);
        ctx.lineTo(bx + Math.cos(a - 0.7) * 2.5, by + Math.sin(a - 0.7) * 2.5);
        ctx.stroke();
      }
      break;
    }
  }

  ctx.restore();
}
