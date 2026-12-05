import { PIXI, PixiRuntimeHandle, PixiViewportMetrics } from './ttPixiAdapter';

/**
 * 7-Layer HD-2D PixiJS Scene Graph for Chronicle Polis.
 *
 * Explicit bottom-to-top rendering order:
 *  1. `worldLayer`         — Diorama / Title base sprites (zero heavy RenderTarget filter pass)
 *  2. `worldLightingLayer` — Lightweight GPU seasonal tint quad, sunbeams, hearth lights, tilt-shift vignette
 *  3. `worldParticleLayer` — GPU embers, blossoms/leaves/snow, sky-pillar sparks
 *  4. `uiLayer`            — Dirty-tracked Offscreen Canvas2D Realm HUD & Drawers bridge
 *  5. `sanctumLayer`       — Pack Sanctum WebGL stage + GPU card foil sweeps & bursts
 *  6. `modalLayer`         — Offscreen Canvas2D Hero Dossier & Sub-Modals bridge
 *  7. `tutorialLayer`      — Spotlight tutorial overlay
 */

export const HD2D_LAYER_NAMES = [
  'worldLayer',
  'worldLightingLayer',
  'worldParticleLayer',
  'uiLayer',
  'sanctumLayer',
  'modalLayer',
  'tutorialLayer',
] as const;

export type Hd2dLayerName = (typeof HD2D_LAYER_NAMES)[number];
export type Hd2dResizeListener = (logicalW: number, logicalH: number, dpr: number) => void;

export interface Hd2dStage {
  readonly runtime: PixiRuntimeHandle;
  readonly root: PIXI.Container;
  readonly worldLayer: PIXI.Container;
  readonly worldLightingLayer: PIXI.Container;
  readonly worldParticleLayer: PIXI.Container;
  readonly uiLayer: PIXI.Container;
  /**
   * Dedicated GPU-scrolled container mounted at the bottom of `uiLayer` (right under `uiSurface.sprite`)
   * so hardware-scissored Tech Tree bands scroll at 60fps while `uiSurface`'s sticky header,
   * top HUD, and raised golden PACKS nav button composite cleanly on top!
   */
  readonly techScrollLayer: PIXI.Container;
  readonly sanctumLayer: PIXI.Container;
  readonly modalLayer: PIXI.Container;
  readonly tutorialLayer: PIXI.Container;
  readonly layerNames: readonly Hd2dLayerName[];
  readonly logicalW: number;
  readonly logicalH: number;
  readonly dpr: number;
  onResize(listener: Hd2dResizeListener): () => void;
  resize(): PixiViewportMetrics;
  render(): void;
  destroy(): void;
}

function makeLayer(name: Hd2dLayerName): PIXI.Container {
  const layer = new PIXI.Container();
  layer.name = name;
  return layer;
}

/**
 * Builds and mounts the 7-layer HD-2D scene graph onto `runtime.stage`.
 */
export function createHd2dStage(runtime: PixiRuntimeHandle): Hd2dStage {
  const root = runtime.stage;

  const worldLayer = makeLayer('worldLayer');
  const worldLightingLayer = makeLayer('worldLightingLayer');
  const worldParticleLayer = makeLayer('worldParticleLayer');
  const uiLayer = makeLayer('uiLayer');
  const techScrollLayer = new PIXI.Container();
  techScrollLayer.name = 'techScrollLayer';
  techScrollLayer.visible = false;
  uiLayer.addChild(techScrollLayer);
  const sanctumLayer = makeLayer('sanctumLayer');
  const modalLayer = makeLayer('modalLayer');
  const tutorialLayer = makeLayer('tutorialLayer');

  root.addChild(
    worldLayer,
    worldLightingLayer,
    worldParticleLayer,
    uiLayer,
    sanctumLayer,
    modalLayer,
    tutorialLayer
  );

  const resizeListeners = new Set<Hd2dResizeListener>();
  let destroyed = false;

  const stageHandle: Hd2dStage = {
    runtime,
    root,
    worldLayer,
    worldLightingLayer,
    worldParticleLayer,
    uiLayer,
    techScrollLayer,
    sanctumLayer,
    modalLayer,
    tutorialLayer,
    layerNames: HD2D_LAYER_NAMES,

    get logicalW(): number {
      return runtime.logicalW;
    },

    get logicalH(): number {
      return runtime.logicalH;
    },

    get dpr(): number {
      return runtime.dpr;
    },

    onResize(listener: Hd2dResizeListener): () => void {
      resizeListeners.add(listener);
      return () => {
        resizeListeners.delete(listener);
      };
    },

    resize(): PixiViewportMetrics {
      if (destroyed) {
        return {
          logicalW: runtime.logicalW,
          logicalH: runtime.logicalH,
          dpr: runtime.dpr,
        };
      }
      const next = runtime.resize();
      for (const listener of resizeListeners) {
        try {
          listener(next.logicalW, next.logicalH, next.dpr);
        } catch (err) {
          console.warn('[hd2dStage] Resize listener error:', err);
        }
      }
      return next;
    },

    render(): void {
      if (destroyed) return;
      runtime.renderer.render(root);
    },

    destroy(): void {
      if (destroyed) return;
      destroyed = true;
      resizeListeners.clear();
      if (techScrollLayer.parent === uiLayer) {
        uiLayer.removeChild(techScrollLayer);
      }
      try {
        techScrollLayer.destroy({ children: false });
      } catch {
        // ignore double destroy
      }
      const layers = [
        worldLayer,
        worldLightingLayer,
        worldParticleLayer,
        uiLayer,
        sanctumLayer,
        modalLayer,
        tutorialLayer,
      ];
      for (const layer of layers) {
        if (layer.parent === root) {
          root.removeChild(layer);
        }
        try {
          layer.destroy({ children: false });
        } catch {
          // ignore double destroy
        }
      }
    },
  };

  return stageHandle;
}
