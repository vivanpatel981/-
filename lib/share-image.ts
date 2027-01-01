/**
 * Shared Web Share API helper for Glyphink exported images and previews.
 * Falls back gracefully: image+text share -> text+link share -> clipboard copy -> toast notice.
 */

export const DEFAULT_GLYPHINK_SHARE_URL = 'https://glyphink.pages.dev';

export type ShareOutcomeMethod = 'file' | 'text' | 'clipboard' | 'cancelled' | 'unavailable';

export interface ShareOutcome {
  method: ShareOutcomeMethod;
  shareText: string;
}

export interface ShareNavigatorLike {
  share?: (data: ShareData) => Promise<void>;
  canShare?: (data: ShareData) => boolean;
  clipboard?: {
    writeText: (text: string) => Promise<void>;
  };
}

function normalizeUrl(raw?: string | null): string | null {
  if (!raw || typeof raw !== 'string') return null;
  const trimmed = raw.trim().replace(/\/+$/, '');
  if (!/^https?:\/\/\S+$/i.test(trimmed)) return null;
  return trimmed;
}

function isLocalOrigin(url: string): boolean {
  try {
    const parsed = new URL(url);
    const host = parsed.hostname.toLowerCase();
    return host === 'localhost' || host === '127.0.0.1' || host === '0.0.0.0' || host === '::1';
  } catch {
    return true;
  }
}

/**
 * Resolves the live Glyphink app URL once deployed, falling back cleanly to
 * the configured placeholder URL during local dev or SSR.
 */
export function getGlyphinkShareUrl(overrideUrl?: string | null): string {
  const fromOverride = normalizeUrl(overrideUrl);
  if (fromOverride) return fromOverride;

  const fromEnv = normalizeUrl(
    typeof process !== 'undefined' ? process.env?.NEXT_PUBLIC_APP_URL : undefined
  );
  if (fromEnv && !isLocalOrigin(fromEnv)) return fromEnv;

  if (typeof window !== 'undefined') {
    const fromWindow = normalizeUrl(window.location?.origin);
    if (fromWindow && !isLocalOrigin(fromWindow)) return fromWindow;
  }

  return DEFAULT_GLYPHINK_SHARE_URL;
}

export function buildGlyphinkShareText(urlOverride?: string | null): string {
  const appUrl = getGlyphinkShareUrl(urlOverride);
  return `check out this image (Made by Glyphink, try it ${appUrl})`;
}

export function getShareToastMessage(outcome: ShareOutcome): {
  message: string;
  tone: 'success' | 'info';
} | null {
  switch (outcome.method) {
    case 'file':
      return { message: 'Image shared!', tone: 'success' };
    case 'text':
      return { message: 'Share link sent!', tone: 'info' };
    case 'clipboard':
      return { message: 'Share text copied — paste it anywhere to share!', tone: 'info' };
    case 'unavailable':
      return {
        message: 'Sharing is unavailable on this browser — try downloading PNG instead.',
        tone: 'info',
      };
    case 'cancelled':
    default:
      return null;
  }
}

function isAbortError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const name = (err as { name?: unknown }).name;
  return name === 'AbortError';
}

export async function shareGlyphinkContent(
  params: {
    file?: File | null;
    title?: string;
    shareUrl?: string | null;
  },
  nav: ShareNavigatorLike | null | undefined = typeof navigator !== 'undefined'
    ? (navigator as unknown as ShareNavigatorLike)
    : null
): Promise<ShareOutcome> {
  const shareText = buildGlyphinkShareText(params.shareUrl);
  const title = params.title || 'Glyphink';

  if (nav && typeof nav.share === 'function') {
    // 1. Prefer sharing the rendered image file + text together when allowed
    if (params.file) {
      const filePayload: ShareData = {
        files: [params.file],
        title,
        text: shareText,
      };
      let canShareFile = true;
      if (typeof nav.canShare === 'function') {
        try {
          canShareFile = nav.canShare({ files: [params.file] });
        } catch {
          canShareFile = false;
        }
      }
      if (canShareFile) {
        try {
          await nav.share(filePayload);
          return { method: 'file', shareText };
        } catch (err) {
          if (isAbortError(err)) {
            return { method: 'cancelled', shareText };
          }
          // File sharing blocked/failed — fall through to text+link share
        }
      }
    }

    // 2. Fall back to sharing text + Glyphink link via Web Share API
    try {
      await nav.share({
        title,
        text: shareText,
      });
      return { method: 'text', shareText };
    } catch (err) {
      if (isAbortError(err)) {
        return { method: 'cancelled', shareText };
      }
      // Web Share API blocked/failed — fall through to clipboard fallback
    }
  }

  // 3. Fall back to copying share text + link to clipboard
  if (nav?.clipboard && typeof nav.clipboard.writeText === 'function') {
    try {
      await nav.clipboard.writeText(shareText);
      return { method: 'clipboard', shareText };
    } catch {
      // Clipboard blocked — fall through to unavailable notice
    }
  }

  return { method: 'unavailable', shareText };
}

export function canvasToShareBlob(canvas: HTMLCanvasElement): Promise<Blob | null> {
  return new Promise((resolve) => {
    try {
      canvas.toBlob((blob) => resolve(blob), 'image/png');
    } catch {
      resolve(null);
    }
  });
}

export function dataUrlToImageBlob(dataUrl: string): Blob | null {
  if (!dataUrl || !/^data:image\/(png|jpeg|jpg|webp|svg\+xml)/i.test(dataUrl)) {
    return null;
  }
  const commaIdx = dataUrl.indexOf(',');
  if (commaIdx === -1) return null;
  const header = dataUrl.slice(0, commaIdx);
  const body = dataUrl.slice(commaIdx + 1);
  const mimeMatch = /^data:([^;,]+)/i.exec(header);
  const mime = mimeMatch ? mimeMatch[1] : 'image/png';

  try {
    if (header.includes(';base64')) {
      const binary = atob(body);
      const bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i++) {
        bytes[i] = binary.charCodeAt(i);
      }
      return new Blob([bytes], { type: mime });
    }
    return new Blob([decodeURIComponent(body)], { type: mime });
  } catch {
    return null;
  }
}

export function makeSafeShareFilename(stem?: string, ext = 'png'): string {
  const cleaned = (stem || 'glyphink-image')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 36);
  return `${cleaned || 'glyphink-image'}.${ext}`;
}

export async function shareGlyphinkImage(options: {
  canvas?: HTMLCanvasElement | null;
  blob?: Blob | null;
  dataUrl?: string | null;
  svgString?: string | null;
  filenameStem?: string;
  title?: string;
  shareUrl?: string | null;
}): Promise<ShareOutcome> {
  let blob: Blob | null = options.blob || null;
  let ext = 'png';

  if (!blob && options.canvas) {
    blob = await canvasToShareBlob(options.canvas);
    ext = 'png';
  }
  if (!blob && options.dataUrl) {
    blob = dataUrlToImageBlob(options.dataUrl);
    if (blob?.type.includes('svg')) ext = 'svg';
    else if (blob?.type.includes('webp')) ext = 'webp';
    else if (blob?.type.includes('jpeg')) ext = 'jpg';
  }
  if (!blob && options.svgString) {
    blob = new Blob([options.svgString], { type: 'image/svg+xml' });
    ext = 'svg';
  }

  let file: File | null = null;
  if (blob && typeof File !== 'undefined') {
    try {
      file = new File([blob], makeSafeShareFilename(options.filenameStem, ext), {
        type: blob.type || 'image/png',
      });
    } catch {
      file = null;
    }
  }

  return shareGlyphinkContent({
    file,
    title: options.title || 'Glyphink',
    shareUrl: options.shareUrl,
  });
}
