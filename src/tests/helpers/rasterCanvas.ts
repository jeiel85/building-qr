import { vi } from 'vitest';
import jsQR from 'jsqr';

/**
 * jsdom has no canvas implementation (getContext returns null). This installs a
 * tiny software 2D context that supports what the QR renderers use — solid
 * fillStyle (#rrggbb / rgb()), fillRect, clearRect — and rasterizes into an RGBA
 * buffer so tests can decode the drawn QR with a real decoder.
 */
interface Raster {
  width: number;
  height: number;
  data: Uint8ClampedArray;
}

const rasters = new WeakMap<HTMLCanvasElement, Raster>();

function parseColor(style: string): [number, number, number] {
  const hex = /^#([0-9a-f]{6})$/i.exec(style);
  if (hex) {
    const n = parseInt(hex[1], 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  const rgb = /^rgb\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*\)$/i.exec(style);
  if (rgb) return [Number(rgb[1]), Number(rgb[2]), Number(rgb[3])];
  throw new Error(`rasterCanvas: unsupported fillStyle ${style}`);
}

function rasterFor(canvas: HTMLCanvasElement): Raster {
  let r = rasters.get(canvas);
  if (!r || r.width !== canvas.width || r.height !== canvas.height) {
    r = {
      width: canvas.width,
      height: canvas.height,
      data: new Uint8ClampedArray(canvas.width * canvas.height * 4),
    };
    rasters.set(canvas, r);
  }
  return r;
}

function fill(
  canvas: HTMLCanvasElement,
  x: number,
  y: number,
  w: number,
  h: number,
  rgba: number[],
) {
  const r = rasterFor(canvas);
  const x0 = Math.max(0, Math.round(x));
  const y0 = Math.max(0, Math.round(y));
  const x1 = Math.min(r.width, Math.round(x + w));
  const y1 = Math.min(r.height, Math.round(y + h));
  for (let py = y0; py < y1; py += 1) {
    for (let px = x0; px < x1; px += 1) {
      r.data.set(rgba, (py * r.width + px) * 4);
    }
  }
}

function makeContext(canvas: HTMLCanvasElement) {
  let fillStyle = '#000000';
  return {
    canvas,
    get fillStyle() {
      return fillStyle;
    },
    set fillStyle(v: string) {
      fillStyle = v;
    },
    fillRect(x: number, y: number, w: number, h: number) {
      fill(canvas, x, y, w, h, [...parseColor(fillStyle), 255]);
    },
    clearRect(x: number, y: number, w: number, h: number) {
      fill(canvas, x, y, w, h, [0, 0, 0, 0]);
    },
  } as unknown as CanvasRenderingContext2D;
}

/** Make `canvas.getContext('2d')` return the software context. Restore with vi.restoreAllMocks(). */
export function installRasterCanvas(): void {
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(function (
    this: HTMLCanvasElement,
    kind: string,
  ) {
    return kind === '2d' ? makeContext(this) : null;
  } as unknown as HTMLCanvasElement['getContext']);
}

/** Make `getContext` return null, as browsers do for a canvas too large for the device. */
export function installNullCanvas(): void {
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
}

/** Pixel `[r,g,b,a]` at (x, y) of a canvas drawn through the software context. */
export function pixelAt(canvas: HTMLCanvasElement, x: number, y: number): number[] {
  const r = rasterFor(canvas);
  return Array.from(r.data.slice((y * r.width + x) * 4, (y * r.width + x) * 4 + 4));
}

/**
 * Decode the QR drawn on `canvas`. Transparent pixels are composited onto white
 * first (how a transparent PNG looks on a light page). Returns null if unreadable.
 */
export function decodeCanvas(canvas: HTMLCanvasElement): string | null {
  const r = rasterFor(canvas);
  const flat = new Uint8ClampedArray(r.data.length);
  for (let i = 0; i < r.data.length; i += 4) {
    const a = r.data[i + 3] / 255;
    for (let c = 0; c < 3; c += 1) flat[i + c] = Math.round(r.data[i + c] * a + 255 * (1 - a));
    flat[i + 3] = 255;
  }
  const result = jsQR(flat, r.width, r.height, { inversionAttempts: 'dontInvert' });
  return result ? result.data : null;
}
