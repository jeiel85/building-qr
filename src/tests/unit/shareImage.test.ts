import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('@capacitor/core', () => ({ Capacitor: { isNativePlatform: () => false } }));

const { downloadBlob, shareImageOrDownload } = await import('@/platform/share/shareImage');

const blob = new Blob(['png'], { type: 'image/png' });

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function stubShare(share: () => Promise<void>) {
  vi.stubGlobal('navigator', { ...navigator, canShare: () => true, share });
}

describe('shareImageOrDownload (web)', () => {
  it('reports a closed share sheet as cancelled, not shared', async () => {
    stubShare(() => Promise.reject(new DOMException('cancelled', 'AbortError')));
    expect(await shareImageOrDownload(blob, 'a.png')).toBe('cancelled');
  });

  it('reports a completed share as shared', async () => {
    stubShare(() => Promise.resolve());
    expect(await shareImageOrDownload(blob, 'a.png')).toBe('shared');
  });

  it('falls back to a download when sharing fails for another reason', async () => {
    stubShare(() => Promise.reject(new DOMException('no activation', 'NotAllowedError')));
    URL.createObjectURL = vi.fn(() => 'blob:x');
    URL.revokeObjectURL = vi.fn();
    expect(await shareImageOrDownload(blob, 'a.png')).toBe('downloaded');
  });
});

describe('downloadBlob', () => {
  it('keeps the object URL alive until the download has started', () => {
    vi.useFakeTimers();
    URL.createObjectURL = vi.fn(() => 'blob:x');
    const revoke = vi.fn();
    URL.revokeObjectURL = revoke;
    downloadBlob(blob, 'a.png');
    expect(revoke).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1000);
    expect(revoke).toHaveBeenCalledWith('blob:x');
  });
});
