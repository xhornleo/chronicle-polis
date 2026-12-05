import { Color, Graphics, Label, Node } from 'cc';
import { getSeasonWeights } from '../../core/dioramaTerritoryRenderer';
import { hex, makeLabel, makeNode, makePanel, STAGE_W } from './uiKit';

interface EmberParticle {
  x: number;
  y: number;
  vy: number;
  vxPhase: number;
  size: number;
  alpha: number;
}

interface WeatherMote {
  x: number;
  y: number;
  speed: number;
  drift: number;
  phase: number;
  size: number;
}

/**
 * Lightweight 60fps Graphics-based live VFX renderer for:
 * 1. Title Screen rising golden embers
 * 2. Live 4-Season dynamic atmospheric grading & weather particles (Spring blossoms, Summer sunbeams, Autumn amber + maple leaves, Winter frost + snowflakes)
 * 3. 4-second Golden Sky-Pillar construction beam + concentric shockwave rings + floating completion ribbon
 */
export class LiveWeatherAndBeamVfx {
  private embers: EmberParticle[] = [];
  private weatherMotes: WeatherMote[] = [];

  constructor() {
    for (let i = 0; i < 20; i++) {
      this.embers.push({
        x: ((i * 137) % STAGE_W) - STAGE_W / 2,
        y: ((i * 97) % 1200) - 600,
        vy: 42 + (i % 5) * 18,
        vxPhase: i * 0.9,
        size: 3.5 + (i % 3) * 2.2,
        alpha: 0.45 + (i % 4) * 0.14,
      });
    }
    for (let i = 0; i < 34; i++) {
      this.weatherMotes.push({
        x: ((i * 163) % (STAGE_W + 80)) - STAGE_W / 2 - 40,
        y: ((i * 191) % 1400) - 700,
        speed: 44 + (i % 6) * 15,
        drift: 16 + (i % 5) * 9,
        phase: i * 1.15,
        size: 4 + (i % 4) * 2,
      });
    }
  }

  public renderTitleEmbers(g: Graphics | null, stageH: number, dt: number, elapsed: number): void {
    if (!g?.isValid) return;
    g.clear();
    const halfH = stageH / 2;
    for (const e of this.embers) {
      e.y += e.vy * dt;
      if (e.y > halfH + 20) {
        e.y = -halfH - 16;
        e.x = (Math.random() - 0.5) * (STAGE_W - 60);
      }
      const px = e.x + Math.sin(elapsed * 1.3 + e.vxPhase) * 26;
      const lifeNorm = (e.y + halfH) / Math.max(1, stageH);
      const fade = lifeNorm < 0.15 ? lifeNorm / 0.15 : lifeNorm > 0.8 ? (1 - lifeNorm) / 0.2 : 1;
      const a = Math.max(0, Math.min(255, Math.round(fade * e.alpha * 255)));

      g.fillColor = new Color(251, 191, 36, Math.round(a * 0.45));
      g.circle(px, e.y, e.size * 2.2);
      g.fill();

      g.fillColor = new Color(255, 251, 235, a);
      g.circle(px, e.y, e.size);
      g.fill();
    }
  }

  public renderMapWeatherAndBeam(
    g: Graphics | null,
    ribbonHost: Node | null,
    stageH: number,
    dt: number,
    elapsed: number,
    seasonPhase: number,
    beamPos: { x: number; y: number } | null,
    beamTimer: number,
    beamLabel: string | null
  ): void {
    if (!g?.isValid) return;
    g.clear();

    const halfW = STAGE_W / 2;
    const halfH = stageH / 2;
    const sw = getSeasonWeights(seasonPhase);

    // 1. Atmospheric seasonal tint wash
    if (sw.autumn > 0.03) {
      g.fillColor = new Color(217, 119, 6, Math.round(sw.autumn * 38));
      g.rect(-halfW, -halfH, STAGE_W, stageH);
      g.fill();
    }
    if (sw.winter > 0.03) {
      g.fillColor = new Color(186, 230, 253, Math.round(sw.winter * 52));
      g.rect(-halfW, -halfH, STAGE_W, stageH);
      g.fill();
    }
    if (sw.summer > 0.05) {
      // Diagonal warm sunlit rays across top-left -> center
      const rayA = Math.round(sw.summer * (20 + Math.sin(elapsed * 1.4) * 7));
      g.fillColor = new Color(254, 240, 138, rayA);
      for (let i = 0; i < 3; i++) {
        const rx = -240 + i * 210 + Math.sin(elapsed * 0.5 + i) * 28;
        g.moveTo(rx, halfH);
        g.lineTo(rx + 88, halfH);
        g.lineTo(rx - 140, -halfH + 120);
        g.lineTo(rx - 220, -halfH + 120);
        g.close();
        g.fill();
      }
    }

    // 2. Seasonal weather particles (blossoms, sunlit motes, maple leaves, snowflakes)
    for (let i = 0; i < this.weatherMotes.length; i++) {
      const m = this.weatherMotes[i];
      m.y -= m.speed * dt;
      m.x += Math.sin(elapsed * 1.6 + m.phase) * m.drift * dt;
      if (m.y < -halfH - 20) {
        m.y = halfH + 20;
        m.x = (Math.random() - 0.5) * (STAGE_W + 40);
      }
      if (m.x > halfW + 30) m.x = -halfW - 20;
      if (m.x < -halfW - 30) m.x = halfW + 20;

      // Spring: drifting pink cherry blossom petals
      if (sw.spring > 0.08 && i < 24) {
        const a = Math.round(sw.spring * 215);
        g.fillColor = i % 2 === 0 ? new Color(251, 207, 232, a) : new Color(255, 241, 246, a);
        const rx = m.size * 1.15;
        const ry = m.size * 0.65;
        g.ellipse(m.x, m.y, rx, ry);
        g.fill();
      }

      // Summer: floating sunlit firefly / pollen glints
      if (sw.summer > 0.12 && i % 2 === 0) {
        const tw = 0.5 + 0.5 * Math.sin(elapsed * 3.5 + m.phase);
        const a = Math.round(sw.summer * tw * 170);
        g.fillColor = new Color(254, 249, 195, a);
        g.circle(m.x, m.y + 40, m.size * 0.55);
        g.fill();
      }

      // Autumn: tumbling crimson & amber maple leaves
      if (sw.autumn > 0.08 && i < 26) {
        const a = Math.round(sw.autumn * 225);
        g.fillColor =
          i % 3 === 0
            ? new Color(220, 38, 38, a)
            : i % 3 === 1
            ? new Color(234, 88, 12, a)
            : new Color(245, 158, 11, a);
        const sz = m.size * 1.1;
        const skew = Math.sin(elapsed * 3.2 + m.phase) * sz * 0.6;
        g.moveTo(m.x, m.y + sz);
        g.lineTo(m.x + sz + skew * 0.4, m.y);
        g.lineTo(m.x, m.y - sz);
        g.lineTo(m.x - sz + skew * 0.4, m.y);
        g.close();
        g.fill();
      }

      // Winter: crisp multi-depth falling snowflakes
      if (sw.winter > 0.08) {
        const a = Math.round(sw.winter * (160 + (i % 3) * 30));
        g.fillColor = new Color(240, 249, 255, a);
        g.circle(m.x, m.y, m.size * 0.62);
        g.fill();
      }
    }

    // 3. 2-Second Golden Sky-Pillar Construction Beam + Concentric Shockwave Rings!
    if (beamPos && beamTimer > 0) {
      const elapsedPillar = Math.max(0, 2.0 - beamTimer);
      const fadeIn = elapsedPillar < 0.2 ? elapsedPillar / 0.2 : 1;
      const fadeOut = beamTimer < 0.6 ? Math.max(0, beamTimer / 0.6) : 1;
      const fade = fadeIn * fadeOut;
      const pulse = 0.85 + 0.15 * Math.sin(elapsed * 12);
      const bx = beamPos.x;
      const by = beamPos.y;

      // Outer golden sky shaft
      const outerW = 76 * pulse;
      g.fillColor = new Color(251, 191, 36, Math.round(78 * fade));
      g.rect(bx - outerW / 2, by, outerW, halfH - by + 60);
      g.fill();

      // Inner white-gold core beam
      const coreW = 28 * pulse;
      g.fillColor = new Color(255, 251, 235, Math.round(165 * fade));
      g.rect(bx - coreW / 2, by, coreW, halfH - by + 60);
      g.fill();

      // Ground golden glow disc
      g.fillColor = new Color(254, 240, 138, Math.round(120 * fade));
      g.ellipse(bx, by, 72 * pulse, 28 * pulse);
      g.fill();

      // 3 expanding concentric shockwave rings
      for (let r = 0; r < 3; r++) {
        const prog = ((elapsed * 1.15 + r * 0.33) % 1);
        const rx = 24 + prog * 140;
        const ry = 10 + prog * 56;
        const ra = Math.round((1 - prog) * 210 * fade);
        g.strokeColor = new Color(253, 224, 71, ra);
        g.lineWidth = 3.5 * (1 - prog * 0.5);
        g.ellipse(bx, by, rx, ry);
        g.stroke();
      }

      // Rising golden sparks inside pillar
      for (let s = 0; s < 10; s++) {
        const sp = ((elapsed * 1.6 + s * 0.19) % 1);
        const sx = bx + Math.sin(s * 2.7 + elapsed * 4) * 32;
        const sy = by + sp * 360;
        g.fillColor = new Color(255, 251, 235, Math.round((1 - sp) * 240 * fade));
        g.circle(sx, sy, 3.5 + (s % 2) * 2);
        g.fill();
      }

      // Update floating completion ribbon above target city
      if (ribbonHost?.isValid) {
        if (ribbonHost.children.length === 0 && beamLabel) {
          const pill = makePanel(ribbonHost, 'BeamRibbon', bx, Math.min(halfH - 220, by + 132), 420, 52, '#101826F2', 26, '#FDE047', 2.5);
          makeLabel(pill, 'RibbonTxt', 0, 0, 396, 42, 20, '#FEF08A', Label.HorizontalAlign.CENTER, true).string = `✦ ${beamLabel}`;
        } else if (ribbonHost.children[0]) {
          ribbonHost.children[0].setPosition(
            Math.max(-140, Math.min(140, bx)),
            Math.min(halfH - 220, by + 132 + Math.sin(elapsed * 4) * 6),
            0
          );
        }
      }
    } else if (ribbonHost?.isValid && ribbonHost.children.length > 0) {
      ribbonHost.removeAllChildren();
    }
  }
}
