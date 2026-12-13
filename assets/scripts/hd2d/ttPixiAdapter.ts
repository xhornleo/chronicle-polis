import '@pixi/mixin-get-child-by-name';
import {
  ALPHA_MODES,
  BaseImageResource,
  BaseTexture,
  BLEND_MODES,
  CanvasResource,
  ENV,
  GLTexture,
  MIPMAP_MODES,
  Renderer,
  SCALE_MODES,
  settings,
  Texture,
  TextureGCSystem,
  VERSION,
  WRAP_MODES,
  type IRendererOptions,
} from '@pixi/core';
import { Container } from '@pixi/display';
import { Graphics } from '@pixi/graphics';
import { Sprite } from '@pixi/sprite';

/**
 * Tree-shaken PixiJS v7 WebGL Runtime for Chronicle Polis HD-2D Web Edition.
 * Imports strictly the 4 core Pixi packages actually used (Container, Sprite, Graphics, Renderer),
 * omitting 24+ unused Pixi bundles (Text, Mesh, Spritesheet, CompressedTextures, Events, etc.).
 */

export const PIXI = {
  ALPHA_MODES,
  BaseImageResource,
  BaseTexture,
  BLEND_MODES,
  CanvasResource,
  Container,
  ENV,
  GLTexture,
  Graphics,
  MIPMAP_MODES,
  Renderer,
  SCALE_MODES,
  settings,
  Sprite,
  Texture,
  TextureGCSystem,
  VERSION,
  WRAP_MODES,
};

export namespace PIXI {
  export type BaseTexture = InstanceType<typeof import('@pixi/core').BaseTexture>;
  export type Texture = InstanceType<typeof import('@pixi/core').Texture>;
  export type Renderer = InstanceType<typeof import('@pixi/core').Renderer>;
  export type GLTexture = InstanceType<typeof import('@pixi/core').GLTexture>;
  export type Container = InstanceType<typeof import('@pixi/display').Container>;
  export type Sprite = InstanceType<typeof import('@pixi/sprite').Sprite>;
  export type Graphics = InstanceType<typeof import('@pixi/graphics').Graphics>;
  export type ImageSource = import('@pixi/core').ImageSource;
  export type IRendererOptions = import('@pixi/core').IRendererOptions;
}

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

function readViewport(canvas?: HTMLCanvasElement): PixiViewportMetrics {
  let logicalW = 390;
  let logicalH = 844;
  if (canvas) {
    const r = canvas.getBoundingClientRect();
    if (r.width >= 200 && r.height >= 300) {
      logicalW = Math.round(r.width);
      logicalH = Math.round(r.height);
    } else if (canvas.clientWidth >= 200 && canvas.clientHeight >= 300) {
      logicalW = Math.round(canvas.clientWidth);
      logicalH = Math.round(canvas.clientHeight);
    }
  } else if (typeof window !== 'undefined') {
    logicalW = Math.max(280, Math.round(window.innerWidth || 390));
    logicalH = Math.max(480, Math.round(window.innerHeight || 844));
  }
  const rawDpr = typeof window !== 'undefined' ? window.devicePixelRatio || 2 : 2;
  return { logicalW, logicalH, dpr: Math.max(1, Math.min(rawDpr, 2)) };
}

function resolveCanvas(id?: string): HTMLCanvasElement {
  const cleanId = id?.replace(/^#/, '') || 'hd2d-canvas';
  const existing = document.getElementById(cleanId);
  if (existing && existing.tagName === 'CANVAS') {
    const c = existing as HTMLCanvasElement;
    c.style.display = 'block';
    c.style.touchAction = 'none';
    return c;
  }
  const c = document.createElement('canvas');
  c.id = cleanId;
  c.style.cssText = 'width:100%;height:100%;display:block;touch-action:none;';
  (existing ?? document.body).appendChild(c);
  return c;
}

export function initPixiRuntime(containerOrCanvasId?: string): PixiRuntimeHandle {
  settings.CREATE_IMAGE_BITMAP = false;
  settings.PREFER_ENV = ENV.WEBGL;
  BaseTexture.defaultOptions.wrapMode = WRAP_MODES.CLAMP;
  BaseTexture.defaultOptions.mipmap = MIPMAP_MODES.OFF;
  BaseTexture.defaultOptions.anisotropicLevel = 0;

  const canvas = resolveCanvas(containerOrCanvasId);
  const metrics = readViewport(canvas);
  const opts: Partial<IRendererOptions> = {
    view: canvas,
    width: metrics.logicalW,
    height: metrics.logicalH,
    resolution: metrics.dpr,
    autoDensity: true,
    antialias: false,
    backgroundColor: 0x0b0e18,
    backgroundAlpha: 1,
    preserveDrawingBuffer: false,
    powerPreference: 'high-performance',
  };

  let renderer: Renderer;
  try {
    renderer = new Renderer(opts);
  } catch (err) {
    settings.PREFER_ENV = ENV.WEBGL_LEGACY;
    try {
      renderer = new Renderer({ ...opts, powerPreference: 'default' });
    } catch {
      throw err;
    }
  }

  const stage = new Container();
  stage.name = 'hd2dRootStage';
  let destroyed = false;

  const runtime: PixiRuntimeHandle = {
    renderer,
    stage,
    canvas,
    logicalW: metrics.logicalW,
    logicalH: metrics.logicalH,
    dpr: metrics.dpr,
    isTikTok: false,
    preserveDrawingBuffer: false,
    pixiVersion: VERSION,
    resize(): PixiViewportMetrics {
      if (destroyed) return { logicalW: runtime.logicalW, logicalH: runtime.logicalH, dpr: runtime.dpr };
      const next = readViewport(canvas);
      runtime.logicalW = next.logicalW;
      runtime.logicalH = next.logicalH;
      runtime.dpr = next.dpr;
      if (renderer.resolution !== next.dpr) renderer.resolution = next.dpr;
      renderer.resize(next.logicalW, next.logicalH);
      return next;
    },
    destroy(): void {
      if (destroyed) return;
      destroyed = true;
      try { stage.destroy({ children: true }); } catch { /* ignore */ }
      try { renderer.destroy(false); } catch { /* ignore */ }
    },
  };
  return runtime;
}
