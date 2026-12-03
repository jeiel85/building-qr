import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { drawColoredQrToCanvas, generateBlocks, generateQrMatrix } from '@/features/building-qr';
import { installRasterCanvas } from '../helpers/rasterCanvas';

describe('drawColoredQrToCanvas', () => {
  beforeEach(installRasterCanvas);
  afterEach(() => vi.restoreAllMocks());

  it('sizes the canvas to the quiet-zone grid', () => {
    const matrix = generateQrMatrix('https://building-qr.vercel.app');
    const scene = generateBlocks(matrix);
    const canvas = document.createElement('canvas');
    const layout = drawColoredQrToCanvas(canvas, matrix, scene, { moduleSize: 8 });
    expect(layout.modules).toBe(scene.size + 8); // quiet zone 4 each side
    expect(layout.pixels).toBe(layout.modules * 8);
    expect(canvas.width).toBe(layout.pixels);
  });
});
