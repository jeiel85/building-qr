import { Capacitor } from '@capacitor/core';

/**
 * Share/download adapter. On the web it uses the Web Share API (level 2, files)
 * with a download fallback. On Capacitor (Android) it writes the image to the
 * filesystem and uses the native share sheet / Documents.
 */

export function canShareFiles(files: File[]): boolean {
  return (
    typeof navigator !== 'undefined' &&
    typeof navigator.canShare === 'function' &&
    navigator.canShare({ files })
  );
}

export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  // Revoking in the same tick can cancel the download in Firefox and Safari.
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export type SaveResult = 'saved' | 'downloaded';
/** 'cancelled': the user closed the share sheet — nothing was shared or saved. */
export type ShareResult = 'shared' | 'downloaded' | 'saved' | 'cancelled';

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve((reader.result as string).split(',')[1] ?? '');
    reader.onerror = () => reject(new Error('파일을 읽지 못했습니다.'));
    reader.readAsDataURL(blob);
  });
}

/**
 * Add a local timestamp before the extension: `a.png` → `a-20261203-091502.png`.
 * Native saves go to a fixed Documents folder where `writeFile` overwrites, so
 * without this the next export with the same options would replace the last one.
 */
export function timestampedFileName(filename: string, now: Date = new Date()): string {
  const p = (n: number) => String(n).padStart(2, '0');
  const stamp =
    `${now.getFullYear()}${p(now.getMonth() + 1)}${p(now.getDate())}` +
    `-${p(now.getHours())}${p(now.getMinutes())}${p(now.getSeconds())}`;
  const dot = filename.lastIndexOf('.');
  return dot > 0
    ? `${filename.slice(0, dot)}-${stamp}${filename.slice(dot)}`
    : `${filename}-${stamp}`;
}

/** Capacitor's Share plugin rejects with "Share canceled" when the sheet is dismissed. */
export function isShareCancellation(err: unknown): boolean {
  const message = err instanceof Error ? err.message : typeof err === 'string' ? err : '';
  return /cancel/i.test(message);
}

/** Save the image — native: Documents folder; web: browser download. */
export async function saveImage(blob: Blob, filename: string): Promise<SaveResult> {
  if (Capacitor.isNativePlatform()) {
    const { Filesystem, Directory } = await import('@capacitor/filesystem');
    await Filesystem.writeFile({
      path: timestampedFileName(filename),
      data: await blobToBase64(blob),
      directory: Directory.Documents,
      recursive: true,
    });
    return 'saved';
  }
  downloadBlob(blob, filename);
  return 'downloaded';
}

/** Share the image — native: share sheet; web: Web Share API, else download. */
export async function shareImageOrDownload(
  blob: Blob,
  filename: string,
  meta?: { title?: string; text?: string },
): Promise<ShareResult> {
  if (Capacitor.isNativePlatform()) {
    const { Filesystem, Directory } = await import('@capacitor/filesystem');
    const { Share } = await import('@capacitor/share');
    const written = await Filesystem.writeFile({
      path: filename,
      data: await blobToBase64(blob),
      directory: Directory.Cache,
      recursive: true,
    });
    try {
      await Share.share({ title: meta?.title, text: meta?.text, files: [written.uri] });
      return 'shared';
    } catch (err) {
      // Closed the share sheet. The file only sits in the app cache, which the user cannot
      // see, so do not report it as saved.
      if (isShareCancellation(err)) return 'cancelled';
      // Any other failure (no share target, file provider error) must reach the UI,
      // which shows "save failed" — reporting it as a cancel would show nothing at all.
      throw err;
    }
  }

  const file = new File([blob], filename, { type: blob.type || 'image/png' });
  if (canShareFiles([file]) && typeof navigator.share === 'function') {
    try {
      await navigator.share({ files: [file], title: meta?.title, text: meta?.text });
      return 'shared';
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return 'cancelled';
    }
  }
  downloadBlob(blob, filename);
  return 'downloaded';
}
