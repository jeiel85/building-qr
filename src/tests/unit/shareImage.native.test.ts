import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('@capacitor/core', () => ({ Capacitor: { isNativePlatform: () => true } }));

const writeFile = vi.fn(async ({ path }: { path: string }) => ({ uri: `file:///cache/${path}` }));
vi.mock('@capacitor/filesystem', () => ({
  Filesystem: { writeFile },
  Directory: { Documents: 'DOCUMENTS', Cache: 'CACHE' },
}));

const share = vi.fn();
vi.mock('@capacitor/share', () => ({ Share: { share } }));

const { saveImage, shareImageOrDownload, timestampedFileName, isShareCancellation } =
  await import('@/platform/share/shareImage');

const blob = new Blob(['png'], { type: 'image/png' });

afterEach(() => {
  vi.useRealTimers();
  writeFile.mockClear();
  share.mockReset();
});

describe('shareImageOrDownload (native)', () => {
  it('reports a dismissed share sheet as cancelled', async () => {
    share.mockRejectedValue(new Error('Share canceled'));
    expect(await shareImageOrDownload(blob, 'a.png')).toBe('cancelled');
  });

  it('surfaces a real share failure instead of pretending it was cancelled', async () => {
    share.mockRejectedValue(new Error('No Activity found to handle Intent'));
    await expect(shareImageOrDownload(blob, 'a.png')).rejects.toThrow(/No Activity/);
  });

  it('reports a completed share as shared', async () => {
    share.mockResolvedValue({});
    expect(await shareImageOrDownload(blob, 'a.png')).toBe('shared');
  });
});

describe('saveImage (native)', () => {
  it('does not overwrite an earlier export with the same options', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 11, 3, 9, 15, 2));
    expect(await saveImage(blob, 'building-qr-qr-bw-1024.png')).toBe('saved');
    vi.setSystemTime(new Date(2026, 11, 3, 9, 16, 40));
    await saveImage(blob, 'building-qr-qr-bw-1024.png');
    const paths = writeFile.mock.calls.map(([arg]) => arg.path);
    expect(paths).toEqual([
      'building-qr-qr-bw-1024-20261203-091502.png',
      'building-qr-qr-bw-1024-20261203-091640.png',
    ]);
    expect(writeFile.mock.calls[0][0]).toMatchObject({ directory: 'DOCUMENTS' });
  });
});

describe('helpers', () => {
  it('timestampedFileName inserts the stamp before the extension', () => {
    const at = new Date(2026, 0, 5, 7, 8, 9);
    expect(timestampedFileName('a.png', at)).toBe('a-20260105-070809.png');
    expect(timestampedFileName('noext', at)).toBe('noext-20260105-070809');
  });

  it('isShareCancellation matches only cancel messages', () => {
    expect(isShareCancellation(new Error('Share canceled'))).toBe(true);
    expect(isShareCancellation('User cancelled')).toBe(true);
    expect(isShareCancellation(new Error('Unable to share'))).toBe(false);
    expect(isShareCancellation(undefined)).toBe(false);
  });
});
