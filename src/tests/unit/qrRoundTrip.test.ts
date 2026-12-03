import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  drawColoredQrToCanvas,
  drawQrToCanvas,
  drawShareCard,
  generateBlocks,
  generateQrMatrix,
  PRESET_LIST,
} from '@/features/building-qr';
import {
  decodeCanvas,
  installNullCanvas,
  installRasterCanvas,
  pixelAt,
} from '../helpers/rasterCanvas';

/** Scan-safety round trip: what we draw must decode back to exactly what was typed. */

const LONG_URL =
  'https://example.com/landing/spring-event?utm_source=newsletter&utm_medium=email' +
  '&utm_campaign=2026-spring&ref=' +
  'a'.repeat(140);

const INPUTS: Record<string, string> = {
  'short URL': 'https://building-qr.vercel.app',
  'long URL (v10+)': LONG_URL,
  Korean: '안녕하세요, 빌딩 QR 입니다 https://예시.한국/경로?검색=도시',
  emoji: 'https://example.com/🏙️🌃?city=🌆&mood=✨',
};

function drawBw(input: string) {
  const matrix = generateQrMatrix(input);
  const canvas = document.createElement('canvas');
  drawQrToCanvas(canvas, matrix, { moduleSize: 4 });
  return canvas;
}

describe('QR round trip (draw → decode)', () => {
  beforeEach(installRasterCanvas);
  afterEach(() => vi.restoreAllMocks());

  for (const [name, input] of Object.entries(INPUTS)) {
    it(`black & white export decodes back: ${name}`, () => {
      expect(decodeCanvas(drawBw(input))).toBe(input);
    });

    it(`colored export decodes back for every preset: ${name}`, () => {
      const matrix = generateQrMatrix(input);
      for (const preset of PRESET_LIST) {
        const scene = generateBlocks(matrix, { presetId: preset.id });
        const canvas = document.createElement('canvas');
        drawColoredQrToCanvas(canvas, matrix, scene, { moduleSize: 4 });
        expect(decodeCanvas(canvas), preset.id).toBe(input);
      }
    });
  }

  it('transparent export keeps the quiet zone clear and still decodes on white', () => {
    const matrix = generateQrMatrix(INPUTS['short URL']);
    const canvas = document.createElement('canvas');
    const layout = drawQrToCanvas(canvas, matrix, { moduleSize: 4, transparent: true });
    // Every quiet-zone pixel row above the symbol is fully transparent.
    for (let x = 0; x < layout.pixels; x += 1) {
      expect(pixelAt(canvas, x, layout.quietZone * 4 - 1)[3]).toBe(0);
    }
    expect(decodeCanvas(canvas)).toBe(INPUTS['short URL']);
  });

  it('encodes the trimmed text so a pasted link with spaces still opens as a link', () => {
    expect(decodeCanvas(drawBw('  https://building-qr.vercel.app \t'))).toBe(
      'https://building-qr.vercel.app',
    );
  });

  it('colored export stays complete when the block scene is truncated', () => {
    // ~600 chars → a symbol larger than MAX_BLOCKS, so generateBlocks truncates.
    const input = `https://example.com/?q=${'x'.repeat(580)}`;
    const matrix = generateQrMatrix(input);
    const scene = generateBlocks(matrix);
    expect(scene.truncated).toBe(true);
    const canvas = document.createElement('canvas');
    drawColoredQrToCanvas(canvas, matrix, scene, { moduleSize: 3 });
    expect(decodeCanvas(canvas)).toBe(input);
  });

  it('refuses a block scene built from a different matrix', () => {
    const matrix = generateQrMatrix('HI');
    const other = generateBlocks(generateQrMatrix(LONG_URL));
    expect(() => drawColoredQrToCanvas(document.createElement('canvas'), matrix, other)).toThrow(
      /does not match/,
    );
  });
});

describe('export without a 2D context', () => {
  beforeEach(installNullCanvas);
  afterEach(() => vi.restoreAllMocks());

  it('throws instead of returning a blank canvas', () => {
    const matrix = generateQrMatrix('https://building-qr.vercel.app');
    const canvas = document.createElement('canvas');
    expect(() => drawQrToCanvas(canvas, matrix)).toThrow(/context unavailable/);
    expect(() => drawColoredQrToCanvas(canvas, matrix, generateBlocks(matrix))).toThrow(
      /context unavailable/,
    );
    expect(() => drawShareCard(canvas, canvas, { kind: 'qr' })).toThrow(/context unavailable/);
  });
});
