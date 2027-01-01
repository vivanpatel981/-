/**
 * Pure SVG generator and ZIP batch export utility (PNG + SVG).
 * Strictly zero gradients in SVG output, matching Text Forge's visual language.
 */

import JSZip from 'jszip';
import {
  buildCompositeFontStack,
  computeLayerAnchorAndStartY,
  getCanvasDimensions,
  getWatermarkInkColor,
  renderFontCanvas,
  resolveRenderLayers,
  shouldWatermarkShiftLeft,
  wrapTextLines,
  type CanvasRenderOptions,
} from './canvas-renderer';
import { detectScript } from './font-transforms';
import type { BackgroundLayer, BackgroundSeed } from './normalize-dedupe';

export interface BatchExportEntry {
  stem: string;
  options: CanvasRenderOptions;
  /** Optional data URL (e.g. from gallery, camera, or Google Drive) to embed inside SVG. */
  imageDataUrl?: string | null;
}

export interface ZipFilePayload {
  path: string;
  data: Blob | Uint8Array | string;
}

export function generateSafeFilename(raw: string, fallback = 'design'): string {
  const cleaned = raw
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  return cleaned || fallback;
}

export function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function renderSvgLayer(layer: BackgroundLayer, width: number, height: number): string {
  const minSide = Math.min(width, height);
  const cx = (layer.x / 100) * width;
  const cy = (layer.y / 100) * height;
  const sizePx = (layer.size / 100) * minSide;
  const heightPx = layer.height ? (layer.height / 100) * minSide : sizePx;
  const opacity = Math.max(0.05, Math.min(1, layer.opacity)).toFixed(2);
  const rotation = layer.rotation ? ` rotate(${layer.rotation})` : '';
  const transform = `translate(${cx.toFixed(1)} ${cy.toFixed(1)})${rotation}`;
  const color = escapeXml(layer.color);

  switch (layer.kind) {
    case 'circle':
      return `<circle cx="0" cy="0" r="${(sizePx / 2).toFixed(1)}" fill="${color}" fill-opacity="${opacity}" transform="${transform}" />`;
    case 'ring': {
      const sw = Math.max(2, (layer.strokeWidth || 4) * (minSide / 500)).toFixed(1);
      return `<circle cx="0" cy="0" r="${(sizePx / 2).toFixed(1)}" fill="none" stroke="${color}" stroke-opacity="${opacity}" stroke-width="${sw}" transform="${transform}" />`;
    }
    case 'rect':
      return `<rect x="${(-sizePx / 2).toFixed(1)}" y="${(-heightPx / 2).toFixed(1)}" width="${sizePx.toFixed(1)}" height="${heightPx.toFixed(1)}" fill="${color}" fill-opacity="${opacity}" transform="${transform}" />`;
    case 'line': {
      const sw = Math.max(2, (layer.strokeWidth || 3) * (minSide / 500)).toFixed(1);
      return `<line x1="${(-sizePx / 2).toFixed(1)}" y1="0" x2="${(sizePx / 2).toFixed(1)}" y2="0" stroke="${color}" stroke-opacity="${opacity}" stroke-width="${sw}" transform="${transform}" />`;
    }
    case 'diamond':
      return `<rect x="${(-sizePx / 2).toFixed(1)}" y="${(-sizePx / 2).toFixed(1)}" width="${sizePx.toFixed(1)}" height="${sizePx.toFixed(1)}" fill="${color}" fill-opacity="${opacity}" transform="${transform} rotate(45)" />`;
    case 'arch': {
      const r = sizePx / 2;
      const h = heightPx / 2;
      const d = `M ${(-r).toFixed(1)} 0 A ${r.toFixed(1)} ${r.toFixed(1)} 0 0 1 ${r.toFixed(1)} 0 L ${r.toFixed(1)} ${h.toFixed(1)} L ${(-r).toFixed(1)} ${h.toFixed(1)} Z`;
      return `<path d="${d}" fill="${color}" fill-opacity="${opacity}" transform="${transform}" />`;
    }
    case 'dots': {
      const cols = 4;
      const spacing = sizePx / cols;
      const r = Math.max(2, spacing * 0.16);
      const circles: string[] = [];
      for (let row = 0; row < cols; row++) {
        for (let col = 0; col < cols; col++) {
          const dx = (col - (cols - 1) / 2) * spacing;
          const dy = (row - (cols - 1) / 2) * spacing;
          circles.push(
            `<circle cx="${dx.toFixed(1)}" cy="${dy.toFixed(1)}" r="${r.toFixed(1)}" fill="${color}" fill-opacity="${opacity}" />`
          );
        }
      }
      return `<g transform="${transform}">${circles.join('')}</g>`;
    }
  }
}

function renderSvgAiBackground(scene: BackgroundSeed, width: number, height: number): string {
  const parts: string[] = [];
  const baseColor = escapeXml(scene.baseColor || '#111110');
  const accent = escapeXml(scene.accentColor || '#1d4ed8');
  parts.push(`<rect x="0" y="0" width="${width}" height="${height}" fill="${baseColor}" />`);

  if (scene.patternType === 'grid') {
    const step = Math.round(Math.min(width, height) / 10);
    const sw = Math.max(1.5, Math.min(width, height) / 480).toFixed(1);
    for (let x = step; x < width; x += step) {
      parts.push(`<line x1="${x}" y1="0" x2="${x}" y2="${height}" stroke="${accent}" stroke-opacity="0.16" stroke-width="${sw}" />`);
    }
    for (let y = step; y < height; y += step) {
      parts.push(`<line x1="0" y1="${y}" x2="${width}" y2="${y}" stroke="${accent}" stroke-opacity="0.16" stroke-width="${sw}" />`);
    }
  } else if (scene.patternType === 'diagonal') {
    const step = Math.round(Math.min(width, height) / 9);
    const sw = Math.max(2, Math.min(width, height) / 220).toFixed(1);
    for (let i = -height; i < width + height; i += step) {
      parts.push(`<line x1="${i}" y1="0" x2="${i - height}" y2="${height}" stroke="${accent}" stroke-opacity="0.14" stroke-width="${sw}" />`);
    }
  } else if (scene.patternType === 'dots') {
    const step = Math.round(Math.min(width, height) / 14);
    const r = Math.max(2, step * 0.08).toFixed(1);
    for (let x = step / 2; x < width; x += step) {
      for (let y = step / 2; y < height; y += step) {
        parts.push(`<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${r}" fill="${accent}" fill-opacity="0.22" />`);
      }
    }
  }

  for (const layer of scene.layers.slice(0, 24)) {
    parts.push(renderSvgLayer(layer, width, height));
  }
  return parts.join('\n  ');
}

export function renderDesignToSvg(
  options: CanvasRenderOptions,
  imageDataUrl?: string | null
): string {
  const { width, height } = getCanvasDimensions(options.aspectRatio);
  const pad = Math.max(24, Math.min(260, options.padding));
  const maxTextWidth = Math.max(200, width - pad * 2);
  const scaleFactor = Math.min(width, height) / 1080;
  const layers = resolveRenderLayers(options);

  const defsParts: string[] = [];
  const allTextNodes: string[] = [];

  layers.forEach((layer, idx) => {
    const textToDraw = layer.text.trim() || (idx === 0 ? 'Glyphink' : '');
    if (!textToDraw) return;

    const script = detectScript(textToDraw);
    const resolvedAlign =
      layer.textAlign === 'auto' ? (script.isRtl ? 'right' : 'center') : layer.textAlign;
    const computedFontSize = Math.round(layer.fontSize * scaleFactor);
    const fontStack = buildCompositeFontStack(layer.fontFamily, textToDraw);
    const approxCharWidth = computedFontSize * 0.56;
    const lines = wrapTextLines(textToDraw, maxTextWidth, (s) => s.length * approxCharWidth);
    const maxLineWidth = Math.max(40, ...lines.map((l) => l.length * approxCharWidth));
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
    const textAnchor = resolvedAlign === 'left' ? 'start' : resolvedAlign === 'right' ? 'end' : 'middle';

    let filterAttr = '';
    if (layer.effect === 'glow') {
      const glowId = `glyphink-glow-${idx}`;
      const glowColor = escapeXml(layer.accentEffectColor || '#3B82F6');
      const stdDev = Math.max(6, Math.round(computedFontSize * 0.16));
      defsParts.push(
        `<filter id="${glowId}" x="-30%" y="-30%" width="160%" height="160%">
      <feDropShadow dx="0" dy="0" stdDeviation="${stdDev}" flood-color="${glowColor}" flood-opacity="0.85" />
    </filter>`
      );
      filterAttr = ` filter="url(#${glowId})"`;
    } else if (layer.effect === 'shadow') {
      const shadowId = `glyphink-shadow-${idx}`;
      const offset = Math.max(3, Math.round(computedFontSize * 0.06));
      defsParts.push(
        `<filter id="${shadowId}" x="-20%" y="-20%" width="140%" height="140%">
      <feDropShadow dx="${offset}" dy="${offset}" stdDeviation="0" flood-color="#000000" flood-opacity="0.45" />
    </filter>`
      );
      filterAttr = ` filter="url(#${shadowId})"`;
    }

    const strokeAttrs =
      layer.effect === 'outline'
        ? ` stroke="${escapeXml(layer.accentEffectColor || '#111110')}" stroke-width="${Math.max(4, Math.round(computedFontSize * 0.12))}" stroke-linejoin="round" paint-order="stroke fill"`
        : '';

    for (let i = 0; i < lines.length; i++) {
      const y = (startY + i * lineH).toFixed(1);
      allTextNodes.push(
        `<text x="${anchorX.toFixed(1)}" y="${y}" text-anchor="${textAnchor}" dominant-baseline="central" direction="${script.isRtl ? 'rtl' : 'ltr'}" font-family="${escapeXml(fontStack)}" font-weight="${layer.fontWeight}" font-size="${computedFontSize}" fill="${escapeXml(layer.textColor || '#111110')}"${strokeAttrs}${filterAttr}>${escapeXml(lines[i])}</text>`
      );
    }
  });

  const safeImageHref =
    imageDataUrl && /^(data:image\/|https?:\/\/)/i.test(imageDataUrl.trim())
      ? imageDataUrl.trim()
      : null;

  let bgMarkup = '';
  if ((options.bgMode === 'gallery' || options.bgMode === 'camera') && safeImageHref) {
    bgMarkup = `<image href="${escapeXml(safeImageHref)}" x="0" y="0" width="${width}" height="${height}" preserveAspectRatio="xMidYMid slice" />`;
  } else if (options.bgMode === 'ai' && options.aiScene) {
    bgMarkup = renderSvgAiBackground(options.aiScene, width, height);
  } else if (options.bgColor !== 'transparent') {
    bgMarkup = `<rect x="0" y="0" width="${width}" height="${height}" fill="${escapeXml(options.bgColor || '#FFFFFF')}" />`;
  }

  const dimAlpha =
    typeof options.bgDim === 'number' && options.bgDim > 0
      ? Math.min(0.75, Math.max(0, options.bgDim))
      : 0;
  if (dimAlpha > 0) {
    bgMarkup += `\n  <rect x="0" y="0" width="${width}" height="${height}" fill="#111110" fill-opacity="${dimAlpha.toFixed(2)}" />`;
  }

  const textNodes = allTextNodes.join('\n  ');

  const minDim = Math.min(width, height);
  const wmFontSize = Math.max(14, Math.round(scaleFactor * 22));
  const safePad = Math.max(26, Math.round(minDim * 0.032));
  const wmDotR = Math.max(2.2, wmFontSize * 0.16);
  const wmTextY = height - safePad;
  const wmInk = escapeXml(getWatermarkInkColor(options));
  const shiftLeft = shouldWatermarkShiftLeft(layers);

  let watermarkBlock = '';
  if (options.showWatermark !== false) {
    if (shiftLeft) {
      const wmDotCx = safePad + wmDotR;
      const wmDotCy = wmTextY - Math.round(wmFontSize * 0.34);
      const wmTextX = safePad + Math.round(wmDotR * 2 + Math.max(6, wmFontSize * 0.42));
      watermarkBlock = `\n  <g opacity="0.25" aria-hidden="true">
    <circle cx="${wmDotCx.toFixed(1)}" cy="${wmDotCy}" r="${wmDotR.toFixed(1)}" fill="${wmInk}" />
    <text x="${wmTextX}" y="${wmTextY}" text-anchor="start" font-family="&quot;DM Sans&quot;, sans-serif" font-weight="600" font-size="${wmFontSize}" fill="${wmInk}">Glyphink</text>
  </g>`;
    } else {
      const wmTextX = width - safePad;
      const wmDotCx = wmTextX - Math.round(wmFontSize * 4.4) - wmDotR;
      const wmDotCy = wmTextY - Math.round(wmFontSize * 0.34);
      watermarkBlock = `\n  <g opacity="0.25" aria-hidden="true">
    <circle cx="${wmDotCx}" cy="${wmDotCy}" r="${wmDotR.toFixed(1)}" fill="${wmInk}" />
    <text x="${wmTextX}" y="${wmTextY}" text-anchor="end" font-family="&quot;DM Sans&quot;, sans-serif" font-weight="600" font-size="${wmFontSize}" fill="${wmInk}">Glyphink</text>
  </g>`;
    }
  }

  const defsBlock = defsParts.length ? `\n  <defs>\n    ${defsParts.join('\n    ')}\n  </defs>` : '';

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">${defsBlock}
  ${bgMarkup}
  ${textNodes}${watermarkBlock}
</svg>`;
}

export async function buildZipBlobFromEntries(files: ZipFilePayload[]): Promise<Blob> {
  const zip = new JSZip();
  for (const file of files) {
    zip.file(file.path, file.data);
  }
  return zip.generateAsync({ type: 'blob' });
}

function canvasToPngBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    try {
      canvas.toBlob((blob) => {
        if (blob) resolve(blob);
        else reject(new Error('Could not export this image. Try choosing a local photo.'));
      }, 'image/png');
    } catch {
      reject(new Error('This background image cannot be exported due to browser security limits.'));
    }
  });
}

export async function exportBatchAsZip(
  entries: BatchExportEntry[],
  zipName = 'glyphink-batch-export'
): Promise<{ fileCount: number; zipFilename: string }> {
  if (entries.length === 0) {
    throw new Error('Select at least one item to export.');
  }
  const files: ZipFilePayload[] = [];
  const usedStems = new Map<string, number>();

  for (let i = 0; i < entries.length; i++) {
    const entry = entries[i];
    const baseStem = generateSafeFilename(entry.stem, `design-${i + 1}`);
    const seenCount = usedStems.get(baseStem) || 0;
    usedStems.set(baseStem, seenCount + 1);
    const stem = seenCount === 0 ? baseStem : `${baseStem}-${seenCount + 1}`;

    const offscreen = document.createElement('canvas');
    renderFontCanvas(offscreen, entry.options);
    const pngBlob = await canvasToPngBlob(offscreen);
    const svgString = renderDesignToSvg(entry.options, entry.imageDataUrl);

    files.push({ path: `png/${stem}.png`, data: pngBlob });
    files.push({ path: `svg/${stem}.svg`, data: svgString });
  }

  files.push({
    path: 'README.txt',
    data: [
      'Glyphink Batch Export',
      `Exported items: ${entries.length}`,
      'Formats included:',
      '- png/: High-resolution PNG raster exports',
      '- svg/: Scalable flat SVG vector exports',
      '',
    ].join('\n'),
  });

  const zipBlob = await buildZipBlobFromEntries(files);
  const zipFilename = `${generateSafeFilename(zipName, 'glyphink-export')}.zip`;
  const url = URL.createObjectURL(zipBlob);
  const link = document.createElement('a');
  link.href = url;
  link.download = zipFilename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 5000);

  return { fileCount: entries.length, zipFilename };
}
