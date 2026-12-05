import '@pixi/unsafe-eval';
import * as PIXI from 'pixi.js';
import {
  getTTNativeHost,
  isTikTokNative,
  TTNativeHost,
  TTNativeSystemInfo,
} from '../native/nativeEnv';

/**
 * Unified PixiJS v7 WebGL Runtime & TikTok Minis Native Adapter for Chronicle Polis HD-2D.
 *
 * Key guarantees:
 *  - `@pixi/unsafe-eval` is imported FIRST so PixiJS NEVER calls `new Function()` or `eval()`.
 *  - On TikTok Minis Native (`tt.createCanvas()`), installs minimal non-destructive DOM/window
 *    shims BEFORE `new PIXI.Renderer(...)` and calls `tt.createCanvas()` ONCE for the onscreen
 *    main WebGL canvas (`screencanvas`).
 *  - On Web Browsers, mounts/reuses `<canvas id="hd2d-canvas">` (or `#native-canvas` / custom id)
 *    with a crisp 390x844 mobile frame on desktop or full viewport on mobile.
 *  - Configures WebGL1-safe NPOT texture defaults (`WRAP_MODES.CLAMP`, `MIPMAP_MODES.OFF`) and
 *    disables `CREATE_IMAGE_BITMAP` so PixiJS never triggers `fetch()` on already-loaded images.
 */

export { PIXI };

export interface PixiViewportMetrics {
  logicalW: number;
  logicalH: number;
  dpr: number;
}

export interface PixiRuntimeHandle {
  renderer: PIXI.Renderer;
  stage: PIXI.Container;
  canvas: HTMLCanvasElement;
  logicalW: number;
  logicalH: number;
  dpr: number;
  isTikTok: boolean;
  preserveDrawingBuffer: boolean;
  pixiVersion: string;
  resize(): PixiViewportMetrics;
  destroy(): void;
}

let cachedTTMainCanvas: HTMLCanvasElement | null = null;
let ttGlobalsInstalled = false;

function noop(): void {
  // intentional no-op stub for native host shims
}

function definePropSafe(target: object, key: string, value: unknown): void {
  const rec = target as Record<string, unknown>;
  try {
    if (rec[key] !== undefined) return;
  } catch {
    // ignore getter errors and try defining
  }
  try {
    Object.defineProperty(target, key, {
      value,
      writable: true,
      configurable: true,
      enumerable: true,
    });
  } catch {
    try {
      rec[key] = value;
    } catch {
      // non-configurable / read-only host property: never crash
    }
  }
}

function setPropSafe(target: object, key: string, value: unknown): void {
  const rec = target as Record<string, unknown>;
  try {
    rec[key] = value;
  } catch {
    try {
      Object.defineProperty(target, key, {
        value,
        writable: true,
        configurable: true,
      });
    } catch {
      // ignore non-configurable host property
    }
  }
}

function readTTViewportMetrics(host: TTNativeHost): PixiViewportMetrics {
  let sys: TTNativeSystemInfo = {};
  let win: TTNativeSystemInfo = {};
  try {
    sys = host.getSystemInfoSync?.() ?? {};
  } catch {
    sys = {};
  }
  try {
    win = host.getWindowInfo?.() ?? {};
  } catch {
    win = {};
  }

  const rawW = Number(win.windowWidth ?? sys.windowWidth ?? sys.screenWidth ?? 390) || 390;
  const rawH = Number(win.windowHeight ?? sys.windowHeight ?? sys.screenHeight ?? 844) || 844;
  const rawDpr = Number(win.pixelRatio ?? sys.pixelRatio ?? 2) || 2;
  const dpr = Math.max(1, Math.min(rawDpr, 2));

  return {
    logicalW: Math.max(280, Math.round(rawW)),
    logicalH: Math.max(480, Math.round(rawH)),
    dpr,
  };
}

function readWebViewportMetrics(canvas?: HTMLCanvasElement): PixiViewportMetrics {
  let logicalW = 390;
  let logicalH = 844;

  if (canvas && typeof canvas.getBoundingClientRect === 'function') {
    const rect = canvas.getBoundingClientRect();
    if (rect.width >= 200 && rect.height >= 300) {
      logicalW = Math.round(rect.width);
      logicalH = Math.round(rect.height);
    } else if (canvas.clientWidth >= 200 && canvas.clientHeight >= 300) {
      logicalW = Math.round(canvas.clientWidth);
      logicalH = Math.round(canvas.clientHeight);
    } else if (typeof window !== 'undefined' && window.innerWidth >= 200 && window.innerHeight >= 300) {
      logicalW = Math.round(window.innerWidth);
      logicalH = Math.round(window.innerHeight);
    }
  } else if (typeof window !== 'undefined') {
    logicalW = Math.max(280, Math.round(window.innerWidth || 390));
    logicalH = Math.max(480, Math.round(window.innerHeight || 844));
  }

  const rawDpr = typeof window !== 'undefined' ? window.devicePixelRatio || 2 : 2;
  const dpr = Math.max(1, Math.min(rawDpr, 2));
  return { logicalW, logicalH, dpr };
}

/**
 * Attaches safe stub methods/properties (`style`, `addEventListener`, `removeEventListener`,
 * `getBoundingClientRect`) onto a TikTok Native canvas without throwing on non-configurable props.
 */
function patchNativeCanvas(
  canvas: HTMLCanvasElement,
  getDims: () => { width: number; height: number }
): HTMLCanvasElement {
  definePropSafe(canvas, 'style', {});
  definePropSafe(canvas, 'addEventListener', noop);
  definePropSafe(canvas, 'removeEventListener', noop);
  definePropSafe(canvas, 'dispatchEvent', () => false);
  definePropSafe(canvas, 'getBoundingClientRect', () => {
    const { width, height } = getDims();
    return {
      x: 0,
      y: 0,
      top: 0,
      left: 0,
      right: width,
      bottom: height,
      width,
      height,
      toJSON() {
        return { x: 0, y: 0, top: 0, left: 0, right: width, bottom: height, width, height };
      },
    };
  });
  return canvas;
}

function createMinimalElementStub(tagName: string): Record<string, unknown> {
  return {
    tagName: tagName.toUpperCase(),
    style: {},
    addEventListener: noop,
    removeEventListener: noop,
    dispatchEvent: () => false,
    setAttribute: noop,
    getAttribute: () => null,
    appendChild<T>(child: T): T {
      return child;
    },
    removeChild<T>(child: T): T {
      return child;
    },
    getBoundingClientRect() {
      return { x: 0, y: 0, top: 0, left: 0, right: 0, bottom: 0, width: 0, height: 0 };
    },
  };
}

/**
 * Installs minimal, non-destructive browser globals and configures `PIXI.settings.ADAPTER`
 * on TikTok Minis Native BEFORE `new PIXI.Renderer(...)` runs.
 */
function installTikTokPixiGlobals(
  host: TTNativeHost,
  mainCanvas: HTMLCanvasElement,
  metrics: PixiViewportMetrics
): void {
  const g = globalThis as unknown as Record<string, unknown>;

  const liveMetrics = { width: metrics.logicalW, height: metrics.logicalH };
  patchNativeCanvas(mainCanvas, () => liveMetrics);

  if (ttGlobalsInstalled) {
    setPropSafe(g, 'innerWidth', metrics.logicalW);
    setPropSafe(g, 'innerHeight', metrics.logicalH);
    setPropSafe(g, 'devicePixelRatio', metrics.dpr);
    return;
  }
  ttGlobalsInstalled = true;

  // 1. HTMLCanvasElement & HTMLImageElement constructors for PixiJS resource auto-detection
  if (typeof g.HTMLCanvasElement === 'undefined' && mainCanvas.constructor) {
    definePropSafe(g, 'HTMLCanvasElement', mainCanvas.constructor);
  }
  if (typeof g.HTMLImageElement === 'undefined' && typeof host.createImage === 'function') {
    try {
      const probeImg = host.createImage();
      if (probeImg && probeImg.constructor) {
        definePropSafe(g, 'HTMLImageElement', probeImg.constructor);
      }
    } catch {
      // ignore if host defers image creation
    }
  }

  // 2. Navigator & location shims (PixiJS EventSystem & utils read navigator.msPointerEnabled / userAgent)
  const navStub = {
    userAgent: 'TikTokMinis/1.0 Mobile',
    platform: 'TikTokMinis',
    maxTouchPoints: 5,
    msPointerEnabled: false,
    language: 'en-US',
  };
  if (typeof g.navigator === 'undefined') {
    definePropSafe(g, 'navigator', navStub);
  } else if (g.navigator && typeof g.navigator === 'object') {
    definePropSafe(g.navigator as object, 'userAgent', navStub.userAgent);
    definePropSafe(g.navigator as object, 'msPointerEnabled', false);
  }

  if (typeof g.location === 'undefined') {
    definePropSafe(g, 'location', {
      href: '',
      protocol: 'tt:',
      host: '',
      hostname: '',
      pathname: '/',
      search: '',
      hash: '',
    });
  }

  // 3. Global event listener + timing shims (PixiJS Ticker & EventSystem read performance.now / rAF)
  if (typeof g.addEventListener !== 'function') {
    definePropSafe(g, 'addEventListener', noop);
  }
  if (typeof g.removeEventListener !== 'function') {
    definePropSafe(g, 'removeEventListener', noop);
  }
  if (typeof g.performance === 'undefined') {
    const startMs = Date.now();
    definePropSafe(g, 'performance', {
      now: () => Date.now() - startMs,
    });
  }
  if (typeof g.requestAnimationFrame !== 'function') {
    definePropSafe(g, 'requestAnimationFrame', (cb: (ts: number) => void) =>
      setTimeout(() => {
        const perf = g.performance as { now?: () => number } | undefined;
        cb(typeof perf?.now === 'function' ? perf.now() : Date.now());
      }, 16)
    );
  }
  if (typeof g.cancelAnimationFrame !== 'function') {
    definePropSafe(g, 'cancelAnimationFrame', (id: ReturnType<typeof setTimeout>) => {
      clearTimeout(id);
    });
  }

  // 4. Minimal document shim for PixiJS internals (Canvas creation, EventSystem listeners)
  if (typeof g.document === 'undefined') {
    const docShim = {
      baseURI: '',
      hidden: false,
      visibilityState: 'visible',
      fonts: undefined,
      body: {
        style: {},
        appendChild<T>(child: T): T {
          return child;
        },
        removeChild<T>(child: T): T {
          return child;
        },
      },
      documentElement: {
        style: {},
        clientWidth: metrics.logicalW,
        clientHeight: metrics.logicalH,
      },
      createElement(tag: string): unknown {
        const lower = String(tag || '').toLowerCase();
        if (lower === 'canvas' && typeof host.createCanvas === 'function') {
          const off = host.createCanvas();
          return patchNativeCanvas(off, () => ({
            width: off.width || 1,
            height: off.height || 1,
          }));
        }
        if ((lower === 'img' || lower === 'image') && typeof host.createImage === 'function') {
          return host.createImage();
        }
        return createMinimalElementStub(lower);
      },
      createElementNS(_ns: string, tag: string): unknown {
        return docShim.createElement(tag);
      },
      getElementById(): null {
        return null;
      },
      querySelector(): null {
        return null;
      },
      addEventListener: noop,
      removeEventListener: noop,
      dispatchEvent: () => false,
    };
    definePropSafe(g, 'document', docShim);
  }

  // 5. Window safe alias & viewport metrics
  definePropSafe(g, 'devicePixelRatio', metrics.dpr);
  definePropSafe(g, 'innerWidth', metrics.logicalW);
  definePropSafe(g, 'innerHeight', metrics.logicalH);

  if (typeof g.window === 'undefined') {
    definePropSafe(g, 'window', g);
  } else if (g.window && typeof g.window === 'object') {
    const winObj = g.window as object;
    definePropSafe(winObj, 'devicePixelRatio', metrics.dpr);
    definePropSafe(winObj, 'innerWidth', metrics.logicalW);
    definePropSafe(winObj, 'innerHeight', metrics.logicalH);
    definePropSafe(winObj, 'navigator', g.navigator);
    definePropSafe(winObj, 'document', g.document);
    definePropSafe(winObj, 'addEventListener', noop);
    definePropSafe(winObj, 'removeEventListener', noop);
  }

  // 6. Configure PixiJS v7 ADAPTER so internal offscreen canvas creation uses tt.createCanvas()
  const baseAdapter = PIXI.settings.ADAPTER;
  PIXI.settings.ADAPTER = {
    ...baseAdapter,
    createCanvas(width?: number, height?: number): HTMLCanvasElement {
      const c = (
        typeof host.createCanvas === 'function'
          ? host.createCanvas()
          : baseAdapter.createCanvas(width, height)
      ) as HTMLCanvasElement;
      if (typeof width === 'number' && width > 0) c.width = Math.round(width);
      if (typeof height === 'number' && height > 0) c.height = Math.round(height);
      return patchNativeCanvas(c, () => ({
        width: c.width || 1,
        height: c.height || 1,
      }));
    },
    getNavigator() {
      return (g.navigator as Navigator) ?? (navStub as unknown as Navigator);
    },
    getBaseUrl() {
      return '';
    },
    getFontFaceSet() {
      return null;
    },
    getCanvasRenderingContext2D() {
      return (g.CanvasRenderingContext2D as typeof CanvasRenderingContext2D) ?? (function () {} as unknown as typeof CanvasRenderingContext2D);
    },
    getWebGLRenderingContext() {
      return (g.WebGLRenderingContext as typeof WebGLRenderingContext) ?? (function () {} as unknown as typeof WebGLRenderingContext);
    },
  };
}

/**
 * Resolves or creates the main WebGL `<canvas>` on Web Browsers.
 * Matches `native-preview.html` layout: 390x844 centered mobile frame on desktop or
 * full viewport on mobile screens.
 */
function resolveWebCanvas(containerOrCanvasId?: string): HTMLCanvasElement {
  if (typeof document === 'undefined') {
    throw new Error('[ttPixiAdapter] No document or TikTok host available to create WebGL canvas.');
  }

  const mountNewCanvas = (parent: HTMLElement): HTMLCanvasElement => {
    const canvas = document.createElement('canvas');
    canvas.id = 'hd2d-canvas';
    const isMobileViewport = typeof window !== 'undefined' && window.innerWidth <= 520;
    const isFullParent = parent === document.body;

    if (isFullParent && !isMobileViewport) {
      const frame = document.createElement('div');
      frame.id = 'hd2d-frame';
      frame.style.position = 'relative';
      frame.style.width = '390px';
      frame.style.height = '844px';
      frame.style.maxHeight = 'calc(100vh - 20px)';
      frame.style.borderRadius = '28px';
      frame.style.border = '3px solid #26364f';
      frame.style.boxShadow =
        '0 28px 70px rgba(0, 0, 0, 0.65), inset 0 0 0 1px rgba(255, 255, 255, 0.14)';
      frame.style.overflow = 'hidden';
      frame.style.background = '#0b0e18';

      canvas.style.width = '390px';
      canvas.style.height = '844px';
      canvas.style.maxHeight = 'calc(100vh - 26px)';
      canvas.style.display = 'block';
      canvas.style.touchAction = 'none';
      frame.appendChild(canvas);
      parent.appendChild(frame);
      return canvas;
    }

    canvas.style.width = '100%';
    canvas.style.height = '100%';
    canvas.style.display = 'block';
    canvas.style.touchAction = 'none';
    parent.appendChild(canvas);
    return canvas;
  };

  if (containerOrCanvasId) {
    const cleanId = containerOrCanvasId.replace(/^#/, '');
    const target = document.getElementById(cleanId);
    if (target) {
      if (target.tagName === 'CANVAS') {
        const c = target as HTMLCanvasElement;
        c.style.display = 'block';
        c.style.touchAction = 'none';
        return c;
      }
      const existingChild =
        (target.querySelector('#hd2d-canvas') as HTMLCanvasElement | null) ??
        (target.querySelector('canvas') as HTMLCanvasElement | null);
      if (existingChild) {
        existingChild.style.display = 'block';
        existingChild.style.touchAction = 'none';
        return existingChild;
      }
      return mountNewCanvas(target);
    }
  }

  const existingCanvas =
    (document.getElementById('hd2d-canvas') as HTMLCanvasElement | null) ??
    (document.getElementById('native-canvas') as HTMLCanvasElement | null);
  if (existingCanvas && existingCanvas.tagName === 'CANVAS') {
    existingCanvas.style.display = 'block';
    existingCanvas.style.touchAction = 'none';
    return existingCanvas;
  }

  const hostContainer =
    document.getElementById('native-frame') ??
    document.getElementById('app') ??
    document.body;

  return mountNewCanvas(hostContainer);
}

/**
 * Configures PixiJS v7 global defaults required for WebGL1 + NPOT offscreen Canvas2D textures
 * and zero-`fetch` / zero-`eval` operation across both Web and TikTok Minis Native.
 */
function configureGlobalPixiDefaults(isTT: boolean): void {
  // Never use `createImageBitmap` (which triggers `fetch(img.src)` inside PixiJS ImageResource).
  PIXI.settings.CREATE_IMAGE_BITMAP = false;

  // WebGL1 preferred on both TT Native and Web for 100% parity and zero WebGL2 UBO eval paths.
  PIXI.settings.PREFER_ENV = PIXI.ENV.WEBGL;

  // Critical for NPOT offscreen Canvas2D surfaces & pixel sprites on WebGL1 / mobile GPUs.
  PIXI.BaseTexture.defaultOptions.wrapMode = PIXI.WRAP_MODES.CLAMP;
  PIXI.BaseTexture.defaultOptions.mipmap = PIXI.MIPMAP_MODES.OFF;
  PIXI.BaseTexture.defaultOptions.anisotropicLevel = 0;

  // Keep renderer garbage collection gentle on mobile memory budgets.
  if (isTT) {
    PIXI.TextureGCSystem.defaultMaxIdle = 3600;
    PIXI.TextureGCSystem.defaultCheckCountMax = 600;
  }
}

function createPixiRendererSafe(
  canvas: HTMLCanvasElement,
  metrics: PixiViewportMetrics,
  isTT: boolean
): PIXI.Renderer {
  const baseOptions: Partial<PIXI.IRendererOptions> = {
    view: canvas,
    width: metrics.logicalW,
    height: metrics.logicalH,
    resolution: metrics.dpr,
    autoDensity: !isTT,
    antialias: false,
    backgroundColor: 0x0b0e18,
    backgroundAlpha: 1,
    preserveDrawingBuffer: !isTT,
    powerPreference: 'high-performance',
  };

  try {
    return new PIXI.Renderer(baseOptions);
  } catch (primaryErr) {
    // Clean fallback to legacy WebGL1 env if a host quirk rejects the first pass
    PIXI.settings.PREFER_ENV = PIXI.ENV.WEBGL_LEGACY;
    try {
      return new PIXI.Renderer({
        ...baseOptions,
        powerPreference: 'default',
      });
    } catch {
      throw primaryErr;
    }
  }
}

/**
 * Boots the unified PixiJS v7 WebGL runtime for both Web Browsers and TikTok Minis Native.
 */
export function initPixiRuntime(containerOrCanvasId?: string): PixiRuntimeHandle {
  const host = getTTNativeHost();
  const isTT = isTikTokNative() && host !== null;

  configureGlobalPixiDefaults(isTT);

  let mainCanvas: HTMLCanvasElement;
  let metrics: PixiViewportMetrics;

  if (isTT && host && typeof host.createCanvas === 'function') {
    metrics = readTTViewportMetrics(host);
    // Call tt.createCanvas() ONCE for the onscreen WebGL screencanvas.
    if (!cachedTTMainCanvas) {
      cachedTTMainCanvas = host.createCanvas();
    }
    mainCanvas = cachedTTMainCanvas;
    installTikTokPixiGlobals(host, mainCanvas, metrics);

    // Ensure physical backing buffer matches logical * dpr on native screencanvas
    const physW = Math.max(1, Math.round(metrics.logicalW * metrics.dpr));
    const physH = Math.max(1, Math.round(metrics.logicalH * metrics.dpr));
    if (mainCanvas.width !== physW) mainCanvas.width = physW;
    if (mainCanvas.height !== physH) mainCanvas.height = physH;
  } else {
    mainCanvas = resolveWebCanvas(containerOrCanvasId);
    metrics = readWebViewportMetrics(mainCanvas);
  }

  const renderer = createPixiRendererSafe(mainCanvas, metrics, isTT);
  const stage = new PIXI.Container();
  stage.name = 'hd2dRootStage';

  let destroyed = false;

  const runtime: PixiRuntimeHandle = {
    renderer,
    stage,
    canvas: mainCanvas,
    logicalW: metrics.logicalW,
    logicalH: metrics.logicalH,
    dpr: metrics.dpr,
    isTikTok: isTT,
    preserveDrawingBuffer: !isTT,
    pixiVersion: PIXI.VERSION,

    resize(): PixiViewportMetrics {
      if (destroyed) {
        return { logicalW: runtime.logicalW, logicalH: runtime.logicalH, dpr: runtime.dpr };
      }

      const next =
        isTT && host ? readTTViewportMetrics(host) : readWebViewportMetrics(mainCanvas);

      runtime.logicalW = next.logicalW;
      runtime.logicalH = next.logicalH;
      runtime.dpr = next.dpr;

      if (renderer.resolution !== next.dpr) {
        renderer.resolution = next.dpr;
      }
      renderer.resize(next.logicalW, next.logicalH);

      if (isTT) {
        const g = globalThis as unknown as Record<string, unknown>;
        setPropSafe(g, 'innerWidth', next.logicalW);
        setPropSafe(g, 'innerHeight', next.logicalH);
        setPropSafe(g, 'devicePixelRatio', next.dpr);
      }

      return next;
    },

    destroy(): void {
      if (destroyed) return;
      destroyed = true;
      try {
        stage.destroy({ children: true });
      } catch {
        // ignore cleanup errors
      }
      try {
        renderer.destroy(false);
      } catch {
        // ignore cleanup errors
      }
    },
  };

  return runtime;
}
