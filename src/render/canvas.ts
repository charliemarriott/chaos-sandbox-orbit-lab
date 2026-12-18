import type { Vec2 } from '../sim/types';

export interface Viewport {
  width: number;
  height: number;
  dpr: number;
  scale: number;
}

export interface CameraState {
  panX: number;
  panY: number;
  zoom: number;
  followBodyId: number | null;
}

export class CanvasManager {
  public readonly canvas: HTMLCanvasElement;
  public readonly ctx: CanvasRenderingContext2D;
  public viewport: Viewport;
  public camera: CameraState = {
    panX: 0,
    panY: 0,
    zoom: 1,
    followBodyId: null,
  };
  private resizeObserver: ResizeObserver;

  constructor(canvas: HTMLCanvasElement, onResize?: (vp: Viewport) => void) {
    this.canvas = canvas;
    const context = canvas.getContext('2d', { alpha: false });
    if (!context) {
      throw new Error('Could not initialize 2D canvas context');
    }
    this.ctx = context;
    this.viewport = this.measure();
    this.applySize();

    this.resizeObserver = new ResizeObserver(() => {
      this.viewport = this.measure();
      this.applySize();
      onResize?.(this.viewport);
    });
    this.resizeObserver.observe(canvas);
  }

  private measure(): Viewport {
    const rect = this.canvas.getBoundingClientRect();
    const width = Math.max(1, rect.width || window.innerWidth);
    const height = Math.max(1, rect.height || window.innerHeight);
    const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    const minDim = Math.min(width, height);
    const scale = minDim < 580 ? Math.max(0.56, minDim / 580) : 1;
    return { width, height, dpr, scale };
  }

  private applySize(): void {
    const { width, height, dpr } = this.viewport;
    this.canvas.width = Math.round(width * dpr);
    this.canvas.height = Math.round(height * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  public getEffectiveScale(): number {
    return this.viewport.scale * this.camera.zoom;
  }

  public getWorldHalfExtents(): { halfW: number; halfH: number } {
    const eff = this.viewport.scale;
    return {
      halfW: (this.viewport.width / 2) / eff,
      halfH: (this.viewport.height / 2) / eff,
    };
  }

  public resetCamera(): void {
    this.camera.panX = 0;
    this.camera.panY = 0;
    this.camera.zoom = 1;
    this.camera.followBodyId = null;
  }

  public zoomBy(factor: number, clientX?: number, clientY?: number): void {
    const prevZoom = this.camera.zoom;
    const nextZoom = Math.max(0.28, Math.min(4.0, prevZoom * factor));
    if (clientX !== undefined && clientY !== undefined && this.camera.followBodyId === null) {
      const worldBefore = this.screenToWorld(clientX, clientY);
      this.camera.zoom = nextZoom;
      const worldAfter = this.screenToWorld(clientX, clientY);
      this.camera.panX += worldAfter.x - worldBefore.x;
      this.camera.panY += worldAfter.y - worldBefore.y;
    } else {
      this.camera.zoom = nextZoom;
    }
  }

  public screenToWorld(clientX: number, clientY: number): Vec2 {
    const rect = this.canvas.getBoundingClientRect();
    const sx = clientX - rect.left;
    const sy = clientY - rect.top;
    const eff = this.getEffectiveScale();
    return {
      x: (sx - this.viewport.width / 2) / eff - this.camera.panX,
      y: (sy - this.viewport.height / 2) / eff - this.camera.panY,
    };
  }

  public worldToScreen(wx: number, wy: number): Vec2 {
    const eff = this.getEffectiveScale();
    return {
      x: this.viewport.width / 2 + (wx + this.camera.panX) * eff,
      y: this.viewport.height / 2 + (wy + this.camera.panY) * eff,
    };
  }

  public destroy(): void {
    this.resizeObserver.disconnect();
  }
}
