import { ensureCanvasRoundRect } from '../core/canvas2d';
import { TT_CONFIG } from '../core/ttConfig';

/**
 * Unified Dual-Target Runtime Layer for Chronicle Polis Native Canvas2D.
 * Works identically on:
 *  - TikTok Minis Native (`(globalThis.TTMinis?.game ?? globalThis.tt).createCanvas()`)
 *  - Desktop / Mobile Browser (`<canvas id="native-canvas">`) for 1:1 visual QA
 */

export interface TTNativeTouch {
  identifier?: number;
  clientX: number;
  clientY: number;
  pageX?: number;
  pageY?: number;
}

export interface TTNativeTouchEvent {
  touches?: TTNativeTouch[];
  changedTouches?: TTNativeTouch[];
  timeStamp?: number;
}

export interface TTNativeSystemInfo {
  windowWidth?: number;
  windowHeight?: number;
  screenWidth?: number;
  screenHeight?: number;
  pixelRatio?: number;
  platform?: string;
  system?: string;
  safeArea?: {
    top?: number;
    bottom?: number;
    left?: number;
    right?: number;
    width?: number;
    height?: number;
  };
}

export interface TTNativeMenuRect {
  top?: number;
  bottom?: number;
  left?: number;
  right?: number;
  width?: number;
  height?: number;
}

export interface TTNativeHost {
  createCanvas?: () => HTMLCanvasElement;
  createImage?: () => HTMLImageElement;
  getSystemInfoSync?: () => TTNativeSystemInfo;
  getWindowInfo?: () => TTNativeSystemInfo;
  getMenuButtonBoundingClientRect?: () => TTNativeMenuRect;
  onTouchStart?: (cb: (ev: TTNativeTouchEvent) => void) => void;
  offTouchStart?: (cb: (ev: TTNativeTouchEvent) => void) => void;
  onTouchMove?: (cb: (ev: TTNativeTouchEvent) => void) => void;
  offTouchMove?: (cb: (ev: TTNativeTouchEvent) => void) => void;
  onTouchEnd?: (cb: (ev: TTNativeTouchEvent) => void) => void;
  offTouchEnd?: (cb: (ev: TTNativeTouchEvent) => void) => void;
  onTouchCancel?: (cb: (ev: TTNativeTouchEvent) => void) => void;
  offTouchCancel?: (cb: (ev: TTNativeTouchEvent) => void) => void;
  onHide?: (cb: () => void) => void;
  offHide?: (cb: () => void) => void;
  onShow?: (cb: (res?: unknown) => void) => void;
  offShow?: (cb: (res?: unknown) => void) => void;
  onWindowResize?: (cb: () => void) => void;
  offWindowResize?: (cb: () => void) => void;
}

export interface MainCanvasHandle {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  width: number;
  height: number;
  dpr: number;
  resize(): void;
}

export interface OffscreenCanvasHandle {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
}

export interface SafeMetrics {
  topInset: number;
  bottomInset: number;
  capsuleTop: number;
  capsuleHeight: number;
  capsuleRightGap: number;
  capsuleLeft: number;
  capsuleWidth: number;
  /** Horizontal right clearance for HUD Row 1 so it sits cleanly to the LEFT of the TT capsule */
  row1RightClear: number;
  isSimulated: boolean;
}

export interface InputHandlers {
  onAnyGesture?: () => void;
  onPointerDown?: (x: number, y: number, pointerId: number) => void;
  onPointerMove?: (x: number, y: number, dx: number, dy: number, pointerId: number) => void;
  onPointerUp?: (
    x: number,
    y: number,
    pointerId: number,
    wasDrag: boolean,
    vx: number,
    vy: number
  ) => void;
  onTap?: (x: number, y: number) => void;
  onPinchZoom?: (scaleFactor: number, cx: number, cy: number) => void;
  onWheel?: (deltaY: number, x: number, y: number, ctrlKey: boolean) => void;
}

/** Drag vs Tap threshold in logical CSS pixels (forgiving to mouse/trackpad clicks while preventing scroll accidental taps). */
export const TAP_MOVE_THRESHOLD_PX = 14;

export function getTTNativeHost(): TTNativeHost | null {
  const g = globalThis as unknown as {
    TTMinis?: { game?: TTNativeHost };
    tt?: TTNativeHost;
  };
  if (g.TTMinis?.game && typeof g.TTMinis.game === 'object') return g.TTMinis.game;
  if (g.tt && typeof g.tt === 'object') return g.tt;
  return null;
}

export function isTikTokNative(): boolean {
  const host = getTTNativeHost();
  return Boolean(host && typeof host.createCanvas === 'function');
}

function readLogicalViewport(canvas?: HTMLCanvasElement): { width: number; height: number; dpr: number } {
  const host = getTTNativeHost();
  if (host && typeof host.createCanvas === 'function') {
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
      width: Math.max(280, Math.round(rawW)),
      height: Math.max(480, Math.round(rawH)),
      dpr,
    };
  }

  let width = 390;
  let height = 844;
  if (canvas && typeof canvas.getBoundingClientRect === 'function') {
    const rect = canvas.getBoundingClientRect();
    if (rect.width >= 200 && rect.height >= 300) {
      width = Math.round(rect.width);
      height = Math.round(rect.height);
    } else if (canvas.clientWidth >= 200 && canvas.clientHeight >= 300) {
      width = Math.round(canvas.clientWidth);
      height = Math.round(canvas.clientHeight);
    }
  } else if (typeof window !== 'undefined') {
    width = Math.round(window.innerWidth || 390);
    height = Math.round(window.innerHeight || 844);
  }

  const rawDpr = typeof window !== 'undefined' ? window.devicePixelRatio || 2 : 2;
  const dpr = Math.max(1, Math.min(rawDpr, 2));
  return { width, height, dpr };
}

/**
 * Creates or attaches the primary 2× Retina Canvas2D rendering surface.
 * Logical coordinates are always in CSS pixels (`ctx.setTransform(dpr, 0, 0, dpr, 0, 0)`).
 */
export function createMainCanvas(): MainCanvasHandle {
  const host = getTTNativeHost();
  let canvas: HTMLCanvasElement;

  if (host && typeof host.createCanvas === 'function') {
    canvas = host.createCanvas();
  } else if (typeof document !== 'undefined') {
    const existing = document.getElementById('native-canvas') as HTMLCanvasElement | null;
    if (existing && existing.tagName === 'CANVAS') {
      canvas = existing;
    } else {
      canvas = document.createElement('canvas');
      canvas.id = 'native-canvas';
      canvas.style.width = '390px';
      canvas.style.height = '844px';
      canvas.style.display = 'block';
      document.body.appendChild(canvas);
    }
  } else {
    throw new Error('[nativeEnv] No Canvas2D factory available in this environment.');
  }

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('[nativeEnv] Failed to acquire 2D context on main canvas.');
  }
  ensureCanvasRoundRect(ctx);

  const handle: MainCanvasHandle = {
    canvas,
    ctx,
    width: 390,
    height: 844,
    dpr: 2,
    resize() {
      const dims = readLogicalViewport(canvas);
      handle.width = dims.width;
      handle.height = dims.height;
      handle.dpr = dims.dpr;
      const physW = Math.max(1, Math.round(dims.width * dims.dpr));
      const physH = Math.max(1, Math.round(dims.height * dims.dpr));
      if (canvas.width !== physW) canvas.width = physW;
      if (canvas.height !== physH) canvas.height = physH;
      ensureCanvasRoundRect(ctx);
      ctx.setTransform(dims.dpr, 0, 0, dims.dpr, 0, 0);
    },
  };

  handle.resize();
  return handle;
}

/**
 * Creates a standalone offscreen 2D canvas (uses `tt.createCanvas()` on TikTok Native,
 * `document.createElement('canvas')` on Web) with `roundRect` polyfill installed.
 */
export function createOffscreenCanvas(w: number, h: number): OffscreenCanvasHandle {
  const host = getTTNativeHost();
  let canvas: HTMLCanvasElement;
  if (host && typeof host.createCanvas === 'function') {
    canvas = host.createCanvas();
  } else if (typeof document !== 'undefined') {
    canvas = document.createElement('canvas');
  } else {
    throw new Error('[nativeEnv] Cannot create offscreen canvas in this runtime.');
  }

  canvas.width = Math.max(1, Math.round(w));
  canvas.height = Math.max(1, Math.round(h));

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('[nativeEnv] Failed to acquire offscreen 2D context.');
  }
  ensureCanvasRoundRect(ctx);
  return { canvas, ctx };
}

/**
 * Reads TikTok Minis safe area + top-right capsule geometry (with exact Web preview fallback
 * matching `preview/styles.css` capsule dimensions so HUD Row 1 sits cleanly to the LEFT of the capsule).
 */
export function getSafeMetrics(logicalW: number, logicalH: number): SafeMetrics {
  const w = Math.max(280, Math.round(logicalW));
  const h = Math.max(480, Math.round(logicalH));
  const host = getTTNativeHost();

  if (host && typeof host.createCanvas === 'function') {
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

    const pixelRatio = Number(win.pixelRatio ?? sys.pixelRatio ?? 1) || 1;
    const safeArea = win.safeArea ?? sys.safeArea;
    const safeTopRaw = typeof safeArea?.top === 'number' ? safeArea.top : 12;
    const safeBottomRaw = typeof safeArea?.bottom === 'number' ? Math.max(0, h - safeArea.bottom) : 12;

    let capTop = Math.max(10, Math.round(safeTopRaw));
    let capHeight = 32;
    let capWidth = 86;
    let capRightGap = 10;
    let capLeft = w - capRightGap - capWidth;

    try {
      const raw = host.getMenuButtonBoundingClientRect?.();
      if (raw && typeof raw.top === 'number' && typeof raw.height === 'number' && typeof raw.width === 'number') {
        let top = raw.top;
        let height = raw.height;
        let width = raw.width;
        let left = typeof raw.left === 'number' ? raw.left : w - width - 10;
        let right = typeof raw.right === 'number' ? raw.right : left + width;

        // Normalize Android/iOS physical-pixel menu rect quirk
        if (pixelRatio > 1 && right > w && Math.abs(right / pixelRatio - w) < w * 0.22) {
          top /= pixelRatio;
          height /= pixelRatio;
          width /= pixelRatio;
          left /= pixelRatio;
          right /= pixelRatio;
        }

        if (top >= 0 && height > 0 && width > 0 && top + height + 8 < h) {
          capTop = Math.round(top);
          capHeight = Math.round(height);
          capWidth = Math.round(width);
          capLeft = Math.round(left);
          capRightGap = Math.max(4, Math.round(w - right));
        }
      }
    } catch {
      // keep safe defaults
    }

    const topInset = Math.max(capTop, Math.round(safeTopRaw));
    const bottomInset = Math.max(8, Math.round(safeBottomRaw));
    const row1RightClear = Math.max(96, Math.ceil(w - capLeft + 8));

    return {
      topInset,
      bottomInset,
      capsuleTop: capTop,
      capsuleHeight: capHeight,
      capsuleRightGap: capRightGap,
      capsuleLeft: capLeft,
      capsuleWidth: capWidth,
      row1RightClear,
      isSimulated: false,
    };
  }

  // Exact Web preview fallback matching preview/styles.css capsule geometry (86x30 at top:10, right:10)
  const capWidth = 86;
  const capHeight = 30;
  const capTop = 10;
  const capRightGap = 10;
  const capLeft = w - capRightGap - capWidth;
  const showSim = TT_CONFIG.simulateCapsuleOnWeb;

  return {
    topInset: showSim ? capTop : 8,
    bottomInset: 8,
    capsuleTop: capTop,
    capsuleHeight: capHeight,
    capsuleRightGap: capRightGap,
    capsuleLeft: capLeft,
    capsuleWidth: capWidth,
    row1RightClear: showSim ? capWidth + capRightGap + 8 : 10,
    isSimulated: true,
  };
}

interface VelocitySample {
  x: number;
  y: number;
  t: number;
}

/**
 * Binds unified touch / pointer / wheel / pinch input across TikTok Native (`tt.onTouch*`)
 * and Web Browser (`pointer*`, `touch*`, `wheel`).
 * Distinguishes clean taps (< 8px movement) from drags/scrolls and computes release velocity (px/s).
 */
export function bindInputEvents(canvas: HTMLCanvasElement, handlers: InputHandlers): () => void {
  const host = getTTNativeHost();
  const activePointers = new Map<number, { x: number; y: number }>();

  let primaryId: number | null = null;
  let downX = 0;
  let downY = 0;
  let lastX = 0;
  let lastY = 0;
  let movedBeyondTap = false;
  let pinchDist = 0;
  let samples: VelocitySample[] = [];

  const nowMs = (): number => (typeof performance !== 'undefined' ? performance.now() : Date.now());

  const pushSample = (x: number, y: number): void => {
    const t = nowMs();
    samples.push({ x, y, t });
    // Keep last ~110ms of samples for responsive momentum flicks
    while (samples.length > 6 || (samples.length > 2 && t - samples[0].t > 110)) {
      samples.shift();
    }
  };

  const computeVelocity = (): { vx: number; vy: number } => {
    if (samples.length < 2) return { vx: 0, vy: 0 };
    const first = samples[0];
    const last = samples[samples.length - 1];
    const dt = (last.t - first.t) / 1000;
    if (dt < 0.006 || dt > 0.25) return { vx: 0, vy: 0 };
    const vx = Math.max(-2800, Math.min(2800, (last.x - first.x) / dt));
    const vy = Math.max(-2800, Math.min(2800, (last.y - first.y) / dt));
    return { vx, vy };
  };

  const handleDown = (id: number, x: number, y: number): void => {
    handlers.onAnyGesture?.();
    activePointers.set(id, { x, y });

    if (activePointers.size === 2) {
      const pts = Array.from(activePointers.values());
      pinchDist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      movedBeyondTap = true;
      return;
    }

    if (primaryId === null) {
      primaryId = id;
      downX = x;
      downY = y;
      lastX = x;
      lastY = y;
      movedBeyondTap = false;
      samples = [];
      pushSample(x, y);
      handlers.onPointerDown?.(x, y, id);
    }
  };

  const handleMove = (id: number, x: number, y: number): void => {
    if (!activePointers.has(id)) return;
    activePointers.set(id, { x, y });

    if (activePointers.size >= 2) {
      const pts = Array.from(activePointers.values());
      const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      if (pinchDist > 8 && dist > 8) {
        const scaleFactor = dist / pinchDist;
        const cx = (pts[0].x + pts[1].x) * 0.5;
        const cy = (pts[0].y + pts[1].y) * 0.5;
        handlers.onPinchZoom?.(scaleFactor, cx, cy);
      }
      pinchDist = dist;
      movedBeyondTap = true;
      return;
    }

    if (id !== primaryId) return;
    const dx = x - lastX;
    const dy = y - lastY;
    lastX = x;
    lastY = y;
    if (!movedBeyondTap && Math.hypot(x - downX, y - downY) >= TAP_MOVE_THRESHOLD_PX) {
      movedBeyondTap = true;
    }
    pushSample(x, y);
    handlers.onPointerMove?.(x, y, dx, dy, id);
  };

  const handleUp = (id: number, x: number, y: number, cancelled = false): void => {
    activePointers.delete(id);
    if (activePointers.size < 2) {
      pinchDist = 0;
    }
    if (id !== primaryId) return;
    const { vx, vy } = computeVelocity();
    const wasDrag = movedBeyondTap || cancelled;
    primaryId = null;
    samples = [];
    handlers.onPointerUp?.(x, y, id, wasDrag, vx, vy);
    if (!wasDrag && !cancelled) {
      handlers.onTap?.(x, y);
    }
  };

  // --- TikTok Minis Native touch bindings ---
  if (host && typeof host.createCanvas === 'function' && typeof host.onTouchStart === 'function') {
    const onStart = (ev: TTNativeTouchEvent) => {
      const list = ev?.changedTouches ?? ev?.touches ?? [];
      for (let i = 0; i < list.length; i++) {
        const t = list[i];
        const id = typeof t.identifier === 'number' ? t.identifier : i;
        handleDown(id, t.clientX, t.clientY);
      }
    };
    const onMove = (ev: TTNativeTouchEvent) => {
      const list = ev?.changedTouches ?? ev?.touches ?? [];
      for (let i = 0; i < list.length; i++) {
        const t = list[i];
        const id = typeof t.identifier === 'number' ? t.identifier : i;
        handleMove(id, t.clientX, t.clientY);
      }
    };
    const onEnd = (ev: TTNativeTouchEvent) => {
      const list = ev?.changedTouches ?? [];
      for (let i = 0; i < list.length; i++) {
        const t = list[i];
        const id = typeof t.identifier === 'number' ? t.identifier : i;
        handleUp(id, t.clientX, t.clientY, false);
      }
    };
    const onCancel = (ev: TTNativeTouchEvent) => {
      const list = ev?.changedTouches ?? [];
      for (let i = 0; i < list.length; i++) {
        const t = list[i];
        const id = typeof t.identifier === 'number' ? t.identifier : i;
        handleUp(id, t.clientX, t.clientY, true);
      }
    };

    host.onTouchStart(onStart);
    host.onTouchMove?.(onMove);
    host.onTouchEnd?.(onEnd);
    host.onTouchCancel?.(onCancel);

    return () => {
      host.offTouchStart?.(onStart);
      host.offTouchMove?.(onMove);
      host.offTouchEnd?.(onEnd);
      host.offTouchCancel?.(onCancel);
    };
  }

  // --- Web Browser pointer + wheel bindings ---
  const toCanvasCoords = (clientX: number, clientY: number): { x: number; y: number } => {
    const rect = canvas.getBoundingClientRect();
    return {
      x: clientX - rect.left,
      y: clientY - rect.top,
    };
  };

  const onPointerDown = (e: PointerEvent) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    try {
      canvas.setPointerCapture(e.pointerId);
    } catch {
      // ignore if capture unsupported
    }
    const pt = toCanvasCoords(e.clientX, e.clientY);
    handleDown(e.pointerId, pt.x, pt.y);
  };

  const onPointerMove = (e: PointerEvent) => {
    if (!activePointers.has(e.pointerId)) return;
    const pt = toCanvasCoords(e.clientX, e.clientY);
    handleMove(e.pointerId, pt.x, pt.y);
  };

  const onPointerUp = (e: PointerEvent) => {
    if (!activePointers.has(e.pointerId)) return;
    try {
      if (canvas.hasPointerCapture(e.pointerId)) {
        canvas.releasePointerCapture(e.pointerId);
      }
    } catch {
      // ignore
    }
    const pt = toCanvasCoords(e.clientX, e.clientY);
    handleUp(e.pointerId, pt.x, pt.y, false);
  };

  const onPointerCancel = (e: PointerEvent) => {
    if (!activePointers.has(e.pointerId)) return;
    const pt = toCanvasCoords(e.clientX, e.clientY);
    handleUp(e.pointerId, pt.x, pt.y, true);
  };

  const onWheel = (e: WheelEvent) => {
    e.preventDefault();
    handlers.onAnyGesture?.();
    const pt = toCanvasCoords(e.clientX, e.clientY);
    if (e.ctrlKey || e.metaKey) {
      const factor = e.deltaY < 0 ? 1.08 : 0.92;
      handlers.onPinchZoom?.(factor, pt.x, pt.y);
    } else {
      handlers.onWheel?.(e.deltaY, pt.x, pt.y, e.ctrlKey);
    }
  };

  canvas.style.touchAction = 'none';
  canvas.addEventListener('pointerdown', onPointerDown);
  canvas.addEventListener('pointermove', onPointerMove);
  canvas.addEventListener('pointerup', onPointerUp);
  canvas.addEventListener('pointercancel', onPointerCancel);
  canvas.addEventListener('wheel', onWheel, { passive: false });

  return () => {
    canvas.removeEventListener('pointerdown', onPointerDown);
    canvas.removeEventListener('pointermove', onPointerMove);
    canvas.removeEventListener('pointerup', onPointerUp);
    canvas.removeEventListener('pointercancel', onPointerCancel);
    canvas.removeEventListener('wheel', onWheel);
  };
}

/**
 * Registers app foreground/background lifecycle callbacks on both TikTok Native (`tt.onHide`/`onShow`)
 * and Web Browser (`document.visibilitychange` + `pagehide`).
 */
export function registerLifecycle(onHide: () => void, onShow: () => void): () => void {
  const cleanups: Array<() => void> = [];
  const host = getTTNativeHost();

  if (host) {
    if (typeof host.onHide === 'function') {
      host.onHide(onHide);
      cleanups.push(() => host.offHide?.(onHide));
    }
    if (typeof host.onShow === 'function') {
      const showWrap = () => onShow();
      host.onShow(showWrap);
      cleanups.push(() => host.offShow?.(showWrap));
    }
  }

  if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
    const onVisChange = () => {
      if (document.hidden) onHide();
      else onShow();
    };
    document.addEventListener('visibilitychange', onVisChange);
    cleanups.push(() => document.removeEventListener('visibilitychange', onVisChange));
  }

  if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
    const onPageHide = () => onHide();
    window.addEventListener('pagehide', onPageHide);
    cleanups.push(() => window.removeEventListener('pagehide', onPageHide));
  }

  return () => {
    for (const fn of cleanups) {
      try {
        fn();
      } catch {
        // ignore
      }
    }
  };
}

/** Cross-platform requestAnimationFrame wrapper (works on TT Native & Web). */
export function requestFrame(cb: (timestampMs: number) => void): number {
  const g = globalThis as unknown as {
    requestAnimationFrame?: (fn: (ts: number) => void) => number;
  };
  if (typeof g.requestAnimationFrame === 'function') {
    return g.requestAnimationFrame(cb);
  }
  return setTimeout(() => cb(Date.now()), 16) as unknown as number;
}

export function cancelFrame(id: number): void {
  const g = globalThis as unknown as {
    cancelAnimationFrame?: (handle: number) => void;
  };
  if (typeof g.cancelAnimationFrame === 'function') {
    g.cancelAnimationFrame(id);
  } else {
    clearTimeout(id);
  }
}
