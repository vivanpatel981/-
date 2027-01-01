/**
 * Pure DOM-free drawing, stroke refinement, SVG export, and crop helpers
 * for the Text Forge Draw & Upload Studio.
 */

export type StudioAssetKind = 'symbol' | 'font' | 'background';

export interface StrokePoint {
  x: number;
  y: number;
}

export interface DrawStroke {
  points: StrokePoint[];
  color: string;
  size: number;
  eraser?: boolean;
}

export interface Bounds {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
  width: number;
  height: number;
}

export interface CropRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

/**
 * Chaikin corner-cutting smoothing that anchors endpoints so strokes remain
 * faithful to the user's sketch while removing jitter.
 */
export function smoothStrokePoints(points: StrokePoint[], iterations = 2): StrokePoint[] {
  if (points.length <= 2 || iterations <= 0) return points.map((p) => ({ x: p.x, y: p.y }));
  let current = points.map((p) => ({ x: p.x, y: p.y }));
  for (let iter = 0; iter < iterations; iter++) {
    if (current.length <= 2) break;
    const next: StrokePoint[] = [{ x: current[0].x, y: current[0].y }];
    for (let i = 0; i < current.length - 1; i++) {
      const a = current[i];
      const b = current[i + 1];
      next.push({ x: 0.75 * a.x + 0.25 * b.x, y: 0.75 * a.y + 0.25 * b.y });
      next.push({ x: 0.25 * a.x + 0.75 * b.x, y: 0.25 * a.y + 0.75 * b.y });
    }
    const last = current[current.length - 1];
    next.push({ x: last.x, y: last.y });
    current = next;
  }
  return current;
}

/** Computes bounding box over all visible (non-eraser) strokes, accounting for brush radius. */
export function computeStrokesBounds(strokes: DrawStroke[]): Bounds | null {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  let found = false;

  for (const stroke of strokes) {
    if (stroke.eraser || stroke.points.length === 0) continue;
    const pad = Math.max(1, stroke.size / 2);
    for (const p of stroke.points) {
      found = true;
      if (p.x - pad < minX) minX = p.x - pad;
      if (p.y - pad < minY) minY = p.y - pad;
      if (p.x + pad > maxX) maxX = p.x + pad;
      if (p.y + pad > maxY) maxY = p.y + pad;
    }
  }

  if (!found) return null;
  return {
    minX,
    minY,
    maxX,
    maxY,
    width: Math.max(1, maxX - minX),
    height: Math.max(1, maxY - minY),
  };
}

/**
 * Smooths, centers, and uniformly scales non-eraser strokes into target dimensions
 * with consistent padding.
 */
export function normalizeAndCenterStrokes(
  strokes: DrawStroke[],
  targetWidth: number,
  targetHeight: number,
  paddingFraction = 0.14
): DrawStroke[] {
  const visible = strokes.filter((s) => !s.eraser && s.points.length > 0);
  const bounds = computeStrokesBounds(visible);
  if (!bounds) return [];

  const innerW = Math.max(1, targetWidth * (1 - paddingFraction * 2));
  const innerH = Math.max(1, targetHeight * (1 - paddingFraction * 2));
  const scale = Math.min(innerW / bounds.width, innerH / bounds.height);

  const cx = (bounds.minX + bounds.maxX) / 2;
  const cy = (bounds.minY + bounds.maxY) / 2;
  const tcx = targetWidth / 2;
  const tcy = targetHeight / 2;

  return visible.map((stroke) => {
    const smoothed = smoothStrokePoints(stroke.points, 2);
    return {
      color: stroke.color,
      size: Math.max(2, Math.min(48, Math.round(stroke.size * scale * 10) / 10)),
      eraser: false,
      points: smoothed.map((p) => ({
        x: Math.round(((p.x - cx) * scale + tcx) * 10) / 10,
        y: Math.round(((p.y - cy) * scale + tcy) * 10) / 10,
      })),
    };
  });
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * Converts refined strokes to a clean, flat, zero-gradient SVG string.
 */
export function strokesToSvg(
  strokes: DrawStroke[],
  width: number,
  height: number,
  options?: { backgroundColor?: string; title?: string }
): string {
  const bg = options?.backgroundColor;
  const title = options?.title ? `<title>${escapeXml(options.title)}</title>` : '';
  const bgRect = bg
    ? `<rect width="${width}" height="${height}" fill="${escapeXml(bg)}" />`
    : '';

  const paths = strokes
    .filter((s) => !s.eraser && s.points.length > 0)
    .map((stroke) => {
      const pts = stroke.points;
      if (pts.length === 1) {
        const p = pts[0];
        const r = Math.max(1, stroke.size / 2);
        return `<circle cx="${p.x}" cy="${p.y}" r="${r}" fill="${escapeXml(stroke.color)}" />`;
      }
      let d = `M ${pts[0].x} ${pts[0].y}`;
      for (let i = 1; i < pts.length - 1; i++) {
        const mx = Math.round(((pts[i].x + pts[i + 1].x) / 2) * 10) / 10;
        const my = Math.round(((pts[i].y + pts[i + 1].y) / 2) * 10) / 10;
        d += ` Q ${pts[i].x} ${pts[i].y} ${mx} ${my}`;
      }
      const last = pts[pts.length - 1];
      d += ` L ${last.x} ${last.y}`;
      return `<path d="${d}" fill="none" stroke="${escapeXml(stroke.color)}" stroke-width="${stroke.size}" stroke-linecap="round" stroke-linejoin="round" />`;
    })
    .join('');

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}">${title}${bgRect}${paths}</svg>`;
}

/**
 * Clamps a drag selection rectangle (including negative width/height drags)
 * strictly inside the source image bounds with a minimum edge length.
 */
export function clampCropRect(
  rect: CropRect,
  imageWidth: number,
  imageHeight: number,
  minSize = 16
): CropRect {
  const safeW = Math.max(1, imageWidth);
  const safeH = Math.max(1, imageHeight);

  let x0 = rect.x;
  let y0 = rect.y;
  let x1 = rect.x + rect.width;
  let y1 = rect.y + rect.height;

  if (x1 < x0) [x0, x1] = [x1, x0];
  if (y1 < y0) [y0, y1] = [y1, y0];

  x0 = Math.max(0, Math.min(safeW, x0));
  y0 = Math.max(0, Math.min(safeH, y0));
  x1 = Math.max(0, Math.min(safeW, x1));
  y1 = Math.max(0, Math.min(safeH, y1));

  const targetMinW = Math.min(minSize, safeW);
  const targetMinH = Math.min(minSize, safeH);

  if (x1 - x0 < targetMinW) {
    x1 = Math.min(safeW, x0 + targetMinW);
    if (x1 - x0 < targetMinW) x0 = Math.max(0, x1 - targetMinW);
  }
  if (y1 - y0 < targetMinH) {
    y1 = Math.min(safeH, y0 + targetMinH);
    if (y1 - y0 < targetMinH) y0 = Math.max(0, y1 - targetMinH);
  }

  return {
    x: Math.round(x0),
    y: Math.round(y0),
    width: Math.max(1, Math.round(x1 - x0)),
    height: Math.max(1, Math.round(y1 - y0)),
  };
}

/**
 * Converts RGBA pixel data into crisp high-contrast ink output for notebook
 * sketches and screenshot text crops.
 */
export function applyHighContrastToPixels(
  data: Uint8ClampedArray,
  threshold = 150,
  invert = false,
  binarize = true
): Uint8ClampedArray {
  const out = new Uint8ClampedArray(data.length);
  const t = Math.max(10, Math.min(245, threshold));

  for (let i = 0; i < data.length; i += 4) {
    const lum = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
    let val: number;
    if (binarize) {
      val = lum < t ? 17 : 255;
    } else {
      val = lum < t ? Math.max(0, lum * 0.45) : Math.min(255, 215 + (lum - t) * 0.4);
    }
    if (invert) {
      val = 255 - val;
    }
    const c = Math.max(0, Math.min(255, Math.round(val)));
    out[i] = c;
    out[i + 1] = c;
    out[i + 2] = c;
    out[i + 3] = data[i + 3];
  }

  return out;
}

export function suggestStudioPresetName(
  kind: StudioAssetKind,
  rawName: string,
  keywords: string[]
): string {
  const trimmed = rawName.trim();
  if (trimmed) return trimmed;
  const meaningful = keywords.find(
    (k) => k.trim().toLowerCase() !== kind.toLowerCase()
  );
  if (meaningful) {
    const lead = meaningful
      .replace(/[-_]+/g, ' ')
      .replace(/\b\w/g, (ch) => ch.toUpperCase());
    return `${lead} ${kind.charAt(0).toUpperCase()}${kind.slice(1)}`;
  }
  const labels: Record<StudioAssetKind, string> = {
    symbol: 'Custom Sketch Symbol',
    font: 'Custom Font Specimen',
    background: 'Custom Layout Background',
  };
  return labels[kind];
}
