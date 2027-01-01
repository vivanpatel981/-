/**
 * Pure HTML5 Canvas renderer for Glyphink.
 * Supports multi-language Google/Noto font stacks, RTL text direction,
 * geometric flat compositions (zero gradients), multiple independent text layers
 * with free X/Y placement, and crisp PNG/WebP/JPG export.
 */

import type { BackgroundLayer, BackgroundSeed } from './normalize-dedupe';
import { detectScript } from './font-transforms';

export type AspectRatioKey = '1:1' | '16:9' | '9:16';
export type CanvasBackgroundMode = 'preset' | 'ai' | 'gallery' | 'camera';
export type CanvasTextEffect = 'none' | 'outline' | 'shadow' | 'glow';
export type CanvasPositionPreset = 'top-left' | 'center' | 'bottom-right' | 'custom';

export interface CanvasTextLayer {
  id: string;
  text: string;
  xPercent: number; // 8..92
  yPercent: number; // 8..92
  positionPreset?: CanvasPositionPreset;
  fontFamily: string;
  fontWeight: number;
  fontSize: number;
  textColor: string;
  accentEffectColor: string;
  effect: CanvasTextEffect;
  textAlign: 'left' | 'center' | 'right' | 'auto';
}

export interface CanvasRenderOptions {
  text: string;
  aspectRatio: AspectRatioKey;
  fontFamily: string;
  fontWeight: number;
  fontSize: number; // relative base scale 24..200
  textColor: string;
  accentEffectColor: string;
  effect: CanvasTextEffect;
  textAlign: 'left' | 'center' | 'right' | 'auto';
  padding: number; // 24..220
  lineHeight: number; // 0.95..2.0
  bgMode: CanvasBackgroundMode;
  bgColor: string; // #RRGGBB or 'transparent'
  xPercent?: number;
  yPercent?: number;
  layers?: CanvasTextLayer[];
  aiScene?: BackgroundSeed | null;
  canvasKeywords?: string[];
  imageElement?: HTMLImageElement | null;
  bgDim?: number; // 0..0.75 flat dark overlay for readability over detailed images
  showWatermark?: boolean; // subtle corner micro-mark (default true)
  exportTransparentChecker?: boolean;
}

export interface CanvasFontOption {
  id: string;
  label: string;
  family: string;
  group: 'Display' | 'Editorial' | 'Script' | 'Multi-Language';
  sample: string;
  weight: number;
}

export const CANVAS_FONT_OPTIONS: CanvasFontOption[] = [
  { id: 'bricolage', label: 'Bricolage Grotesque', family: '"Bricolage Grotesque", sans-serif', group: 'Display', sample: 'Bold Studio Type', weight: 700 },
  { id: 'anton', label: 'Anton', family: '"Anton", sans-serif', group: 'Display', sample: 'IMPACT HEADLINE', weight: 400 },
  { id: 'oswald', label: 'Oswald', family: '"Oswald", sans-serif', group: 'Display', sample: 'Condensed Poster', weight: 700 },
  { id: 'syne', label: 'Syne', family: '"Syne", sans-serif', group: 'Display', sample: 'Modern Creative', weight: 700 },
  { id: 'righteous', label: 'Righteous', family: '"Righteous", sans-serif', group: 'Display', sample: 'Retro Geometric', weight: 400 },
  { id: 'monoton', label: 'Monoton', family: '"Monoton", sans-serif', group: 'Display', sample: 'STRIPE DISPLAY', weight: 400 },
  { id: 'press-start', label: 'Press Start 2P', family: '"Press Start 2P", monospace', group: 'Display', sample: 'PIXEL MODE', weight: 400 },
  { id: 'creepster', label: 'Creepster', family: '"Creepster", cursive', group: 'Display', sample: 'HORROR TITLE', weight: 400 },
  { id: 'playfair', label: 'Playfair Display', family: '"Playfair Display", serif', group: 'Editorial', sample: 'Timeless Serif', weight: 700 },
  { id: 'cormorant', label: 'Cormorant Garamond', family: '"Cormorant Garamond", serif', group: 'Editorial', sample: 'Fine Editorial', weight: 700 },
  { id: 'cinzel', label: 'Cinzel', family: '"Cinzel", serif', group: 'Editorial', sample: 'CLASSICAL STONE', weight: 700 },
  { id: 'abril', label: 'Abril Fatface', family: '"Abril Fatface", serif', group: 'Editorial', sample: 'Bold Contrast', weight: 400 },
  { id: 'pacifico', label: 'Pacifico', family: '"Pacifico", cursive', group: 'Script', sample: 'Brush Signature', weight: 400 },
  { id: 'lobster', label: 'Lobster', family: '"Lobster", cursive', group: 'Script', sample: 'Classic Script', weight: 400 },
  { id: 'caveat', label: 'Caveat', family: '"Caveat", cursive', group: 'Script', sample: 'Natural Handwriting', weight: 700 },
  { id: 'permanent-marker', label: 'Permanent Marker', family: '"Permanent Marker", cursive', group: 'Script', sample: 'Marker Sketch', weight: 400 },
  { id: 'noto-devanagari', label: 'Noto Sans Devanagari (Hindi)', family: '"Noto Sans Devanagari", sans-serif', group: 'Multi-Language', sample: 'नमस्ते डिज़ाइनर', weight: 700 },
  { id: 'noto-gurmukhi', label: 'Noto Sans Gurmukhi (Punjabi)', family: '"Noto Sans Gurmukhi", sans-serif', group: 'Multi-Language', sample: 'ਸਤਿ ਸ੍ਰੀ ਅਕਾਲ', weight: 700 },
  { id: 'noto-arabic', label: 'Noto Sans Arabic (Arabic / Urdu)', family: '"Noto Sans Arabic", sans-serif', group: 'Multi-Language', sample: 'أهلاً بالمصمم', weight: 700 },
  { id: 'noto-bengali', label: 'Noto Sans Bengali', family: '"Noto Sans Bengali", sans-serif', group: 'Multi-Language', sample: 'নমস্কার ডিজাইনার', weight: 700 },
  { id: 'noto-tamil', label: 'Noto Sans Tamil', family: '"Noto Sans Tamil", sans-serif', group: 'Multi-Language', sample: 'வணக்கம்', weight: 700 },
  { id: 'noto-telugu', label: 'Noto Sans Telugu', family: '"Noto Sans Telugu", sans-serif', group: 'Multi-Language', sample: 'నమస్కారం', weight: 700 },
  { id: 'noto-sc', label: 'Noto Sans SC (Chinese)', family: '"Noto Sans SC", sans-serif', group: 'Multi-Language', sample: '你好 设计师', weight: 700 },
  { id: 'noto-jp', label: 'Noto Sans JP (Japanese)', family: '"Noto Sans JP", sans-serif', group: 'Multi-Language', sample: 'こんにちは', weight: 700 },
  { id: 'noto-kr', label: 'Noto Sans KR (Korean)', family: '"Noto Sans KR", sans-serif', group: 'Multi-Language', sample: '안녕하세요', weight: 700 },
];

export const SOLID_BG_PRESETS: Array<{ label: string; value: string; suggestedText: string; isGreenScreen?: boolean }> = [
  { label: 'Green Screen', value: '#00FF00', suggestedText: '#111110', isGreenScreen: true },
  { label: 'Transparent', value: 'transparent', suggestedText: '#111110' },
  { label: 'Paper White', value: '#FFFFFF', suggestedText: '#111110' },
  { label: 'Studio Black', value: '#111110', suggestedText: '#FFFFFF' },
  { label: 'Cobalt Blue', value: '#1D4ED8', suggestedText: '#FFFFFF' },
  { label: 'Crimson Ink', value: '#B91C1C', suggestedText: '#FFFFFF' },
  { label: 'Forest Green', value: '#166534', suggestedText: '#FFFFFF' },
  { label: 'Warm Ochre', value: '#D97706', suggestedText: '#111110' },
  { label: 'Slate Navy', value: '#0F172A', suggestedText: '#F8FAFC' },
  { label: 'Stone Grey', value: '#E4E4DF', suggestedText: '#111110' },
];

export function clampPositionPercent(value: number, min = 8, max = 92): number {
  if (!Number.isFinite(value)) return 50;
  return Math.round(Math.max(min, Math.min(max, value)) * 10) / 10;
}

export function getPresetPositionCoords(
  preset: Exclude<CanvasPositionPreset, 'custom'>
): { xPercent: number; yPercent: number } {
  switch (preset) {
    case 'top-left':
      return { xPercent: 18, yPercent: 18 };
    case 'bottom-right':
      return { xPercent: 82, yPercent: 82 };
    case 'center':
    default:
      return { xPercent: 50, yPercent: 50 };
  }
}

export function resolveRenderLayers(options: CanvasRenderOptions): CanvasTextLayer[] {
  if (Array.isArray(options.layers) && options.layers.length > 0) {
    return options.layers.map((layer, idx) => ({
      ...layer,
      id: layer.id || `layer_${idx + 1}`,
      xPercent: clampPositionPercent(layer.xPercent),
      yPercent: clampPositionPercent(layer.yPercent),
    }));
  }
  return [
    {
      id: 'layer-1',
      text: options.text,
      xPercent: clampPositionPercent(options.xPercent ?? 50),
      yPercent: clampPositionPercent(options.yPercent ?? 50),
      positionPreset:
        (options.xPercent === undefined || options.xPercent === 50) &&
        (options.yPercent === undefined || options.yPercent === 50)
          ? 'center'
          : 'custom',
      fontFamily: options.fontFamily,
      fontWeight: options.fontWeight,
      fontSize: options.fontSize,
      textColor: options.textColor,
      accentEffectColor: options.accentEffectColor,
      effect: options.effect,
      textAlign: options.textAlign,
    },
  ];
}

export function shouldWatermarkShiftLeft(layers: CanvasTextLayer[]): boolean {
  return layers.some(
    (layer) =>
      clampPositionPercent(layer.xPercent) >= 58 && clampPositionPercent(layer.yPercent) >= 72
  );
}

export function hitTestTextLayer(
  layers: CanvasTextLayer[],
  pointerXPercent: number,
  pointerYPercent: number
): string | null {
  if (layers.length === 0) return null;
  if (layers.length === 1) return layers[0].id;
  let bestId = layers[0].id;
  let bestDist = Infinity;
  for (const layer of layers) {
    const dx = layer.xPercent - pointerXPercent;
    const dy = layer.yPercent - pointerYPercent;
    const dist = Math.hypot(dx, dy);
    if (dist < bestDist) {
      bestDist = dist;
      bestId = layer.id;
    }
  }
  return bestId;
}

export function computeLayerAnchorAndStartY(params: {
  width: number;
  height: number;
  pad: number;
  xPercent: number;
  yPercent: number;
  resolvedAlign: 'left' | 'center' | 'right';
  maxLineWidth: number;
  lineH: number;
  lineCount: number;
}): { anchorX: number; startY: number } {
  const { width, height, pad, xPercent, yPercent, resolvedAlign, maxLineWidth, lineH, lineCount } =
    params;
  const totalBlockH = lineCount * lineH;
  const clampedX = clampPositionPercent(xPercent);
  const clampedY = clampPositionPercent(yPercent);
  const isDefaultCenter = Math.abs(clampedX - 50) < 0.25 && Math.abs(clampedY - 50) < 0.25;

  if (isDefaultCenter) {
    const anchorX =
      resolvedAlign === 'left'
        ? pad
        : resolvedAlign === 'right'
          ? width - pad
          : width / 2;
    const startY = (height - totalBlockH) / 2 + lineH / 2;
    return { anchorX, startY };
  }

  const rawY = (clampedY / 100) * height;
  const minCenterY = pad + totalBlockH / 2;
  const maxCenterY = height - pad - totalBlockH / 2;
  const centerY =
    minCenterY <= maxCenterY
      ? Math.max(minCenterY, Math.min(maxCenterY, rawY))
      : height / 2;
  const startY = centerY - totalBlockH / 2 + lineH / 2;

  const rawX = (clampedX / 100) * width;
  const boundedW = Math.min(maxLineWidth, Math.max(40, width - pad * 2));
  let anchorX = rawX;
  if (resolvedAlign === 'center') {
    const minCx = pad + boundedW / 2;
    const maxCx = width - pad - boundedW / 2;
    anchorX = minCx <= maxCx ? Math.max(minCx, Math.min(maxCx, rawX)) : width / 2;
  } else if (resolvedAlign === 'left') {
    const minLx = pad;
    const maxLx = Math.max(pad, width - pad - boundedW);
    anchorX = Math.max(minLx, Math.min(maxLx, rawX - boundedW / 2));
  } else {
    const minRx = Math.min(width - pad, pad + boundedW);
    const maxRx = width - pad;
    anchorX = Math.max(minRx, Math.min(maxRx, rawX + boundedW / 2));
  }

  return { anchorX, startY };
}

export function getCanvasDimensions(aspectRatio: AspectRatioKey): { width: number; height: number } {
  switch (aspectRatio) {
    case '16:9':
      return { width: 1920, height: 1080 };
    case '9:16':
      return { width: 1080, height: 1920 };
    case '1:1':
    default:
      return { width: 1080, height: 1080 };
  }
}

export function buildCompositeFontStack(selectedFamily: string, text: string): string {
  const script = detectScript(text);
  const fallbacks = [
    script.hasNonLatin ? script.recommendedFontStack : null,
    '"Noto Sans Devanagari"',
    '"Noto Sans Gurmukhi"',
    '"Noto Sans Arabic"',
    '"Noto Sans Bengali"',
    '"Noto Sans Tamil"',
    '"Noto Sans Telugu"',
    '"Noto Sans SC"',
    '"Noto Sans JP"',
    '"Noto Sans KR"',
    '"DM Sans"',
    'sans-serif',
  ].filter(Boolean);
  return `${selectedFamily}, ${fallbacks.join(', ')}`;
}

/**
 * Pure line-wrapper usable in unit tests without a live Canvas element.
 */
export function wrapTextLines(
  text: string,
  maxWidth: number,
  measure: (segment: string) => number
): string[] {
  if (!text) return [];
  const paragraphs = text.split(/\r?\n/);
  const result: string[] = [];

  for (const para of paragraphs) {
    if (!para.trim()) {
      result.push('');
      continue;
    }
    const words = para.split(/\s+/);
    let current = '';

    for (const word of words) {
      const candidate = current ? `${current} ${word}` : word;
      if (measure(candidate) <= maxWidth) {
        current = candidate;
      } else {
        if (current) {
          result.push(current);
          current = word;
        } else {
          let chunk = '';
          for (const ch of Array.from(word)) {
            if (measure(chunk + ch) <= maxWidth) {
              chunk += ch;
            } else {
              if (chunk) result.push(chunk);
              chunk = ch;
            }
          }
          current = chunk;
        }
      }
    }
    if (current) result.push(current);
  }
  return result;
}

export function isDarkHexColor(hex: string | undefined | null, fallbackDark = true): boolean {
  if (!hex || hex === 'transparent') return fallbackDark;
  const clean = hex.trim().replace(/^#/, '');
  const full =
    clean.length === 3
      ? `${clean[0]}${clean[0]}${clean[1]}${clean[1]}${clean[2]}${clean[2]}`
      : clean;
  if (!/^[0-9a-fA-F]{6}$/.test(full)) return fallbackDark;
  const r = parseInt(full.slice(0, 2), 16) / 255;
  const g = parseInt(full.slice(2, 4), 16) / 255;
  const b = parseInt(full.slice(4, 6), 16) / 255;
  const luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return luminance < 0.56;
}

export function getWatermarkInkColor(options: Pick<CanvasRenderOptions, 'bgMode' | 'bgColor' | 'aiScene' | 'bgDim'>): string {
  const dimAlpha = Math.max(0, Math.min(0.75, Number(options.bgDim) || 0));
  if (dimAlpha >= 0.35) return '#FFFFFF';
  if (options.bgMode === 'gallery' || options.bgMode === 'camera') return '#FFFFFF';
  if (options.bgMode === 'ai' && options.aiScene) {
    return isDarkHexColor(options.aiScene.baseColor, true) ? '#FFFFFF' : '#111110';
  }
  if (options.bgColor === 'transparent') return '#111110';
  return isDarkHexColor(options.bgColor, false) ? '#FFFFFF' : '#111110';
}

function drawCoverImage(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  width: number,
  height: number
) {
  if (!img.complete || img.naturalWidth <= 0 || img.naturalHeight <= 0) return false;
  try {
    const imgRatio = img.naturalWidth / img.naturalHeight;
    const canvasRatio = width / Math.max(1, height);
    let drawW = width;
    let drawH = height;
    let offsetX = 0;
    let offsetY = 0;
    if (imgRatio > canvasRatio) {
      drawH = height;
      drawW = height * imgRatio;
      offsetX = (width - drawW) / 2;
    } else {
      drawW = width;
      drawH = width / imgRatio;
      offsetY = (height - drawH) / 2;
    }
    ctx.drawImage(img, offsetX, offsetY, drawW, drawH);
    return true;
  } catch {
    return false;
  }
}

function drawBackgroundLayer(
  ctx: CanvasRenderingContext2D,
  layer: BackgroundLayer,
  width: number,
  height: number
) {
  const minSide = Math.min(width, height);
  const cx = (layer.x / 100) * width;
  const cy = (layer.y / 100) * height;
  const sizePx = (layer.size / 100) * minSide;
  const heightPx = layer.height ? (layer.height / 100) * minSide : sizePx;

  ctx.save();
  ctx.globalAlpha = Math.max(0.05, Math.min(1, layer.opacity));
  ctx.translate(cx, cy);
  if (layer.rotation) {
    ctx.rotate((layer.rotation * Math.PI) / 180);
  }
  ctx.fillStyle = layer.color;
  ctx.strokeStyle = layer.color;

  switch (layer.kind) {
    case 'circle': {
      ctx.beginPath();
      ctx.arc(0, 0, sizePx / 2, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'ring': {
      ctx.lineWidth = Math.max(2, (layer.strokeWidth || 4) * (minSide / 500));
      ctx.beginPath();
      ctx.arc(0, 0, sizePx / 2, 0, Math.PI * 2);
      ctx.stroke();
      break;
    }
    case 'rect': {
      ctx.fillRect(-sizePx / 2, -heightPx / 2, sizePx, heightPx);
      break;
    }
    case 'line': {
      ctx.lineWidth = Math.max(2, (layer.strokeWidth || 3) * (minSide / 500));
      ctx.beginPath();
      ctx.moveTo(-sizePx / 2, 0);
      ctx.lineTo(sizePx / 2, 0);
      ctx.stroke();
      break;
    }
    case 'diamond': {
      ctx.rotate(Math.PI / 4);
      ctx.fillRect(-sizePx / 2, -sizePx / 2, sizePx, sizePx);
      break;
    }
    case 'arch': {
      ctx.beginPath();
      ctx.arc(0, 0, sizePx / 2, Math.PI, 0, false);
      ctx.lineTo(sizePx / 2, heightPx / 2);
      ctx.lineTo(-sizePx / 2, heightPx / 2);
      ctx.closePath();
      ctx.fill();
      break;
    }
    case 'dots': {
      const cols = 4;
      const spacing = sizePx / cols;
      const r = Math.max(2, spacing * 0.16);
      for (let row = 0; row < cols; row++) {
        for (let col = 0; col < cols; col++) {
          ctx.beginPath();
          ctx.arc(
            (col - (cols - 1) / 2) * spacing,
            (row - (cols - 1) / 2) * spacing,
            r,
            0,
            Math.PI * 2
          );
          ctx.fill();
        }
      }
      break;
    }
  }
  ctx.restore();
}

export function drawAiSceneBackground(
  ctx: CanvasRenderingContext2D,
  scene: BackgroundSeed,
  width: number,
  height: number
) {
  ctx.fillStyle = scene.baseColor || '#111110';
  ctx.fillRect(0, 0, width, height);

  ctx.save();
  ctx.strokeStyle = scene.accentColor;
  ctx.fillStyle = scene.accentColor;
  if (scene.patternType === 'grid') {
    ctx.globalAlpha = 0.16;
    ctx.lineWidth = Math.max(1.5, Math.min(width, height) / 480);
    const step = Math.round(Math.min(width, height) / 10);
    for (let x = step; x < width; x += step) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, height);
      ctx.stroke();
    }
    for (let y = step; y < height; y += step) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(width, y);
      ctx.stroke();
    }
  } else if (scene.patternType === 'diagonal') {
    ctx.globalAlpha = 0.14;
    ctx.lineWidth = Math.max(2, Math.min(width, height) / 220);
    const step = Math.round(Math.min(width, height) / 9);
    for (let i = -height; i < width + height; i += step) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i - height, height);
      ctx.stroke();
    }
  } else if (scene.patternType === 'dots') {
    ctx.globalAlpha = 0.22;
    const step = Math.round(Math.min(width, height) / 14);
    const r = Math.max(2, step * 0.08);
    for (let x = step / 2; x < width; x += step) {
      for (let y = step / 2; y < height; y += step) {
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
  ctx.restore();

  for (const layer of scene.layers.slice(0, 24)) {
    drawBackgroundLayer(ctx, layer, width, height);
  }
}

export function renderFontCanvas(
  canvas: HTMLCanvasElement,
  options: CanvasRenderOptions
): { width: number; height: number } {
  const { width, height } = getCanvasDimensions(options.aspectRatio);
  if (canvas.width !== width) canvas.width = width;
  if (canvas.height !== height) canvas.height = height;

  const ctx = canvas.getContext('2d');
  if (!ctx) return { width, height };

  ctx.clearRect(0, 0, width, height);

  // 1. Background rendering
  let drewImage = false;
  if ((options.bgMode === 'gallery' || options.bgMode === 'camera') && options.imageElement) {
    drewImage = drawCoverImage(ctx, options.imageElement, width, height);
  }
  if (!drewImage) {
    if (options.bgMode === 'ai' && options.aiScene) {
      drawAiSceneBackground(ctx, options.aiScene, width, height);
    } else if (options.bgColor === 'transparent') {
      if (options.exportTransparentChecker) {
        const tile = 36;
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, width, height);
        ctx.fillStyle = '#e4e4df';
        for (let y = 0; y < height; y += tile) {
          for (let x = 0; x < width; x += tile) {
            if (((x / tile) + (y / tile)) % 2 === 0) {
              ctx.fillRect(x, y, tile, tile);
            }
          }
        }
      }
    } else {
      ctx.fillStyle = options.bgColor || '#FFFFFF';
      ctx.fillRect(0, 0, width, height);
    }
  }

  // Optional flat background dim overlay for crisp text readability over detailed images
  const dimAlpha = Math.max(0, Math.min(0.75, Number(options.bgDim) || 0));
  if (dimAlpha > 0 && (drewImage || options.bgMode === 'ai' || options.bgColor !== 'transparent')) {
    ctx.save();
    ctx.fillStyle = `rgba(17, 17, 16, ${dimAlpha.toFixed(2)})`;
    ctx.fillRect(0, 0, width, height);
    ctx.restore();
  }

  // 2. Render each independent text layer inside safe bounds
  const pad = Math.max(24, Math.min(260, options.padding));
  const maxTextWidth = Math.max(200, width - pad * 2);
  const scaleFactor = Math.min(width, height) / 1080;
  const layers = resolveRenderLayers(options);

  for (let layerIdx = 0; layerIdx < layers.length; layerIdx++) {
    const layer = layers[layerIdx];
    const textToDraw = layer.text.trim() || (layerIdx === 0 ? 'Glyphink' : '');
    if (!textToDraw) continue;

    const script = detectScript(textToDraw);
    const resolvedAlign =
      layer.textAlign === 'auto'
        ? script.isRtl
          ? 'right'
          : 'center'
        : layer.textAlign;

    const computedFontSize = Math.round(layer.fontSize * scaleFactor);
    const fontStack = buildCompositeFontStack(layer.fontFamily, textToDraw);

    ctx.save();
    ctx.font = `${layer.fontWeight} ${computedFontSize}px ${fontStack}`;
    ctx.textBaseline = 'middle';
    ctx.textAlign = resolvedAlign;

    if ('direction' in ctx) {
      (ctx as CanvasRenderingContext2D & { direction: string }).direction = script.isRtl
        ? 'rtl'
        : 'ltr';
    }

    const lines = wrapTextLines(textToDraw, maxTextWidth, (s) => ctx.measureText(s).width);
    const maxLineWidth = Math.max(
      40,
      ...lines.map((line) => ctx.measureText(line).width)
    );
    const lineH = computedFontSize * options.lineHeight;
    const { anchorX, startY } = computeLayerAnchorAndStartY({
      width,
      height,
      pad,
      xPercent: layer.xPercent,
      yPercent: layer.yPercent,
      resolvedAlign,
      maxLineWidth,
      lineH,
      lineCount: lines.length,
    });

    lines.forEach((line, i) => {
      const y = startY + i * lineH;

      if (layer.effect === 'shadow') {
        ctx.shadowColor = 'rgba(0, 0, 0, 0.45)';
        ctx.shadowBlur = 0;
        ctx.shadowOffsetX = Math.max(3, Math.round(computedFontSize * 0.06));
        ctx.shadowOffsetY = Math.max(3, Math.round(computedFontSize * 0.06));
      } else if (layer.effect === 'glow') {
        ctx.shadowColor = layer.accentEffectColor || '#3B82F6';
        ctx.shadowBlur = Math.max(12, Math.round(computedFontSize * 0.32));
        ctx.shadowOffsetX = 0;
        ctx.shadowOffsetY = 0;
      } else {
        ctx.shadowColor = 'transparent';
        ctx.shadowBlur = 0;
        ctx.shadowOffsetX = 0;
        ctx.shadowOffsetY = 0;
      }

      const kwJoined = (options.canvasKeywords || []).join(' ').toLowerCase();
      const has3dDepth =
        kwJoined.includes('3d') ||
        kwJoined.includes('extrude') ||
        kwJoined.includes('depth') ||
        kwJoined.includes('block');

      if (has3dDepth) {
        ctx.save();
        ctx.shadowColor = 'transparent';
        ctx.fillStyle = layer.accentEffectColor || '#1D4ED8';
        const steps = 4;
        for (let s = steps; s >= 1; s--) {
          const offset = Math.round(s * Math.max(2, computedFontSize * 0.025));
          ctx.fillText(line, anchorX + offset, y + offset);
        }
        ctx.restore();
      }

      if (layer.effect === 'outline') {
        ctx.lineWidth = Math.max(4, Math.round(computedFontSize * 0.12));
        ctx.lineJoin = 'round';
        ctx.strokeStyle = layer.accentEffectColor || '#111110';
        ctx.strokeText(line, anchorX, y);
      }

      ctx.fillStyle = layer.textColor || '#111110';
      ctx.fillText(line, anchorX, y);
    });

    ctx.restore();
  }

  // 3. Subtle corner micro-mark (shifts to bottom-left automatically if text occupies bottom-right)
  if (options.showWatermark !== false) {
    const minDim = Math.min(width, height);
    const wmFontSize = Math.max(14, Math.round(scaleFactor * 22));
    const safePad = Math.max(26, Math.round(minDim * 0.032));
    const dotRadius = Math.max(2.2, wmFontSize * 0.16);
    const gap = Math.max(6, wmFontSize * 0.42);
    const wmInk = getWatermarkInkColor(options);
    const shiftLeft = shouldWatermarkShiftLeft(layers);

    ctx.save();
    ctx.globalAlpha = 0.26;
    ctx.fillStyle = wmInk;
    ctx.shadowColor = 'transparent';
    ctx.shadowBlur = 0;
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = 0;
    ctx.font = `600 ${wmFontSize}px "DM Sans", sans-serif`;
    ctx.textBaseline = 'bottom';
    if ('direction' in ctx) {
      (ctx as CanvasRenderingContext2D & { direction: string }).direction = 'ltr';
    }
    const label = 'Glyphink';
    const textWidth = ctx.measureText(label).width;
    const textY = height - safePad;

    if (shiftLeft) {
      ctx.textAlign = 'left';
      const dotX = safePad + dotRadius;
      const textX = safePad + dotRadius * 2 + gap;
      ctx.beginPath();
      ctx.arc(dotX, textY - wmFontSize * 0.46, dotRadius, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillText(label, textX, textY);
    } else {
      ctx.textAlign = 'right';
      const textX = width - safePad;
      ctx.fillText(label, textX, textY);
      ctx.beginPath();
      ctx.arc(
        textX - textWidth - gap - dotRadius,
        textY - wmFontSize * 0.46,
        dotRadius,
        0,
        Math.PI * 2
      );
      ctx.fill();
    }
    ctx.restore();
  }

  return { width, height };
}

export const renderCanvas = renderFontCanvas;
