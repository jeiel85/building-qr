import { colorsForType, getPalette, type BlockScene } from '../art';
import { DEFAULT_QUIET_ZONE, type QrMatrix } from '../qr';
import { qrLayout, require2dContext, type Qr2dOptions, type QrLayout } from './renderQrToCanvas';

/** Darken a #rrggbb color toward black by `amount` (0..1). */
function darken(hex: string, amount: number): string {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.round(((n >> 16) & 255) * (1 - amount));
  const g = Math.round(((n >> 8) & 255) * (1 - amount));
  const b = Math.round((n & 255) * (1 - amount));
  return `rgb(${r},${g},${b})`;
}

const SCAN_DARKEN = 0.55;

/**
 * Colored export: a white background with each dark QR module drawn in a
 * darkened version of its building/ground hue. Keeps the color identity while
 * giving standard dark-on-light contrast so it scans reliably.
 *
 * The modules come from the QR matrix, not from the block scene: the scene is
 * capped at MAX_BLOCKS and is `truncated` for large symbols, and drawing only
 * its blocks would drop the bottom rows and export an unscannable code. Dark
 * modules without a block fall back to the palette's scan-dark color.
 */
export function drawColoredQrToCanvas(
  canvas: HTMLCanvasElement,
  matrix: QrMatrix,
  scene: BlockScene,
  options: Qr2dOptions = {},
): QrLayout {
  if (scene.size !== matrix.size) {
    throw new Error(`Block scene (${scene.size}) does not match the QR matrix (${matrix.size})`);
  }
  const moduleSize = options.moduleSize ?? 8;
  const quietZone = options.quietZone ?? matrix.quietZone ?? DEFAULT_QUIET_ZONE;
  const palette = getPalette(scene.paletteId);

  const layout = qrLayout(matrix.size, quietZone, moduleSize);
  canvas.width = layout.pixels;
  canvas.height = layout.pixels;

  const ctx = require2dContext(canvas);

  if (options.transparent) {
    ctx.clearRect(0, 0, layout.pixels, layout.pixels);
  } else {
    ctx.fillStyle = palette.scanLight; // white background = light modules + quiet zone
    ctx.fillRect(0, 0, layout.pixels, layout.pixels);
  }

  const colorAt = new Map<number, string>();
  for (const block of scene.blocks) {
    // Light (street) modules stay as the white background.
    if (block.type === 'ground') continue;
    const variants = colorsForType(palette, block.type);
    const base = variants[block.colorVariant] ?? variants[0];
    if (base) colorAt.set(block.z * matrix.size + block.x, darken(base, SCAN_DARKEN));
  }

  for (let row = 0; row < matrix.size; row += 1) {
    for (let col = 0; col < matrix.size; col += 1) {
      if (!matrix.modules[row][col]) continue;
      ctx.fillStyle = colorAt.get(row * matrix.size + col) ?? palette.scanDark;
      ctx.fillRect(
        (col + quietZone) * moduleSize,
        (row + quietZone) * moduleSize,
        moduleSize,
        moduleSize,
      );
    }
  }
  return layout;
}

export function coloredQrToPngBlob(
  matrix: QrMatrix,
  scene: BlockScene,
  options: Qr2dOptions = {},
): Promise<Blob> {
  return new Promise((resolve, reject) => {
    const canvas = document.createElement('canvas');
    drawColoredQrToCanvas(canvas, matrix, scene, options);
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error('PNG 생성에 실패했습니다.'));
    }, 'image/png');
  });
}
