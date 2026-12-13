import { ensureCanvasRoundRect } from '../core/canvas2d';

/**
 * Web Browser Runtime Layer for Chronicle Polis HD-2D.
 * Handles offscreen 2D canvases, safe metrics, unified pointer/pinch/wheel gestures, and lifecycle.
 */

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
  row1RightClear: number;
  isSimulated: boolean;
}

export interface InputHandlers {
  onAnyGesture?: () => void;
  onPointerDown?: (x: number, y: number, pointerId: number) => void;
  onPointerMove?: (x: number, y: number, dx: number, dy: number, pointerId: number) => void;
  onPointerUp?: (x: number, y: number, pointerId: number, wasDrag: boolean, vx: number, vy: number) => void;
  onTap?: (x: number, y: number) => void;
  onPinchZoom?: (scaleFactor: number, cx: number, cy: number) => void;
  onWheel?: (deltaY: number, x: number, y: number, ctrlKey: boolean) => void;
}

export const TAP_MOVE_THRESHOLD_PX = 14;

export function createOffscreenCanvas(w: number, h: number): OffscreenCanvasHandle {
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(w));
  canvas.height = Math.max(1, Math.round(h));
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('[nativeEnv] Failed to acquire offscreen 2D context.');
  ensureCanvasRoundRect(ctx);
  return { canvas, ctx };
}

export function getSafeMetrics(logicalW: number, _logicalH: number): SafeMetrics {
  const w = Math.max(280, Math.round(logicalW));
  return {
    topInset: 8,
    bottomInset: 8,
    capsuleTop: 10,
    capsuleHeight: 30,
    capsuleRightGap: 10,
    capsuleLeft: w - 96,
    capsuleWidth: 86,
    row1RightClear: 10,
    isSimulated: true,
  };
}

export function bindInputEvents(canvas: HTMLCanvasElement, handlers: InputHandlers): () => void {
  const activePointers = new Map<number, { x: number; y: number }>();
  let primaryId: number | null = null;
  let downX = 0;
  let downY = 0;
  let lastX = 0;
  let lastY = 0;
  let movedBeyondTap = false;
  let pinchDist = 0;
  let samples: Array<{ x: number; y: number; t: number }> = [];

  const pushSample = (x: number, y: number) => {
    const t = performance.now();
    samples.push({ x, y, t });
    while (samples.length > 6 || (samples.length > 2 && t - samples[0].t > 110)) samples.shift();
  };

  const computeVelocity = () => {
    if (samples.length < 2) return { vx: 0, vy: 0 };
    const a = samples[0];
    const b = samples[samples.length - 1];
    const dt = (b.t - a.t) / 1000;
    if (dt < 0.006 || dt > 0.25) return { vx: 0, vy: 0 };
    return {
      vx: Math.max(-2800, Math.min(2800, (b.x - a.x) / dt)),
      vy: Math.max(-2800, Math.min(2800, (b.y - a.y) / dt)),
    };
  };

  const toLocal = (clientX: number, clientY: number) => {
    const r = canvas.getBoundingClientRect();
    return { x: clientX - r.left, y: clientY - r.top };
  };

  const onDown = (e: PointerEvent) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    try { canvas.setPointerCapture(e.pointerId); } catch { /* ignore */ }
    handlers.onAnyGesture?.();
    const { x, y } = toLocal(e.clientX, e.clientY);
    activePointers.set(e.pointerId, { x, y });
    if (activePointers.size === 2) {
      const pts = Array.from(activePointers.values());
      pinchDist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      movedBeyondTap = true;
      return;
    }
    if (primaryId === null) {
      primaryId = e.pointerId;
      downX = lastX = x;
      downY = lastY = y;
      movedBeyondTap = false;
      samples = [];
      pushSample(x, y);
      handlers.onPointerDown?.(x, y, e.pointerId);
    }
  };

  const onMove = (e: PointerEvent) => {
    if (!activePointers.has(e.pointerId)) return;
    const { x, y } = toLocal(e.clientX, e.clientY);
    activePointers.set(e.pointerId, { x, y });
    if (activePointers.size >= 2) {
      const pts = Array.from(activePointers.values());
      const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      if (pinchDist > 8 && dist > 8) {
        handlers.onPinchZoom?.(dist / pinchDist, (pts[0].x + pts[1].x) * 0.5, (pts[0].y + pts[1].y) * 0.5);
      }
      pinchDist = dist;
      movedBeyondTap = true;
      return;
    }
    if (e.pointerId !== primaryId) return;
    const dx = x - lastX;
    const dy = y - lastY;
    lastX = x;
    lastY = y;
    if (!movedBeyondTap && Math.hypot(x - downX, y - downY) >= TAP_MOVE_THRESHOLD_PX) movedBeyondTap = true;
    pushSample(x, y);
    handlers.onPointerMove?.(x, y, dx, dy, e.pointerId);
  };

  const finishPointer = (e: PointerEvent, cancelled: boolean) => {
    if (!activePointers.has(e.pointerId)) return;
    if (!cancelled) {
      try { if (canvas.hasPointerCapture(e.pointerId)) canvas.releasePointerCapture(e.pointerId); } catch { /* ignore */ }
    }
    const { x, y } = toLocal(e.clientX, e.clientY);
    activePointers.delete(e.pointerId);
    if (activePointers.size < 2) pinchDist = 0;
    if (e.pointerId !== primaryId) return;
    const { vx, vy } = computeVelocity();
    const wasDrag = movedBeyondTap || cancelled;
    primaryId = null;
    samples = [];
    handlers.onPointerUp?.(x, y, e.pointerId, wasDrag, vx, vy);
    if (!wasDrag && !cancelled) handlers.onTap?.(x, y);
  };

  const onUp = (e: PointerEvent) => finishPointer(e, false);
  const onCancel = (e: PointerEvent) => finishPointer(e, true);
  const onWheel = (e: WheelEvent) => {
    e.preventDefault();
    handlers.onAnyGesture?.();
    const pt = toLocal(e.clientX, e.clientY);
    if (e.ctrlKey || e.metaKey) handlers.onPinchZoom?.(e.deltaY < 0 ? 1.08 : 0.92, pt.x, pt.y);
    else handlers.onWheel?.(e.deltaY, pt.x, pt.y, e.ctrlKey);
  };

  canvas.style.touchAction = 'none';
  canvas.addEventListener('pointerdown', onDown);
  canvas.addEventListener('pointermove', onMove);
  canvas.addEventListener('pointerup', onUp);
  canvas.addEventListener('pointercancel', onCancel);
  canvas.addEventListener('wheel', onWheel, { passive: false });

  return () => {
    canvas.removeEventListener('pointerdown', onDown);
    canvas.removeEventListener('pointermove', onMove);
    canvas.removeEventListener('pointerup', onUp);
    canvas.removeEventListener('pointercancel', onCancel);
    canvas.removeEventListener('wheel', onWheel);
  };
}

export function registerLifecycle(onHide: () => void, onShow: () => void): () => void {
  const onVis = () => (document.hidden ? onHide() : onShow());
  document.addEventListener('visibilitychange', onVis);
  window.addEventListener('pagehide', onHide);
  return () => {
    document.removeEventListener('visibilitychange', onVis);
    window.removeEventListener('pagehide', onHide);
  };
}

export const requestFrame = (cb: (ts: number) => void): number =>
  typeof requestAnimationFrame === 'function' ? requestAnimationFrame(cb) : (setTimeout(() => cb(Date.now()), 16) as unknown as number);

export const cancelFrame = (id: number): void =>
  typeof cancelAnimationFrame === 'function' ? cancelAnimationFrame(id) : clearTimeout(id);
