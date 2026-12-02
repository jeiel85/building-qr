import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { generateQrMatrix } from '@/features/building-qr/qr';
import { generateBlocks, getPalette } from '@/features/building-qr/art';
import { createInstancedBlocks } from '@/features/building-qr/render/createInstancedBlocks';

/** sRGB 0..255 of instance `i` after the morph has been applied. */
function srgbAt(mesh: THREE.InstancedMesh, i: number): [number, number, number] {
  const c = new THREE.Color();
  mesh.getColorAt(i, c);
  const out = { r: 0, g: 0, b: 0 };
  c.getRGB(out, THREE.SRGBColorSpace);
  return [out.r * 255, out.g * 255, out.b * 255];
}

describe('createInstancedBlocks 2D scan colors', () => {
  const matrix = generateQrMatrix('https://example.com');
  const scene = generateBlocks(matrix, { presetId: 'mono-noir' });
  const city = createInstancedBlocks(scene);
  city.apply(1); // fully flat scan view

  it('darkens dark modules in sRGB like the colored PNG export (55% toward black)', () => {
    // mono-noir finder towers are a very light #e2e8f0 → rgb(102,104,108) in the export
    const finder = scene.blocks.findIndex((b) => b.type === 'finderTower');
    const [r, g, b] = srgbAt(city.mesh, finder);
    expect(r).toBeCloseTo(0xe2 * 0.45, 0);
    expect(g).toBeCloseTo(0xe8 * 0.45, 0);
    expect(b).toBeCloseTo(0xf0 * 0.45, 0);
  });

  it('turns light (street) modules into the palette scan-light color', () => {
    const ground = scene.blocks.findIndex((b) => b.type === 'ground');
    const expected = new THREE.Color(getPalette(scene.paletteId).scanLight);
    const actual = new THREE.Color();
    city.mesh.getColorAt(ground, actual);
    expect(actual.equals(expected)).toBe(true);
  });
});
