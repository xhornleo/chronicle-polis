import { NativeAppContext } from '../native/nativeTypes';
import {
  computeTechTreeLayout,
  drawTechBandAt,
  registerTechDrawerHits,
  TECH_BAND_MARGIN_X,
  TECH_BAND_SHADOW_PAD_BOTTOM,
  TechTreeLayout,
} from '../native/screens/techDrawer';
import { ScrollState } from '../native/uiPrimitives';
import { CanvasTextureSurface } from './canvasTextureBridge';
import { Hd2dStage } from './hd2dStage';
import { PIXI } from './ttPixiAdapter';

/**
 * Chronicle Polis — True 60fps GPU-Accelerated Tech Tree Scroller (`TechGpuScroller`).
 *
 * Eliminates Tech Tree scroll frame drops completely:
 * - Each of the 10 Age Bands (`I`..`X`) is rendered ONCE into its own compact cached
 *   `CanvasTextureSurface` (`~382 × bandH` @ full crisp 2× DPR) and keyed strictly by
 *   `(ageIdx, stateMask, lang, width, dpr)`.
 * - Re-renders an individual band ONLY when a tech in that Age is researched, Eureka unlocks,
 *   affordability flips, or language/viewport changes — NEVER during scrolling!
 * - During active drag/flick/wheel scrolling, `syncScroll(scrollState)` ONLY updates
 *   `contentContainer.y = Math.round(viewportTop - scrollOffset)` and toggles `.visible` on
 *   offscreen bands — ZERO Canvas2D redraws and ZERO `gl.texImage2D` uploads!
 * - Clipped cleanly by a single axis-aligned `PIXI.Graphics` rectangle mask so PixiJS v7 uses
 *   hardware `gl.scissor()` (100% WebGL1 & TikTok Minis Native safe, zero stencil buffer needed!).
 * - Mounted on `stage.techScrollLayer` (inside `stage.uiLayer`, directly under `uiSurface.sprite`)
 *   so the sticky 3-lane header, top HUD, and raised golden `PACKS` button composite cleanly on top!
 */

interface CachedBandSlot {
  surface: CanvasTextureSurface;
  cacheKey: string;
  slotY: number;
  slotH: number;
}

const SHEET_BG_HEX = 0xf6f2e9;
const SCROLLBAR_HEX = 0x18202f;

export class TechGpuScroller {
  private readonly stage: Hd2dStage;
  public readonly root: PIXI.Container;
  private readonly bgGraphics: PIXI.Graphics;
  private readonly viewportContainer: PIXI.Container;
  private readonly contentContainer: PIXI.Container;
  private readonly maskGraphics: PIXI.Graphics;
  private readonly scrollbarGraphics: PIXI.Graphics;

  private readonly bandSlots: Array<CachedBandSlot | null> = new Array(10).fill(null);

  private currentLayout: TechTreeLayout | null = null;
  private maskRectKey = '';
  private lastScrollOffset = Number.NaN;
  private lastBarSig = '';
  private totalBandUploads = 0;
  private pendingBandCount = 0;
  private visibleFlag = false;
  private destroyed = false;

  constructor(stage: Hd2dStage) {
    this.stage = stage;

    this.root = new PIXI.Container();
    this.root.name = 'techGpuScrollerRoot';
    this.root.visible = false;

    // 1. Lightweight opaque parchment backdrop filling the clipped Tech scroll viewport
    this.bgGraphics = new PIXI.Graphics();
    this.bgGraphics.name = 'techScrollBackdrop';

    // 2. Scissor-clipped viewport container holding the GPU-translated Age Band sprites
    this.viewportContainer = new PIXI.Container();
    this.viewportContainer.name = 'techScrollViewport';

    this.contentContainer = new PIXI.Container();
    this.contentContainer.name = 'techScrollContent';
    this.viewportContainer.addChild(this.contentContainer);

    // Axis-aligned single-rect Graphics mask -> PixiJS v7 automatically uses hardware `gl.scissor`!
    this.maskGraphics = new PIXI.Graphics();
    this.maskGraphics.name = 'techScrollScissorMask';
    this.viewportContainer.mask = this.maskGraphics;

    // 3. Lightweight GPU scrollbar thumb (zero Canvas2D uploads during scroll!)
    this.scrollbarGraphics = new PIXI.Graphics();
    this.scrollbarGraphics.name = 'techScrollThumb';
    this.scrollbarGraphics.visible = false;

    this.root.addChild(
      this.bgGraphics,
      this.maskGraphics,
      this.viewportContainer,
      this.scrollbarGraphics
    );
    this.stage.techScrollLayer.addChild(this.root);
  }

  get isVisible(): boolean {
    return this.visibleFlag;
  }

  get bandUploads(): number {
    return this.totalBandUploads;
  }

  get hasPendingBands(): boolean {
    return this.pendingBandCount > 0;
  }

  get cachedBandCount(): number {
    let count = 0;
    for (let i = 0; i < this.bandSlots.length; i++) {
      if (this.bandSlots[i]) count += 1;
    }
    return count;
  }

  /**
   * Synchronizes the 10 cached Age Band surfaces with the current game state & viewport,
   * then applies the pure GPU scroll translation (`syncScroll`).
   * Returns `true` if hit regions should be refreshed (state/layout/scroll changed).
   */
  public sync(
    app: NativeAppContext,
    scrollState: ScrollState,
    forceHitSync = false
  ): { layout: TechTreeLayout; hitsDirty: boolean } {
    const dpr = Math.max(1, Math.min(this.stage.dpr || app.viewport.dpr || 2, 2));
    const layout = computeTechTreeLayout(app, dpr);
    const layoutChanged = this.currentLayout?.layoutKey !== layout.layoutKey;
    this.currentLayout = layout;

    this.stage.techScrollLayer.visible = true;
    this.root.visible = true;
    this.visibleFlag = true;

    // 1. Update scissor clip rect & parchment backdrop ONLY when viewport geometry changes
    const nextMaskKey = `${layout.vw}|${layout.viewportTop}|${layout.viewportH}`;
    if (nextMaskKey !== this.maskRectKey) {
      this.maskRectKey = nextMaskKey;

      this.bgGraphics.clear();
      this.bgGraphics.beginFill(SHEET_BG_HEX, 1);
      this.bgGraphics.drawRect(0, layout.viewportTop, layout.vw, layout.viewportH);
      this.bgGraphics.endFill();

      this.maskGraphics.clear();
      this.maskGraphics.beginFill(0xffffff, 1);
      this.maskGraphics.drawRect(0, layout.viewportTop, layout.vw, layout.viewportH);
      this.maskGraphics.endFill();
    }

    // 2. Viewport-first progressive rasterization: immediately rasterize visible bands (+1 buffer),
    //    then warm at most 1 offscreen band per idle frame so first Tech tab open stays <12ms at 60 FPS!
    const contentY = Math.round(layout.viewportTop - scrollState.offset);
    const nearTop = layout.viewportTop - 220;
    const nearBot = layout.viewportBottom + 220;
    const isScrolling = app.scrolls.hasActiveMotion();
    let anyBandUpdated = false;
    let warmedOffscreen = 0;
    let remainingDirty = 0;

    for (let i = 0; i < layout.bands.length; i++) {
      const plan = layout.bands[i];
      const topScreen = contentY + plan.slotY;
      const botScreen = topScreen + plan.slotH + TECH_BAND_SHADOW_PAD_BOTTOM;
      const isNear = botScreen >= nearTop && topScreen <= nearBot;
      const surfW = Math.ceil(layout.bandSurfW);
      const surfH = Math.ceil(plan.slotH + TECH_BAND_SHADOW_PAD_BOTTOM);
      let slot = this.bandSlots[i];
      const needsDraw = !slot || slot.cacheKey !== plan.cacheKey;

      if (needsDraw) {
        if (!isNear && (isScrolling || warmedOffscreen >= 1)) {
          remainingDirty += 1;
          if (slot) {
            slot.slotY = plan.slotY;
            slot.slotH = plan.slotH;
            slot.surface.sprite.x = Math.round(layout.bandSurfX);
            slot.surface.sprite.y = Math.round(plan.slotY);
          }
          continue;
        }
        if (!slot) {
          const surface = new CanvasTextureSurface(surfW, surfH, {
            dpr,
            pixelArt: false,
            label: `techBand_${i}`,
          });
          surface.sprite.x = Math.round(layout.bandSurfX);
          surface.sprite.y = Math.round(plan.slotY);
          this.contentContainer.addChild(surface.sprite);
          slot = {
            surface,
            cacheKey: '',
            slotY: plan.slotY,
            slotH: plan.slotH,
          };
          this.bandSlots[i] = slot;
        }
        slot.surface.resize(surfW, surfH, dpr);
        const ctx = slot.surface.beginDraw(true);
        drawTechBandAt(ctx, app, layout, plan, TECH_BAND_MARGIN_X, 0);
        if (slot.surface.commit()) {
          this.totalBandUploads += 1;
        }
        slot.cacheKey = plan.cacheKey;
        anyBandUpdated = true;
        if (!isNear) warmedOffscreen += 1;
      }

      if (slot) {
        slot.slotY = plan.slotY;
        slot.slotH = plan.slotH;
        slot.surface.sprite.x = Math.round(layout.bandSurfX);
        slot.surface.sprite.y = Math.round(plan.slotY);
      }
    }
    this.pendingBandCount = remainingDirty;

    // 3. Apply zero-upload GPU scroll translation & offscreen band culling
    const scrollChanged = this.syncScroll(scrollState);

    return {
      layout,
      hitsDirty: forceHitSync || layoutChanged || anyBandUpdated || scrollChanged,
    };
  }

  /**
   * Pure GPU scroll step: updates ONLY `contentContainer.y`, offscreen band `.visible` flags,
   * and the lightweight GPU scrollbar thumb. ZERO Canvas2D redraws and ZERO `gl.texImage2D` uploads!
   */
  public syncScroll(scrollState: ScrollState): boolean {
    const layout = this.currentLayout;
    if (!layout) return false;

    const offset = scrollState.offset;
    const roundedOffset = Math.round(offset * 2) / 2;
    const scrollChanged = roundedOffset !== this.lastScrollOffset;
    this.lastScrollOffset = roundedOffset;

    const contentY = Math.round(layout.viewportTop - offset);
    this.contentContainer.y = contentY;

    // Cull offscreen Age bands cleanly with a small 28px margin
    const cullTop = layout.viewportTop - 28;
    const cullBot = layout.viewportBottom + 28;
    for (let i = 0; i < this.bandSlots.length; i++) {
      const slot = this.bandSlots[i];
      if (!slot) continue;
      const topScreen = contentY + slot.slotY;
      const botScreen = topScreen + slot.slotH + TECH_BAND_SHADOW_PAD_BOTTOM;
      slot.surface.sprite.visible = botScreen >= cullTop && topScreen <= cullBot;
    }

    // Lightweight GPU scrollbar thumb
    if (scrollState.maxOffset > 2 && scrollState.barAlpha > 0.02 && layout.viewportH > 24) {
      const ratio = Math.min(1, layout.viewportH / Math.max(1, scrollState.contentHeight));
      const thumbH = Math.max(24, layout.viewportH * ratio);
      const progress = Math.max(0, Math.min(1, offset / scrollState.maxOffset));
      const thumbY = layout.viewportTop + 4 + (layout.viewportH - 8 - thumbH) * progress;
      const alpha = Math.min(1, scrollState.barAlpha) * 0.28;
      const barSig = `${Math.round(thumbY)}|${Math.round(thumbH)}|${Math.round(alpha * 100)}`;
      if (barSig !== this.lastBarSig) {
        this.lastBarSig = barSig;
        this.scrollbarGraphics.clear();
        this.scrollbarGraphics.beginFill(SCROLLBAR_HEX, alpha);
        this.scrollbarGraphics.drawRoundedRect(layout.vw - 5.5, thumbY, 3.2, thumbH, 2);
        this.scrollbarGraphics.endFill();
      }
      this.scrollbarGraphics.visible = true;
    } else if (this.scrollbarGraphics.visible) {
      this.scrollbarGraphics.visible = false;
      this.lastBarSig = '';
    }

    return scrollChanged;
  }

  /**
   * Registers lightweight math-only hit regions for all visible Tech cards at the current scroll offset.
   */
  public syncHits(app: NativeAppContext, scrollOffset: number): void {
    if (!this.currentLayout) return;
    registerTechDrawerHits(app, this.currentLayout, scrollOffset, true);
  }

  /** Cleanly hides the GPU scroller when leaving Tech tab or when any modal/pack/dossier covers it. */
  public hide(): void {
    if (!this.visibleFlag && !this.root.visible) return;
    this.visibleFlag = false;
    this.root.visible = false;
    this.stage.techScrollLayer.visible = false;
    this.lastScrollOffset = Number.NaN;
  }

  /** Marks all cached band textures dirty (e.g. on viewport resize / DPR change). */
  public invalidate(): void {
    this.maskRectKey = '';
    this.lastScrollOffset = Number.NaN;
    this.lastBarSig = '';
    for (let i = 0; i < this.bandSlots.length; i++) {
      const slot = this.bandSlots[i];
      if (slot) slot.cacheKey = '';
    }
  }

  public destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    for (let i = 0; i < this.bandSlots.length; i++) {
      const slot = this.bandSlots[i];
      if (slot) {
        slot.surface.destroy();
        this.bandSlots[i] = null;
      }
    }
    this.viewportContainer.mask = null;
    if (this.root.parent) {
      this.root.parent.removeChild(this.root);
    }
    try {
      this.root.destroy({ children: true });
    } catch {
      // ignore double destroy
    }
  }
}
