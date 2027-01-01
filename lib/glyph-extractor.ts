import {
  applyHighContrastToPixels,
  normalizeAndCenterStrokes,
  strokesToSvg,
  type DrawStroke,
} from './studio-utils';

export interface GlyphCandidate {
  value: string;
  label: string;
  score: number;
}

export interface FontStyleSuggestion {
  baseStyleId: string;
  label: string;
}

export interface ExtractedGlyphResult {
  empty: boolean;
  inkRatio: number;
  aspectRatio: number;
  svgAsset: string;
  candidates: GlyphCandidate[];
  suggestedFont: FontStyleSuggestion;
  suggestedLabel: string;
}

export interface ParsedGlyphSvg {
  viewBox: string;
  rects: Array<{ x: number; y: number; width: number; height: number; fill: string }>;
  circles: Array<{ cx: number; cy: number; r: number; fill: string }>;
  paths: Array<{
    d: string;
    stroke: string;
    strokeWidth: number;
    fill: string;
  }>;
}

interface ShapeMetrics {
  inkRatio: number;
  aspectRatio: number;
  symX: number;
  symY: number;
  topHeavy: number;
  centerDensity: number;
  edgeDensity: number;
  diagBalance: number;
}

interface ReferenceGlyphProfile {
  value: string;
  label: string;
  inkRatio: number;
  aspectRatio: number;
  symX: number;
  symY: number;
  centerDensity: number;
  topHeavy: number;
}

const REFERENCE_PROFILES: ReadonlyArray<ReferenceGlyphProfile> = [
  { value: '✦', label: 'Four Point Sparkle', inkRatio: 0.24, aspectRatio: 1.0, symX: 0.95, symY: 0.95, centerDensity: 0.55, topHeavy: 0.5 },
  { value: '★', label: 'Solid Star', inkRatio: 0.36, aspectRatio: 1.0, symX: 0.92, symY: 0.65, centerDensity: 0.65, topHeavy: 0.52 },
  { value: '♥', label: 'Classic Heart', inkRatio: 0.44, aspectRatio: 1.05, symX: 0.92, symY: 0.45, centerDensity: 0.72, topHeavy: 0.64 },
  { value: '♡', label: 'Outline Heart', inkRatio: 0.2, aspectRatio: 1.05, symX: 0.92, symY: 0.45, centerDensity: 0.18, topHeavy: 0.62 },
  { value: '→', label: 'Right Arrow', inkRatio: 0.18, aspectRatio: 1.5, symX: 0.35, symY: 0.92, centerDensity: 0.3, topHeavy: 0.5 },
  { value: '←', label: 'Left Arrow', inkRatio: 0.18, aspectRatio: 1.5, symX: 0.35, symY: 0.92, centerDensity: 0.3, topHeavy: 0.5 },
  { value: '↑', label: 'Up Arrow', inkRatio: 0.18, aspectRatio: 0.68, symX: 0.92, symY: 0.38, centerDensity: 0.32, topHeavy: 0.66 },
  { value: '✓', label: 'Checkmark', inkRatio: 0.17, aspectRatio: 1.15, symX: 0.28, symY: 0.28, centerDensity: 0.25, topHeavy: 0.38 },
  { value: '◈', label: 'Diamond Core', inkRatio: 0.28, aspectRatio: 0.9, symX: 0.95, symY: 0.95, centerDensity: 0.48, topHeavy: 0.5 },
  { value: '♛', label: 'Crown', inkRatio: 0.38, aspectRatio: 1.25, symX: 0.9, symY: 0.35, centerDensity: 0.45, topHeavy: 0.36 },
  { value: '☾', label: 'Crescent Moon', inkRatio: 0.24, aspectRatio: 0.72, symX: 0.3, symY: 0.88, centerDensity: 0.2, topHeavy: 0.5 },
  { value: '∞', label: 'Infinity', inkRatio: 0.25, aspectRatio: 1.7, symX: 0.9, symY: 0.9, centerDensity: 0.42, topHeavy: 0.5 },
  { value: '●', label: 'Solid Circle', inkRatio: 0.68, aspectRatio: 1.0, symX: 0.96, symY: 0.96, centerDensity: 0.95, topHeavy: 0.5 },
  { value: '○', label: 'Ring', inkRatio: 0.22, aspectRatio: 1.0, symX: 0.96, symY: 0.96, centerDensity: 0.08, topHeavy: 0.5 },
  { value: '▲', label: 'Triangle', inkRatio: 0.45, aspectRatio: 1.1, symX: 0.94, symY: 0.32, centerDensity: 0.58, topHeavy: 0.28 },
  { value: '☯', label: 'Yin Yang', inkRatio: 0.48, aspectRatio: 1.0, symX: 0.6, symY: 0.6, centerDensity: 0.52, topHeavy: 0.5 },
  { value: 'ॐ', label: 'Om', inkRatio: 0.33, aspectRatio: 1.0, symX: 0.42, symY: 0.45, centerDensity: 0.45, topHeavy: 0.46 },
  { value: '♫', label: 'Music Note', inkRatio: 0.29, aspectRatio: 0.95, symX: 0.35, symY: 0.35, centerDensity: 0.3, topHeavy: 0.58 },
];

function analyzeBinaryGrid(grid: Uint8Array, size: number, rawAspect: number): ShapeMetrics {
  const total = size * size;
  let ink = 0;
  let symXMatches = 0;
  let symYMatches = 0;
  let topInk = 0;
  let centerInk = 0;
  let centerTotal = 0;
  let edgeInk = 0;
  let edgeTotal = 0;
  let diagMain = 0;
  let diagAnti = 0;

  const half = size / 2;
  const q1 = Math.floor(size * 0.28);
  const q3 = Math.ceil(size * 0.72);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const v = grid[y * size + x];
      if (v) {
        ink++;
        if (y < half) topInk++;
        if (x === y || Math.abs(x - y) <= 1) diagMain++;
        if (x + y === size - 1 || Math.abs(x + y - (size - 1)) <= 1) diagAnti++;
      }
      if (grid[y * size + (size - 1 - x)] === v) symXMatches++;
      if (grid[(size - 1 - y) * size + x] === v) symYMatches++;

      if (x >= q1 && x < q3 && y >= q1 && y < q3) {
        centerTotal++;
        if (v) centerInk++;
      } else {
        edgeTotal++;
        if (v) edgeInk++;
      }
    }
  }

  return {
    inkRatio: total > 0 ? ink / total : 0,
    aspectRatio: rawAspect,
    symX: total > 0 ? symXMatches / total : 0,
    symY: total > 0 ? symYMatches / total : 0,
    topHeavy: ink > 0 ? topInk / ink : 0.5,
    centerDensity: centerTotal > 0 ? centerInk / centerTotal : 0,
    edgeDensity: edgeTotal > 0 ? edgeInk / edgeTotal : 0,
    diagBalance: Math.abs(diagMain - diagAnti) / Math.max(1, diagMain + diagAnti),
  };
}

function scoreCandidates(m: ShapeMetrics): GlyphCandidate[] {
  const scored = REFERENCE_PROFILES.map((ref) => {
    const dist =
      Math.abs(ref.inkRatio - m.inkRatio) * 2.2 +
      Math.abs(Math.min(2, ref.aspectRatio) - Math.min(2, m.aspectRatio)) * 0.9 +
      Math.abs(ref.symX - m.symX) * 1.4 +
      Math.abs(ref.symY - m.symY) * 1.1 +
      Math.abs(ref.centerDensity - m.centerDensity) * 1.3 +
      Math.abs(ref.topHeavy - m.topHeavy) * 1.2;
    const score = Math.max(10, Math.round((1 / (1 + dist)) * 100));
    return { value: ref.value, label: ref.label, score };
  });
  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, 5);
}

function suggestFontStyle(m: ShapeMetrics): FontStyleSuggestion {
  if (m.inkRatio >= 0.42) {
    return { baseStyleId: 'bold', label: 'Bold Serif' };
  }
  if (m.inkRatio >= 0.31) {
    return m.aspectRatio > 1.2
      ? { baseStyleId: 'sansBold', label: 'Bold Sans' }
      : { baseStyleId: 'boldGothic', label: 'Bold Gothic' };
  }
  if (m.diagBalance > 0.28) {
    return { baseStyleId: 'boldScript', label: 'Bold Cursive' };
  }
  if (m.aspectRatio > 1.35) {
    return { baseStyleId: 'vaporwave', label: 'Wide Vaporwave' };
  }
  if (m.inkRatio <= 0.16) {
    return { baseStyleId: 'monospace', label: 'Monospace' };
  }
  return { baseStyleId: 'sansBold', label: 'Bold Sans' };
}

function gridToCompactSvg(grid: Uint8Array, gridSize: number, outSize = 64): string {
  const cell = outSize / gridSize;
  const pad = 4;
  const scale = (outSize - pad * 2) / outSize;
  const rects: string[] = [];

  for (let y = 0; y < gridSize; y++) {
    let x = 0;
    while (x < gridSize) {
      if (!grid[y * gridSize + x]) {
        x++;
        continue;
      }
      const start = x;
      while (x < gridSize && grid[y * gridSize + x]) x++;
      const rx = Math.round((pad + start * cell * scale) * 10) / 10;
      const ry = Math.round((pad + y * cell * scale) * 10) / 10;
      const rw = Math.max(1, Math.round((x - start) * cell * scale * 10) / 10);
      const rh = Math.max(1, Math.round(cell * scale * 10) / 10);
      rects.push(`<rect x="${rx}" y="${ry}" width="${rw}" height="${rh}" fill="currentColor" />`);
    }
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${outSize} ${outSize}" width="${outSize}" height="${outSize}">${rects.join('')}</svg>`;
}

/**
 * Extracts a centered vector glyph SVG + Unicode symbol/font suggestions from
 * an RGBA frame buffer (used by CameraX scan reticle; zero PNG/JPG persistence).
 */
export function extractGlyphFromBitmap(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  options?: { threshold?: number; invert?: boolean; gridSize?: number }
): ExtractedGlyphResult {
  const emptyResult: ExtractedGlyphResult = {
    empty: true,
    inkRatio: 0,
    aspectRatio: 1,
    svgAsset: '',
    candidates: REFERENCE_PROFILES.slice(0, 5).map((r, i) => ({
      value: r.value,
      label: r.label,
      score: 70 - i * 5,
    })),
    suggestedFont: { baseStyleId: 'sansBold', label: 'Bold Sans' },
    suggestedLabel: 'Scanned Symbol',
  };

  if (width <= 0 || height <= 0 || rgba.length < width * height * 4) {
    return emptyResult;
  }

  const processed = applyHighContrastToPixels(
    rgba,
    options?.threshold ?? 140,
    Boolean(options?.invert),
    true
  );

  let minX = width;
  let minY = height;
  let maxX = -1;
  let maxY = -1;
  let inkPixels = 0;

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = (y * width + x) * 4;
      const isInk = processed[idx] < 128 && processed[idx + 3] > 32;
      if (!isInk) continue;
      inkPixels++;
      if (x < minX) minX = x;
      if (y < minY) minY = y;
      if (x > maxX) maxX = x;
      if (y > maxY) maxY = y;
    }
  }

  const totalPixels = width * height;
  if (inkPixels === 0 || inkPixels / totalPixels < 0.004) {
    return emptyResult;
  }

  const bw = Math.max(1, maxX - minX + 1);
  const bh = Math.max(1, maxY - minY + 1);
  const gridSize = Math.max(12, Math.min(32, options?.gridSize ?? 24));
  const grid = new Uint8Array(gridSize * gridSize);

  const side = Math.max(bw, bh);
  const offsetX = (side - bw) / 2;
  const offsetY = (side - bh) / 2;

  for (let gy = 0; gy < gridSize; gy++) {
    for (let gx = 0; gx < gridSize; gx++) {
      const sx = Math.floor(minX + ((gx + 0.5) / gridSize) * side - offsetX);
      const sy = Math.floor(minY + ((gy + 0.5) / gridSize) * side - offsetY);
      if (sx < minX || sx > maxX || sy < minY || sy > maxY) continue;
      const idx = (sy * width + sx) * 4;
      if (processed[idx] < 128 && processed[idx + 3] > 32) {
        grid[gy * gridSize + gx] = 1;
      }
    }
  }

  const metrics = analyzeBinaryGrid(grid, gridSize, bw / bh);
  const candidates = scoreCandidates(metrics);
  const suggestedFont = suggestFontStyle(metrics);
  const svgAsset = gridToCompactSvg(grid, gridSize, 64);

  return {
    empty: false,
    inkRatio: metrics.inkRatio,
    aspectRatio: metrics.aspectRatio,
    svgAsset,
    candidates,
    suggestedFont,
    suggestedLabel: candidates[0] ? `Scan ${candidates[0].label}` : 'Scanned Glyph',
  };
}

/**
 * Extracts a crisp centered vector glyph SVG + Unicode symbol/font suggestions
 * from Draw Pad strokes using stroke smoothing & normalization.
 */
export function extractGlyphFromStrokes(
  strokes: DrawStroke[],
  size = 64
): ExtractedGlyphResult {
  const normalized = normalizeAndCenterStrokes(
    strokes.map((s) => ({ ...s, color: 'currentColor' })),
    size,
    size,
    0.14
  );

  if (normalized.length === 0) {
    return {
      empty: true,
      inkRatio: 0,
      aspectRatio: 1,
      svgAsset: '',
      candidates: REFERENCE_PROFILES.slice(0, 5).map((r, i) => ({
        value: r.value,
        label: r.label,
        score: 70 - i * 5,
      })),
      suggestedFont: { baseStyleId: 'sansBold', label: 'Bold Sans' },
      suggestedLabel: 'Drawn Symbol',
    };
  }

  const svgAsset = strokesToSvg(normalized, size, size);

  // Rasterize normalized strokes onto a virtual 24x24 grid for shape matching
  const gridSize = 24;
  const grid = new Uint8Array(gridSize * gridSize);
  let minX = size;
  let minY = size;
  let maxX = 0;
  let maxY = 0;

  const paintPoint = (px: number, py: number, radiusPx: number) => {
    if (px < minX) minX = px;
    if (py < minY) minY = py;
    if (px > maxX) maxX = px;
    if (py > maxY) maxY = py;
    const gx0 = Math.floor(((px - radiusPx) / size) * gridSize);
    const gx1 = Math.ceil(((px + radiusPx) / size) * gridSize);
    const gy0 = Math.floor(((py - radiusPx) / size) * gridSize);
    const gy1 = Math.ceil(((py + radiusPx) / size) * gridSize);
    for (let gy = Math.max(0, gy0); gy <= Math.min(gridSize - 1, gy1); gy++) {
      for (let gx = Math.max(0, gx0); gx <= Math.min(gridSize - 1, gx1); gx++) {
        grid[gy * gridSize + gx] = 1;
      }
    }
  };

  for (const s of normalized) {
    const r = Math.max(1.2, s.size / 2);
    const pts = s.points;
    if (pts.length === 1) {
      paintPoint(pts[0].x, pts[0].y, r);
      continue;
    }
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i];
      const b = pts[i + 1];
      const dist = Math.hypot(b.x - a.x, b.y - a.y);
      const steps = Math.max(1, Math.ceil(dist / 2));
      for (let k = 0; k <= steps; k++) {
        const t = k / steps;
        paintPoint(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t, r);
      }
    }
  }

  const aspect = Math.max(0.25, (maxX - minX + 1) / Math.max(1, maxY - minY + 1));
  const metrics = analyzeBinaryGrid(grid, gridSize, aspect);
  const candidates = scoreCandidates(metrics);
  const suggestedFont = suggestFontStyle(metrics);

  return {
    empty: false,
    inkRatio: metrics.inkRatio,
    aspectRatio: metrics.aspectRatio,
    svgAsset,
    candidates,
    suggestedFont,
    suggestedLabel: candidates[0] ? `Drawn ${candidates[0].label}` : 'Drawn Glyph',
  };
}

function readAttr(attrs: string, name: string): string | null {
  const re = new RegExp(`\\b${name}\\s*=\\s*"([^"]*)"`, 'i');
  const m = re.exec(attrs);
  return m ? m[1] : null;
}

/**
 * Safely parses generated vector glyph SVG strings into React-renderable JSX
 * primitives (zero raw HTML injection / dangerouslySetInnerHTML).
 */
export function parseGlyphSvgPrimitives(svgAsset: string): ParsedGlyphSvg | null {
  if (!svgAsset || !svgAsset.includes('<svg')) return null;
  const vbMatch = /viewBox\s*=\s*"([^"]+)"/i.exec(svgAsset);
  const viewBox = vbMatch ? vbMatch[1] : '0 0 64 64';

  const rects: ParsedGlyphSvg['rects'] = [];
  const circles: ParsedGlyphSvg['circles'] = [];
  const paths: ParsedGlyphSvg['paths'] = [];

  const rectRe = /<rect\s+([^>]+?)\/?\s*>/gi;
  let match: RegExpExecArray | null;
  while ((match = rectRe.exec(svgAsset)) !== null) {
    const attrs = match[1];
    const x = Number(readAttr(attrs, 'x') ?? 0);
    const y = Number(readAttr(attrs, 'y') ?? 0);
    const width = Number(readAttr(attrs, 'width') ?? 0);
    const height = Number(readAttr(attrs, 'height') ?? 0);
    const fill = readAttr(attrs, 'fill') || 'currentColor';
    if (width > 0 && height > 0) {
      rects.push({ x, y, width, height, fill });
    }
  }

  const circleRe = /<circle\s+([^>]+?)\/?\s*>/gi;
  while ((match = circleRe.exec(svgAsset)) !== null) {
    const attrs = match[1];
    const cx = Number(readAttr(attrs, 'cx') ?? 0);
    const cy = Number(readAttr(attrs, 'cy') ?? 0);
    const r = Number(readAttr(attrs, 'r') ?? 0);
    const fill = readAttr(attrs, 'fill') || 'currentColor';
    if (r > 0) circles.push({ cx, cy, r, fill });
  }

  const pathRe = /<path\s+([^>]+?)\/?\s*>/gi;
  while ((match = pathRe.exec(svgAsset)) !== null) {
    const attrs = match[1];
    const d = readAttr(attrs, 'd');
    if (!d) continue;
    const stroke = readAttr(attrs, 'stroke') || 'currentColor';
    const strokeWidth = Number(readAttr(attrs, 'stroke-width') ?? 3) || 3;
    const fill = readAttr(attrs, 'fill') || 'none';
    paths.push({ d, stroke, strokeWidth, fill });
  }

  if (rects.length === 0 && circles.length === 0 && paths.length === 0) {
    return null;
  }

  return { viewBox, rects, circles, paths };
}
