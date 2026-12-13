import { preloadHd2dAssets } from './hd2dAssetLoader';
import type { Hd2dRuntimeBundle } from './hd2dRuntime';
import { createHd2dStage } from './hd2dStage';
import { initPixiRuntime, PIXI } from './ttPixiAdapter';

/**
 * Lean WebGL Boot Entrypoint for Chronicle Polis HD-2D Web Edition.
 * Initializes PixiJS + 7-layer stage and priority Phase-1 art immediately while
 * code-splitting the gameplay simulation & secondary screens into async chunks.
 */

let bootPromise: Promise<Hd2dRuntimeBundle> | null = null;

export function bootstrapHd2dGame(containerOrCanvasId?: string): Promise<Hd2dRuntimeBundle> {
  if (bootPromise) return bootPromise;
  const runtimeModPromise = import('./hd2dRuntime');
  const runtime = initPixiRuntime(containerOrCanvasId);
  const stage = createHd2dStage(runtime);
  void preloadHd2dAssets();
  bootPromise = runtimeModPromise.then(({ mountHd2dRuntime }) => mountHd2dRuntime(runtime, stage));
  return bootPromise;
}

export { PIXI };

if (typeof document !== 'undefined') {
  const bootWeb = () => {
    const targetId = document.getElementById('hd2d-canvas')
      ? 'hd2d-canvas'
      : document.getElementById('native-canvas')
      ? 'native-canvas'
      : undefined;
    void bootstrapHd2dGame(targetId);
  };
  if (document.readyState === 'loading') window.addEventListener('DOMContentLoaded', bootWeb, { once: true });
  else bootWeb();
}
