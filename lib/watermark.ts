/**
 * Pure watermark helpers for stamping or stripping the Glyphink micro corner mark
 * on exported canvases and SVGs without mutating the live editing canvas.
 */

function sampleBottomRightLuminance(canvas: HTMLCanvasElement): number {
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx || canvas.width < 4 || canvas.height < 4) return 240;

  const sampleW = Math.min(120, Math.max(16, Math.round(canvas.width * 0.25)));
  const sampleH = Math.min(48, Math.max(12, Math.round(canvas.height * 0.14)));
  const sx = Math.max(0, canvas.width - sampleW);
  const sy = Math.max(0, canvas.height - sampleH);

  try {
    const { data } = ctx.getImageData(sx, sy, sampleW, sampleH);
    let totalLum = 0;
    let count = 0;
    for (let i = 0; i < data.length; i += 4) {
      const a = data[i + 3] / 255;
      if (a < 0.1) {
        totalLum += 245;
      } else {
        const lum = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
        totalLum += lum * a + 245 * (1 - a);
      }
      count++;
    }
    return count > 0 ? totalLum / count : 240;
  } catch {
    return 240;
  }
}

/**
 * Returns a fresh canvas clone with the subtle Glyphink corner micro-watermark stamped
 * inside safe padding. Never mutates the source canvas.
 */
export function cloneCanvasWithWatermark(
  source: HTMLCanvasElement,
  options?: { ink?: 'auto' | 'light' | 'dark'; label?: string }
): HTMLCanvasElement {
  const copy = document.createElement('canvas');
  copy.width = Math.max(1, source.width);
  copy.height = Math.max(1, source.height);
  const ctx = copy.getContext('2d');
  if (!ctx) return source;

  ctx.drawImage(source, 0, 0);

  const w = copy.width;
  const h = copy.height;
  const minDim = Math.min(w, h);
  const fontSize = Math.max(11, Math.min(28, Math.round(minDim * 0.032)));
  const safePad = Math.max(10, Math.round(minDim * 0.034));
  const dotRadius = Math.max(1.8, fontSize * 0.16);
  const gap = Math.max(4, fontSize * 0.38);
  const label = options?.label || 'Glyphink';

  let inkMode = options?.ink || 'auto';
  if (inkMode === 'auto') {
    const avgLum = sampleBottomRightLuminance(copy);
    inkMode = avgLum < 135 ? 'light' : 'dark';
  }

  ctx.save();
  ctx.globalAlpha = inkMode === 'light' ? 0.65 : 0.42;
  ctx.fillStyle = inkMode === 'light' ? '#ffffff' : '#111110';
  ctx.shadowColor = 'transparent';
  ctx.shadowBlur = 0;
  ctx.font = `600 ${fontSize}px system-ui, -apple-system, "DM Sans", sans-serif`;
  ctx.textBaseline = 'bottom';
  ctx.textAlign = 'right';
  if ('direction' in ctx) {
    (ctx as CanvasRenderingContext2D & { direction: string }).direction = 'ltr';
  }

  const textWidth = ctx.measureText(label).width;
  const textX = w - safePad;
  const textY = h - safePad;
  ctx.fillText(label, textX, textY);

  ctx.beginPath();
  ctx.arc(
    textX - textWidth - gap - dotRadius,
    textY - fontSize * 0.42,
    dotRadius,
    0,
    Math.PI * 2
  );
  ctx.fill();
  ctx.restore();

  return copy;
}

const SVG_WM_REGEX = /\s*<g[^>]*data-glyphink-watermark="true"[^>]*>[\s\S]*?<\/g>/gi;

/**
 * Strips any Glyphink corner watermark group previously injected into an SVG string.
 */
export function stripSvgWatermark(svg: string): string {
  return svg.replace(SVG_WM_REGEX, '');
}

/**
 * Idempotently appends a flat Glyphink corner micro-watermark group before `</svg>`.
 */
export function injectSvgWatermark(
  svg: string,
  width: number,
  height: number,
  options?: { ink?: string; label?: string }
): string {
  if (/data-glyphink-watermark="true"/i.test(svg)) return svg;
  if (!/<\/svg>\s*$/i.test(svg)) return svg;

  const minDim = Math.max(1, Math.min(width, height));
  const fontSize = Math.max(11, Math.min(28, Math.round(minDim * 0.032)));
  const safePad = Math.max(10, Math.round(minDim * 0.034));
  const dotRadius = Math.max(1.8, fontSize * 0.16);
  const textX = width - safePad;
  const textY = height - safePad;
  const dotCx = Math.max(safePad, textX - Math.round(fontSize * 4.2) - dotRadius);
  const dotCy = Math.round(textY - fontSize * 0.34);
  const ink = options?.ink || '#111110';
  const label = (options?.label || 'Glyphink').replace(/[<>&"']/g, '');

  const group = `\n  <g data-glyphink-watermark="true" opacity="0.42" aria-hidden="true">
    <circle cx="${dotCx.toFixed(1)}" cy="${dotCy}" r="${dotRadius.toFixed(1)}" fill="${ink}" />
    <text x="${textX}" y="${textY}" text-anchor="end" font-family="system-ui, -apple-system, &quot;DM Sans&quot;, sans-serif" font-weight="600" font-size="${fontSize}" fill="${ink}">${label}</text>
  </g>\n`;

  return svg.replace(/<\/svg>\s*$/i, `${group}</svg>`);
}
