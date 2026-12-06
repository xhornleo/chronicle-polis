import { AdPlacement, resolveRewardedAdUnitId, TT_CONFIG } from '../core/ttConfig';

export type { AdPlacement };

/**
 * TikTok Minis / ByteDance Mini Game SDK Bridge (IAA Only — ZERO analytics/tracking).
 * Compatible with both Cocos Creator 3.8 runtime and Vite web preview.
 *
 * Implements:
 *  1) Safe Area & Top-Right Capsule avoidance (`getMenuButtonBoundingClientRect` + `getSystemInfoSync`)
 *  2) Real Rewarded Video Ads (`createRewardedVideoAd` with re-entrancy lock, timeouts & cleanup)
 *  3) Add to Desktop Shortcut (`checkShortcut` / `addShortcut` + iOS quirk & mission hooks)
 *  4) Add to Sidebar & Revisit (`startEntranceMission` / `checkScene` / `navigateToScene` + `onShow`)
 *  5) Local calendar day helpers for Day-2 Return Reward
 */

export interface CapsuleRect {
  top: number;
  bottom: number;
  left: number;
  right: number;
  width: number;
  height: number;
}

export interface SafeAreaMetrics {
  topSafePx: number;
  rightCapsuleWidthPx: number;
  bottomSafePx: number;
  capsuleBottomClearPx: number;
  capsuleRect: CapsuleRect | null;
  windowWidth: number;
  windowHeight: number;
  isSimulated: boolean;
  platform: 'tt' | 'web';
}

export interface DesktopShortcutStatus {
  supported: boolean;
  exists: boolean;
  canReceiveReward: boolean;
  isIOS: boolean;
}

export interface SidebarStatus {
  supported: boolean;
  launchedFromSidebar: boolean;
  canReceiveReward: boolean;
}

export interface ActionResult {
  ok: boolean;
  cancelled?: boolean;
  reason?: string;
}

export interface ShortcutActionResult {
  ok: boolean;
  alreadyAdded: boolean;
  cancelled?: boolean;
  message: string;
  reason?: string;
}

export interface SidebarMissionResult {
  ok: boolean;
  returnedFromSidebar: boolean;
  cancelled?: boolean;
  api: 'startEntranceMission' | 'navigateToScene' | 'web' | null;
  message: string;
  reason?: string;
}

interface TTRewardedAd {
  load?: () => Promise<void>;
  show: () => Promise<void>;
  onClose?: (cb: (res?: { isEnded?: boolean }) => void) => void;
  offClose?: (cb: (res?: { isEnded?: boolean }) => void) => void;
  onError?: (cb: (err?: unknown) => void) => void;
  offError?: (cb: (err?: unknown) => void) => void;
  destroy?: () => void;
}

interface TTSystemInfo {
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

interface TTCallbackOpts<T = unknown> {
  success?: (res?: T) => void;
  fail?: (err?: unknown) => void;
  complete?: (res?: unknown) => void;
}

interface TTLaunchOptions {
  scene?: string | number;
  launch_from?: string;
  launchFrom?: string;
  location?: string;
  refererInfo?: { appId?: string };
}

interface TTHostApi {
  canIUse?: (schema: string) => boolean;
  createCanvas?: () => unknown;
  setLoadingProgress?: (opts: { progress: number; success?: () => void; fail?: () => void; complete?: () => void }) => void;
  getSystemInfoSync?: () => TTSystemInfo;
  getWindowInfo?: () => TTSystemInfo;
  getMenuButtonBoundingClientRect?: () => Partial<CapsuleRect>;
  getLaunchOptionsSync?: () => TTLaunchOptions;
  getEnterOptionsSync?: () => TTLaunchOptions;
  onShow?: (cb: (opts?: TTLaunchOptions) => void) => void;
  offShow?: (cb: (opts?: TTLaunchOptions) => void) => void;
  createRewardedVideoAd?: (opts: { adUnitId: string }) => TTRewardedAd;
  checkShortcut?: (opts: TTCallbackOpts<{ status?: { exist?: boolean }; exist?: boolean }>) => Promise<unknown> | void;
  addShortcut?: (opts: TTCallbackOpts<unknown>) => Promise<unknown> | void;
  getShortcutMissionReward?: (opts: TTCallbackOpts<{ canReceiveReward?: boolean }>) => Promise<unknown> | void;
  startEntranceMission?: (opts: TTCallbackOpts<unknown>) => Promise<unknown> | void;
  checkScene?: (opts: { scene: string } & TTCallbackOpts<{ isExist?: boolean }>) => Promise<unknown> | void;
  navigateToScene?: (opts: { scene: string } & TTCallbackOpts<unknown>) => Promise<unknown> | void;
  getEntranceMissionReward?: (opts: TTCallbackOpts<{ canReceiveReward?: boolean }>) => Promise<unknown> | void;
  getRevisitMissionReward?: (
    opts?: TTCallbackOpts<{ canReceiveReward?: boolean; eligible?: boolean }>
  ) => Promise<unknown> | void;
  reportMissionRewardGranted?: (
    opts: { missionType?: 'shortcut' | 'entrance' } & TTCallbackOpts<unknown>
  ) => Promise<unknown> | void;
}

function getTTHost(): TTHostApi | null {
  const g = globalThis as unknown as {
    TTMinis?: { game?: TTHostApi };
    tt?: TTHostApi;
  };
  return g.TTMinis?.game ?? g.tt ?? null;
}

export function isTikTokMinisRuntime(): boolean {
  return getTTHost() !== null;
}

function safeCanIUse(api: TTHostApi, feature: string): boolean {
  if (typeof api.canIUse !== 'function') return true;
  try {
    return api.canIUse(feature) !== false;
  } catch {
    return true;
  }
}

export type HostPlatform = 'ios' | 'android' | 'web';

export function getHostPlatform(): HostPlatform {
  const api = getTTHost();
  if (!api) return 'web';
  try {
    const info = api.getSystemInfoSync?.();
    const plat = String(info?.platform ?? '').toLowerCase();
    const sys = String(info?.system ?? '').toLowerCase();
    if (plat === 'ios' || plat === 'iphone' || plat === 'ipad' || sys.includes('ios')) {
      return 'ios';
    }
    if (plat === 'android' || sys.includes('android')) {
      return 'android';
    }
  } catch {
    // ignore
  }
  return 'web';
}

function isIOSHost(api: TTHostApi | null): boolean {
  if (!api) return false;
  return getHostPlatform() === 'ios';
}

function isCancelledError(err: unknown): boolean {
  const msg =
    typeof err === 'string'
      ? err
      : err && typeof err === 'object'
      ? JSON.stringify(err)
      : '';
  return /cancel|deny|denied|reject/i.test(msg);
}

/**
 * Invokes a TT callback/Promise hybrid API with timeout + `:ok` complete fallback.
 */
function callTTAsync<T = unknown>(
  invoker: (cb: TTCallbackOpts<T>) => Promise<unknown> | void,
  timeoutMs = 15000
): Promise<{ ok: boolean; data?: T; cancelled?: boolean; reason?: string }> {
  return new Promise((resolve) => {
    let settled = false;
    let completeTimer: ReturnType<typeof setTimeout> | null = null;
    const timeoutId = setTimeout(() => {
      finish({ ok: false, reason: 'timeout' });
    }, timeoutMs);

    const finish = (res: { ok: boolean; data?: T; cancelled?: boolean; reason?: string }) => {
      if (settled) return;
      settled = true;
      clearTimeout(timeoutId);
      if (completeTimer) clearTimeout(completeTimer);
      resolve(res);
    };

    try {
      const maybePromise = invoker({
        success: (res) => finish({ ok: true, data: res }),
        fail: (err) => finish({ ok: false, cancelled: isCancelledError(err), reason: String(err ?? 'fail') }),
        complete: (res) => {
          const msg = res && typeof res === 'object' && 'errMsg' in res ? String((res as { errMsg?: string }).errMsg ?? '') : '';
          if (/:ok$/i.test(msg)) {
            completeTimer = setTimeout(() => {
              finish({ ok: true, data: res as T });
            }, 50);
          }
        },
      });

      if (maybePromise && typeof (maybePromise as Promise<unknown>).then === 'function') {
        (maybePromise as Promise<T>).then(
          (val) => finish({ ok: true, data: val }),
          (err) => finish({ ok: false, cancelled: isCancelledError(err), reason: String(err ?? 'reject') })
        );
      }
    } catch (err) {
      finish({ ok: false, cancelled: isCancelledError(err), reason: String(err) });
    }
  });
}

// =========================================================================
// 1. FIRST-FRAME READY & SAFE AREA / TOP-RIGHT CAPSULE AVOIDANCE
// =========================================================================

let firstFrameSignaled = false;
export function signalFirstFrameReady(): void {
  if (firstFrameSignaled) return;
  const api = getTTHost();
  if (!api?.setLoadingProgress) return;
  // TikTok native mini-games (where tt.createCanvas exists) log a warning on setLoadingProgress
  // because it is supported only in HTML5 games. Skip on native mini-games.
  if (typeof api.createCanvas === 'function') {
    firstFrameSignaled = true;
    return;
  }
  firstFrameSignaled = true;
  try {
    api.setLoadingProgress({
      progress: 1,
      success() {},
      fail() {},
      complete() {},
    });
  } catch {
    // ignore host errors
  }
}

export function getSafeAreaMetrics(viewportWidth?: number, viewportHeight?: number): SafeAreaMetrics {
  const api = getTTHost();
  const fallbackW = viewportWidth ?? (typeof window !== 'undefined' ? window.innerWidth : 396);
  const fallbackH = viewportHeight ?? (typeof window !== 'undefined' ? window.innerHeight : 736);

  if (api) {
    let sys: TTSystemInfo = {};
    let win: TTSystemInfo = {};
    try {
      sys = api.getSystemInfoSync?.() ?? {};
    } catch {
      sys = {};
    }
    try {
      win = api.getWindowInfo?.() ?? {};
    } catch {
      win = {};
    }

    const width = Number(win.windowWidth ?? sys.windowWidth ?? sys.screenWidth ?? fallbackW) || fallbackW;
    const height = Number(win.windowHeight ?? sys.windowHeight ?? sys.screenHeight ?? fallbackH) || fallbackH;
    const pixelRatio = Number(win.pixelRatio ?? sys.pixelRatio ?? 1) || 1;
    const safeArea = win.safeArea ?? sys.safeArea;

    let capsule: CapsuleRect | null = null;
    try {
      const raw = api.getMenuButtonBoundingClientRect?.();
      if (raw && typeof raw.top === 'number' && typeof raw.height === 'number' && typeof raw.width === 'number') {
        let top = raw.top;
        let bottom = typeof raw.bottom === 'number' ? raw.bottom : raw.top + raw.height;
        let left = typeof raw.left === 'number' ? raw.left : width - raw.width - 10;
        let right = typeof raw.right === 'number' ? raw.right : left + raw.width;
        let cWidth = raw.width;
        let cHeight = raw.height;

        // Normalize physical-pixel quirk on Android/iOS TT hosts
        if (pixelRatio > 1 && right > width && Math.abs(right / pixelRatio - width) < width * 0.2) {
          top /= pixelRatio;
          bottom /= pixelRatio;
          left /= pixelRatio;
          right /= pixelRatio;
          cWidth /= pixelRatio;
          cHeight /= pixelRatio;
        }

        if (top >= 0 && cHeight > 0 && cWidth > 0 && bottom > top && bottom + 8 < height) {
          capsule = {
            top: Math.round(top),
            bottom: Math.round(bottom),
            left: Math.round(left),
            right: Math.round(right),
            width: Math.round(cWidth),
            height: Math.round(cHeight),
          };
        }
      }
    } catch {
      capsule = null;
    }

    const safeTopRaw = typeof safeArea?.top === 'number' ? safeArea.top : 12;
    const safeBottomRaw = typeof safeArea?.bottom === 'number' ? Math.max(0, height - safeArea.bottom) : 12;

    const topSafePx = capsule ? Math.max(Math.round(safeTopRaw), capsule.top) : Math.max(44, Math.round(safeTopRaw));
    const rightCapsuleWidthPx = capsule ? Math.max(96, Math.ceil(width - capsule.left + 8)) : 104;
    const capsuleBottomClearPx = capsule ? Math.ceil(capsule.bottom + 8) : Math.max(92, topSafePx + 44);
    const bottomSafePx = Math.max(8, Math.round(safeBottomRaw));

    return {
      topSafePx,
      rightCapsuleWidthPx,
      bottomSafePx,
      capsuleBottomClearPx,
      capsuleRect: capsule,
      windowWidth: width,
      windowHeight: height,
      isSimulated: false,
      platform: 'tt',
    };
  }

  // Realistic simulated TikTok Minis top-right capsule geometry on Web Preview
  const w = Math.max(320, Math.round(fallbackW));
  const h = Math.max(560, Math.round(fallbackH));
  const capW = 86;
  const capH = 30;
  const capTop = 10;
  const capRightMargin = 10;
  const simCapsule: CapsuleRect = {
    top: capTop,
    bottom: capTop + capH,
    left: w - capRightMargin - capW,
    right: w - capRightMargin,
    width: capW,
    height: capH,
  };

  return {
    topSafePx: TT_CONFIG.simulateCapsuleOnWeb ? capTop : 8,
    rightCapsuleWidthPx: TT_CONFIG.simulateCapsuleOnWeb ? capW + capRightMargin + 8 : 0,
    bottomSafePx: 8,
    capsuleBottomClearPx: TT_CONFIG.simulateCapsuleOnWeb ? simCapsule.bottom + 8 : 12,
    capsuleRect: TT_CONFIG.simulateCapsuleOnWeb ? simCapsule : null,
    windowWidth: w,
    windowHeight: h,
    isSimulated: true,
    platform: 'web',
  };
}

// =========================================================================
// 2. REAL REWARDED VIDEO AD (IAA ONLY — ZERO ANALYTICS)
// =========================================================================

let adPlaybackActive = false;

function extractErrorMessage(err: unknown): string {
  if (!err) return '';
  if (typeof err === 'string') return err;
  if (typeof err === 'object') {
    const rec = err as { errMsg?: unknown; err_msg?: unknown; message?: unknown; errCode?: unknown; code?: unknown };
    const msg = rec.errMsg ?? rec.err_msg ?? rec.message;
    const code = rec.errCode ?? rec.code;
    if (typeof msg === 'string' && msg.trim()) {
      return code !== undefined ? `${msg.trim()} (${String(code)})` : msg.trim();
    }
    if (code !== undefined) return `code ${String(code)}`;
  }
  return String(err);
}

export function showRewardedAd(
  placement: AdPlacement,
  onReward: () => void,
  onMockStart?: (placement: AdPlacement, done: () => void) => void,
  onStatus?: (status: 'completed' | 'interrupted' | 'error' | 'busy', reason?: string) => void
): void {
  const api = getTTHost();
  if (api && typeof api.createRewardedVideoAd === 'function' && safeCanIUse(api, 'createRewardedVideoAd')) {
    if (adPlaybackActive) {
      onStatus?.('busy', 'busy');
      return;
    }
    adPlaybackActive = true;
    const adUnitId = resolveRewardedAdUnitId(placement);

    let ad: TTRewardedAd | null = null;
    try {
      ad = api.createRewardedVideoAd({ adUnitId });
    } catch (err) {
      adPlaybackActive = false;
      onStatus?.('error', extractErrorMessage(err) || 'create_failed');
      return;
    }
    if (!ad) {
      adPlaybackActive = false;
      onStatus?.('error', 'unavailable');
      return;
    }

    let finished = false;
    let loadTimer: ReturnType<typeof setTimeout> | null = null;
    let playTimer: ReturnType<typeof setTimeout> | null = null;

    const cleanup = () => {
      if (loadTimer) {
        clearTimeout(loadTimer);
        loadTimer = null;
      }
      if (playTimer) {
        clearTimeout(playTimer);
        playTimer = null;
      }
      if (ad) {
        try {
          ad.offClose?.(handleClose);
        } catch {
          // ignore
        }
        try {
          ad.offError?.(handleError);
        } catch {
          // ignore
        }
        try {
          ad.destroy?.();
        } catch {
          // ignore
        }
        ad = null;
      }
      adPlaybackActive = false;
    };

    const handleClose = (res?: { isEnded?: boolean }) => {
      if (finished) return;
      finished = true;
      cleanup();
      if (res && res.isEnded === true) {
        onStatus?.('completed');
        onReward();
      } else {
        onStatus?.('interrupted', 'closed_early');
      }
    };

    const handleError = (err?: unknown) => {
      if (finished) return;
      finished = true;
      cleanup();
      onStatus?.('error', extractErrorMessage(err) || 'load_failed');
    };

    // Register listeners BEFORE triggering load/show (critical TT SDK rule!)
    try {
      ad.onClose?.(handleClose);
      ad.onError?.(handleError);
    } catch (err) {
      handleError(err);
      return;
    }

    loadTimer = setTimeout(() => {
      handleError('timeout');
    }, TT_CONFIG.rewardedAdLoadTimeoutMs);

    const startPlayback = () => {
      if (finished || !ad) return;
      if (loadTimer) {
        clearTimeout(loadTimer);
        loadTimer = null;
      }
      playTimer = setTimeout(() => {
        handleError('play_timeout');
      }, TT_CONFIG.rewardedAdPlayTimeoutMs);
    };

    Promise.resolve()
      .then(() => {
        if (!ad) throw new Error('ad_disposed');
        return ad.show();
      })
      .then(() => {
        startPlayback();
      })
      .catch(() => {
        if (finished || !ad || typeof ad.load !== 'function') {
          handleError('show_failed');
          return;
        }
        ad.load()
          .then(() => {
            if (finished || !ad) return;
            return ad.show();
          })
          .then(() => {
            startPlayback();
          })
          .catch((err) => {
            handleError(err || 'load_failed');
          });
      });
    return;
  }

  // Web Preview fallback
  if (onMockStart) {
    onMockStart(placement, () => {
      onStatus?.('completed');
      onReward();
    });
  } else {
    onStatus?.('completed');
    onReward();
  }
}

// =========================================================================
// 3. ADD TO DESKTOP SHORTCUT (`checkShortcut` / `addShortcut`)
// =========================================================================

function isDesktopLaunchOptions(opts?: TTLaunchOptions | null): boolean {
  if (!opts) return false;
  const fields = [
    String(opts.scene ?? ''),
    String(opts.launch_from ?? ''),
    String(opts.launchFrom ?? ''),
    String(opts.location ?? ''),
    String(opts.refererInfo?.appId ?? ''),
  ].join(' ');
  return /shortcut|desktop/i.test(fields);
}

let webSimulatedDesktopAdded = false;

export async function checkDesktopShortcutStatus(persistedClaimed = false): Promise<DesktopShortcutStatus> {
  const api = getTTHost();
  if (!api) {
    return {
      supported: true,
      exists: persistedClaimed || webSimulatedDesktopAdded,
      canReceiveReward: !persistedClaimed,
      isIOS: false,
    };
  }

  const ios = isIOSHost(api);
  const supported = typeof api.addShortcut === 'function' && safeCanIUse(api, 'addShortcut');
  let exists = persistedClaimed;

  try {
    const launch = api.getLaunchOptionsSync?.();
    if (isDesktopLaunchOptions(launch)) exists = true;
  } catch {
    // ignore
  }

  if (typeof api.checkShortcut === 'function' && safeCanIUse(api, 'checkShortcut')) {
    const checkRes = await callTTAsync<{ status?: { exist?: boolean }; exist?: boolean }>(
      (cb) => api.checkShortcut!(cb),
      6000
    );
    if (checkRes.ok && checkRes.data) {
      const hostExist = Boolean(checkRes.data.status?.exist ?? checkRes.data.exist);
      // iOS quirk: Safari shortcuts cannot be reliably verified by OS; do not overwrite true with false on iOS
      if (hostExist) exists = true;
      else if (!ios) exists = persistedClaimed;
    }
  }

  let canReceiveReward = !persistedClaimed;
  if (typeof api.getShortcutMissionReward === 'function') {
    const missionRes = await callTTAsync<{ canReceiveReward?: boolean }>(
      (cb) => api.getShortcutMissionReward!(cb),
      5000
    );
    if (missionRes.ok && typeof missionRes.data?.canReceiveReward === 'boolean') {
      canReceiveReward = missionRes.data.canReceiveReward && !persistedClaimed;
    }
  }

  return { supported, exists, canReceiveReward, isIOS: ios };
}

export async function requestAddToDesktop(): Promise<ActionResult> {
  const api = getTTHost();
  if (!api) {
    webSimulatedDesktopAdded = true;
    return { ok: true };
  }
  if (typeof api.addShortcut !== 'function' || !safeCanIUse(api, 'addShortcut')) {
    return { ok: false, reason: 'unsupported' };
  }
  const res = await callTTAsync((cb) => api.addShortcut!(cb), TT_CONFIG.shortcutTimeoutMs);
  return { ok: res.ok, cancelled: res.cancelled, reason: res.reason };
}

/** Verified shortcut status query (matches midas-theater `checkShortcut` + iOS quirk). */
export async function checkShortcutStatus(persistedAdded = false): Promise<DesktopShortcutStatus> {
  return checkDesktopShortcutStatus(persistedAdded);
}

/**
 * Clean high-level helper for Settings / Retention UI:
 * Checks existing shortcut first, then invokes `tt.addShortcut` with timeout & `:ok` fallback.
 */
export async function addDesktopShortcut(persistedAdded = false): Promise<ShortcutActionResult> {
  const status = await checkShortcutStatus(persistedAdded);
  if (status.exists) {
    return { ok: true, alreadyAdded: true, message: 'already_added' };
  }
  if (!status.supported) {
    return { ok: false, alreadyAdded: false, reason: 'unsupported', message: 'unsupported' };
  }
  const res = await requestAddToDesktop();
  if (res.ok) {
    return { ok: true, alreadyAdded: false, message: 'added' };
  }
  if (res.cancelled) {
    return { ok: false, alreadyAdded: false, cancelled: true, reason: 'cancelled', message: 'cancelled' };
  }
  return {
    ok: false,
    alreadyAdded: false,
    reason: res.reason ?? 'failed',
    message: res.reason ?? 'failed',
  };
}

export function reportDesktopMissionGranted(): void {
  const api = getTTHost();
  if (!api?.reportMissionRewardGranted) return;
  try {
    api.reportMissionRewardGranted({ missionType: 'shortcut' });
  } catch {
    // ignore
  }
}

// =========================================================================
// 4. ADD TO SIDEBAR & REVISIT (`startEntranceMission` / `checkScene` / `navigateToScene` + `onShow`)
// =========================================================================

let sidebarReturnDetected = false;
let webSimulatedSidebarReturn = false;
const sidebarReturnListeners = new Set<() => void>();
let ttShowHookInstalled = false;

function notifySidebarReturnListeners(): void {
  sidebarReturnListeners.forEach((cb) => {
    try {
      cb();
    } catch {
      // Listener errors must not disrupt lifecycle handling.
    }
  });
}

function markSidebarReturnDetected(): void {
  const wasDetected = sidebarReturnDetected;
  sidebarReturnDetected = true;
  if (!wasDetected) {
    notifySidebarReturnListeners();
  }
}

export function isSidebarLaunchOptions(opts?: TTLaunchOptions | null): boolean {
  if (!opts) return false;
  const location = String(opts.location ?? '').toLowerCase();
  const scene = String(opts.scene ?? '').toLowerCase();
  const launchFrom = String(opts.launch_from ?? opts.launchFrom ?? '').toLowerCase();
  return (
    scene === 'center' ||
    scene === 'sidebar' ||
    scene === 'profile_sidebar' ||
    scene.includes('sidebar') ||
    scene.includes('revisit') ||
    location === 'center' ||
    location === 'sidebar_card' ||
    location.includes('sidebar') ||
    launchFrom === 'center' ||
    launchFrom === 'sidebar' ||
    launchFrom === 'profile_sidebar' ||
    (launchFrom === 'homepage' && (location.includes('card') || location.includes('sidebar')))
  );
}

async function querySidebarRewardEligibility(api: TTHostApi): Promise<boolean> {
  if (typeof api.getRevisitMissionReward === 'function') {
    const revisitRes = await callTTAsync<{ canReceiveReward?: boolean; eligible?: boolean }>(
      (cb) => api.getRevisitMissionReward!(cb),
      5000
    );
    if (revisitRes.ok && Boolean(revisitRes.data?.canReceiveReward ?? revisitRes.data?.eligible)) {
      markSidebarReturnDetected();
      return true;
    }
  }

  if (typeof api.getEntranceMissionReward === 'function') {
    const rewardRes = await callTTAsync<{ canReceiveReward?: boolean }>(
      (cb) => api.getEntranceMissionReward!(cb),
      5000
    );
    if (rewardRes.ok && rewardRes.data?.canReceiveReward === true) {
      markSidebarReturnDetected();
      return true;
    }
  }

  return sidebarReturnDetected;
}

/**
 * Subscribe to TikTok Sidebar return events (`scene === 'center'` / `getRevisitMissionReward` /
 * `getEntranceMissionReward` / Douyin `sidebar_card`).
 * Ensures the host `onShow` listener is bound even if called before `initTikTokLifecycleListeners`.
 */
export function onSidebarReturn(cb: () => void): () => void {
  sidebarReturnListeners.add(cb);
  ensureSidebarShowHook();
  if (hasReturnedFromSidebar()) {
    try {
      cb();
    } catch {
      // ignore
    }
  }
  return () => {
    sidebarReturnListeners.delete(cb);
  };
}

function ensureSidebarShowHook(): void {
  if (ttShowHookInstalled) return;
  const api = getTTHost();
  if (!api) return;
  ttShowHookInstalled = true;
  try {
    const launch = api.getLaunchOptionsSync?.();
    const enter = api.getEnterOptionsSync?.();
    if (isSidebarLaunchOptions(launch) || isSidebarLaunchOptions(enter)) {
      sidebarReturnDetected = true;
    }
  } catch {
    // ignore
  }
  if (typeof api.onShow === 'function') {
    try {
      api.onShow((opts?: TTLaunchOptions) => {
        let enterOpts: TTLaunchOptions | undefined;
        try {
          enterOpts = api.getEnterOptionsSync?.();
        } catch {
          // ignore
        }
        if (isSidebarLaunchOptions(opts) || isSidebarLaunchOptions(enterOpts)) {
          markSidebarReturnDetected();
        } else {
          void querySidebarRewardEligibility(api);
        }
      });
    } catch {
      // ignore
    }
  }
}

export function hasReturnedFromSidebar(): boolean {
  return sidebarReturnDetected || webSimulatedSidebarReturn;
}

export function simulateWebSidebarReturn(flag = true): void {
  if (!isTikTokMinisRuntime()) {
    webSimulatedSidebarReturn = flag;
  }
}

export async function checkSidebarSupportAndStatus(): Promise<SidebarStatus> {
  const api = getTTHost();
  if (!api) {
    return {
      supported: true,
      launchedFromSidebar: webSimulatedSidebarReturn,
      canReceiveReward: webSimulatedSidebarReturn,
    };
  }

  ensureSidebarShowHook();

  try {
    const launch = api.getLaunchOptionsSync?.();
    const enter = api.getEnterOptionsSync?.();
    if (isSidebarLaunchOptions(launch) || isSidebarLaunchOptions(enter)) {
      markSidebarReturnDetected();
    }
  } catch {
    // ignore
  }

  let supported =
    (typeof api.startEntranceMission === 'function' && safeCanIUse(api, 'startEntranceMission')) ||
    (typeof api.navigateToScene === 'function' && safeCanIUse(api, 'navigateToScene'));

  if (typeof api.checkScene === 'function' && safeCanIUse(api, 'checkScene')) {
    const sceneRes = await callTTAsync<{ isExist?: boolean }>(
      (cb) => api.checkScene!({ scene: 'sidebar', ...cb }),
      5000
    );
    if (sceneRes.ok && typeof sceneRes.data?.isExist === 'boolean') {
      supported = supported || sceneRes.data.isExist;
    }
  }

  const canReceiveReward = await querySidebarRewardEligibility(api);

  return {
    supported,
    launchedFromSidebar: sidebarReturnDetected,
    canReceiveReward,
  };
}

/**
 * Navigates player to TikTok Sidebar entrance.
 * Prefers `startEntranceMission` (required by TT static codeCheck!), falling back to `navigateToScene({ scene: 'sidebar' })`.
 */
export async function navigateToSidebarEntrance(): Promise<ActionResult> {
  const api = getTTHost();
  if (!api) {
    webSimulatedSidebarReturn = true;
    notifySidebarReturnListeners();
    return { ok: true };
  }

  if (typeof api.startEntranceMission === 'function' && safeCanIUse(api, 'startEntranceMission')) {
    const res = await callTTAsync((cb) => api.startEntranceMission!(cb), 12000);
    if (res.ok || res.cancelled) {
      return { ok: res.ok, cancelled: res.cancelled, reason: res.reason };
    }
  }

  if (typeof api.navigateToScene === 'function' && safeCanIUse(api, 'navigateToScene')) {
    const res = await callTTAsync((cb) => api.navigateToScene!({ scene: 'sidebar', ...cb }), 12000);
    return { ok: res.ok, cancelled: res.cancelled, reason: res.reason };
  }

  return { ok: false, reason: 'unsupported' };
}

/** Verified Sidebar support + launch/mission eligibility check. */
export async function checkSidebarStatus(): Promise<SidebarStatus> {
  return checkSidebarSupportAndStatus();
}

let sidebarNavInFlight = false;

/**
 * Clean high-level helper for Settings / Retention UI:
 * Launches TikTok Sidebar entrance via `startEntranceMission` (preferred) or `navigateToScene({ scene: 'sidebar' })`.
 */
export async function openSidebarMission(): Promise<SidebarMissionResult> {
  const api = getTTHost();
  if (!api) {
    webSimulatedSidebarReturn = true;
    notifySidebarReturnListeners();
    return {
      ok: true,
      returnedFromSidebar: true,
      api: 'web',
      message: 'opened',
    };
  }

  if (sidebarNavInFlight) {
    return {
      ok: false,
      returnedFromSidebar: hasReturnedFromSidebar(),
      api: null,
      reason: 'in_flight',
      message: 'in_flight',
    };
  }

  ensureSidebarShowHook();
  sidebarNavInFlight = true;
  try {
    if (typeof api.startEntranceMission === 'function' && safeCanIUse(api, 'startEntranceMission')) {
      const res = await callTTAsync((cb) => api.startEntranceMission!(cb), 12000);
      if (res.ok || res.cancelled) {
        return {
          ok: res.ok,
          returnedFromSidebar: hasReturnedFromSidebar(),
          cancelled: res.cancelled,
          api: 'startEntranceMission',
          reason: res.reason,
          message: res.ok ? 'opened' : res.cancelled ? 'cancelled' : res.reason ?? 'failed',
        };
      }
    }

    if (typeof api.navigateToScene === 'function' && safeCanIUse(api, 'navigateToScene')) {
      const res = await callTTAsync((cb) => api.navigateToScene!({ scene: 'sidebar', ...cb }), 12000);
      return {
        ok: res.ok,
        returnedFromSidebar: hasReturnedFromSidebar(),
        cancelled: res.cancelled,
        api: 'navigateToScene',
        reason: res.reason,
        message: res.ok ? 'opened' : res.cancelled ? 'cancelled' : res.reason ?? 'failed',
      };
    }

    return {
      ok: false,
      returnedFromSidebar: hasReturnedFromSidebar(),
      api: null,
      reason: 'unsupported',
      message: 'unsupported',
    };
  } finally {
    sidebarNavInFlight = false;
  }
}

export function reportSidebarMissionGranted(): void {
  const api = getTTHost();
  if (!api?.reportMissionRewardGranted) return;
  try {
    api.reportMissionRewardGranted({
      missionType: 'entrance',
      success: () => {},
      fail: () => {},
    });
  } catch {
    // ignore
  }
}

export function initTikTokLifecycleListeners(onSidebarReturnCb?: () => void): () => void {
  signalFirstFrameReady();
  ensureSidebarShowHook();
  if (onSidebarReturnCb) {
    return onSidebarReturn(onSidebarReturnCb);
  }
  return () => {};
}

// =========================================================================
// 5. LOCAL CALENDAR DATE HELPERS FOR DAY-2 & DAILY SIDEBAR REWARDS
// =========================================================================

export function getLocalDateKey(now = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getTodayDateKey(now = new Date()): string {
  return getLocalDateKey(now);
}

export interface DailyPerkGuideSettingsSlice {
  desktopAdded: boolean;
  desktopClaimed: boolean;
  desktopClicked: boolean;
  sidebarClicked: boolean;
  sidebarClaimedDate: string;
  sidebarRewardedDate: string | null;
  lastPerkGuideDate: string | null;
}

/**
 * Resolves whether the daily first-launch spotlight gesture guide should point at
 * `'desktop'`, `'sidebar'`, or `null`:
 *  - Fires at most ONCE per calendar day (`lastPerkGuideDate === today` -> `null`).
 *  - Desktop:
 *      * Android: calls `checkShortcutStatus()`. If `exists === true`, marks desktop done
 *        and falls through to Sidebar; if `exists === false && !desktopClicked`, returns `'desktop'`.
 *      * iOS & Web fallback: relies strictly on `!desktopClicked` (iOS cannot reliably detect
 *        desktop shortcuts; clicking once marks it permanently complete).
 *  - Sidebar:
 *      * If `!sidebarClicked && sidebarRewardedDate !== today`, returns `'sidebar'`;
 *        clicking once prevents repeat prompts.
 */
export async function resolveDailyPerkGuideTarget(
  settings: DailyPerkGuideSettingsSlice
): Promise<'desktop' | 'sidebar' | null> {
  const today = getTodayDateKey();
  if (settings.lastPerkGuideDate === today) {
    return null;
  }

  const host = getHostPlatform();
  const deskAlreadyDone = Boolean(settings.desktopAdded || settings.desktopClaimed);

  if (!deskAlreadyDone && !settings.desktopClicked) {
    if (host === 'android') {
      const status = await checkShortcutStatus(false);
      if (status.exists) {
        settings.desktopAdded = true;
        settings.desktopClicked = true;
      } else {
        return 'desktop';
      }
    } else {
      return 'desktop';
    }
  }

  const sideRewardedToday =
    settings.sidebarRewardedDate === today || settings.sidebarClaimedDate === today;
  if (!settings.sidebarClicked && !sideRewardedToday) {
    return 'sidebar';
  }

  return null;
}

export function diffCalendarDays(fromDateKey: string, toDateKey: string): number {
  const parse = (k: string): number | null => {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(k);
    if (!m) return null;
    return Math.floor(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])) / 86_400_000);
  };
  const a = parse(fromDateKey);
  const b = parse(toDateKey);
  if (a === null || b === null) return 0;
  return b - a;
}
