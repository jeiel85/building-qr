import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { generateQrMatrix } from '@/features/building-qr/qr';
import { generateBlocks } from '@/features/building-qr/art';
import { RenderViewport } from '@/features/building-qr/components/RenderViewport';
import { useI18nStore } from '@/i18n';

// Pretend WebGL is available so the viewport takes the 3D path…
vi.mock('@/platform', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/platform')>()),
  isWebGLAvailable: () => true,
}));

// …but the renderer cannot start (e.g. the WebGL context could not be created).
vi.mock('@/features/building-qr/render/CityRenderer', () => ({
  CityRenderer: class {
    constructor() {
      throw new Error('Error creating WebGL context.');
    }
  },
}));

describe('<RenderViewport /> when the 3D renderer fails to start', () => {
  beforeEach(() => {
    useI18nStore.setState({ locale: 'ko' });
  });

  it('falls back to the 2D QR instead of spinning forever', async () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
    const matrix = generateQrMatrix('https://example.com');
    const blockScene = generateBlocks(matrix);

    render(<RenderViewport blockScene={blockScene} matrix={matrix} viewMode="art3d" />);

    expect(
      await screen.findByText('WebGL을 사용할 수 없어 스캔용 2D 보기로 표시합니다.'),
    ).toBeInTheDocument();
    expect(screen.queryByText('3D 준비 중…')).not.toBeInTheDocument();
    expect(consoleError).toHaveBeenCalled();
    consoleError.mockRestore();
  });
});
