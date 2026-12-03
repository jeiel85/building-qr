import { describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { generateQrMatrix } from '@/features/building-qr/qr';
import { generateBlocks } from '@/features/building-qr/art';
import { RenderViewport } from '@/features/building-qr/components/RenderViewport';

vi.mock('@/platform', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/platform')>()),
  isWebGLAvailable: () => true,
}));

// A renderer that starts fine (WebGL path), without touching Three.js.
vi.mock('@/features/building-qr/render/CityRenderer', () => ({
  CityRenderer: class {
    setScene() {}
    setViewMode() {}
    dispose() {}
    capture() {
      return Promise.resolve(new Blob());
    }
  },
}));

describe('<RenderViewport /> scan view of a large QR', () => {
  it('shows the full 2D matrix when the block scene is truncated', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {}); // jsdom has no 2D canvas
    const matrix = generateQrMatrix(`https://example.com/?q=${'x'.repeat(580)}`);
    const blockScene = generateBlocks(matrix);
    expect(blockScene.truncated).toBe(true);

    const { rerender } = render(
      <RenderViewport blockScene={blockScene} matrix={matrix} viewMode="art3d" />,
    );
    await waitFor(() => expect(screen.queryByText('3D 준비 중…')).not.toBeInTheDocument());
    expect(screen.queryByTestId('scan-overlay')).not.toBeInTheDocument();

    rerender(<RenderViewport blockScene={blockScene} matrix={matrix} viewMode="scan2d" />);
    expect(screen.getByTestId('scan-overlay')).toBeInTheDocument();
    vi.restoreAllMocks();
  });

  it('keeps the 3D top-down view for a complete scene', () => {
    const matrix = generateQrMatrix('https://example.com');
    const blockScene = generateBlocks(matrix);
    render(<RenderViewport blockScene={blockScene} matrix={matrix} viewMode="scan2d" />);
    expect(screen.queryByTestId('scan-overlay')).not.toBeInTheDocument();
  });
});
