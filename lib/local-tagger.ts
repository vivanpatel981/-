/**
 * Pure offline-first local studio tagger and manual geometric backdrop presets for Glyphink.
 */

import type { BackgroundSeed } from './normalize-dedupe';
import type { StudioAssetKind } from './studio-utils';

export interface StudioTagResult {
  title: string;
  theme: string;
  style: string;
  font: string;
  symbols: string[];
  canvas_keywords: string[];
}

export interface ManualBackdropPresetItem {
  id: string;
  title: string;
  keywords: string[];
  scene: BackgroundSeed;
}

export const MANUAL_BACKDROP_PRESETS: ManualBackdropPresetItem[] = [
  {
    id: 'cobalt-grid',
    title: 'Cobalt Grid',
    keywords: ['grid', 'cobalt', 'geometric'],
    scene: {
      baseColor: '#111110',
      accentColor: '#1d4ed8',
      suggestedTextColor: '#ffffff',
      patternType: 'grid',
      prompt: 'cobalt grid',
      layers: [
        { kind: 'rect', x: 18, y: 20, size: 34, color: '#1d4ed8', opacity: 0.14 },
        { kind: 'ring', x: 82, y: 78, size: 28, color: '#1d4ed8', opacity: 0.24 },
        { kind: 'dots', x: 18, y: 80, size: 18, color: '#ffffff', opacity: 0.12 },
      ],
    },
  },
  {
    id: 'paper-minimal',
    title: 'Paper Minimal',
    keywords: ['minimal', 'paper', 'clean'],
    scene: {
      baseColor: '#fafafa',
      accentColor: '#1d4ed8',
      suggestedTextColor: '#111110',
      patternType: 'minimal',
      prompt: 'paper minimal',
      layers: [
        { kind: 'rect', x: 84, y: 18, size: 24, color: '#1d4ed8', opacity: 0.12 },
        { kind: 'ring', x: 16, y: 80, size: 26, color: '#111110', opacity: 0.14 },
      ],
    },
  },
  {
    id: 'crimson-diagonal',
    title: 'Crimson Diagonal',
    keywords: ['diagonal', 'crimson', 'poster'],
    scene: {
      baseColor: '#1f1012',
      accentColor: '#dc2626',
      suggestedTextColor: '#ffffff',
      patternType: 'diagonal',
      prompt: 'crimson diagonal',
      layers: [
        { kind: 'diamond', x: 20, y: 22, size: 22, color: '#dc2626', opacity: 0.18 },
        { kind: 'ring', x: 80, y: 76, size: 30, color: '#ffffff', opacity: 0.16 },
      ],
    },
  },
  {
    id: 'royal-arch',
    title: 'Gold Arch',
    keywords: ['arch', 'gold', 'royal'],
    scene: {
      baseColor: '#18140d',
      accentColor: '#d97706',
      suggestedTextColor: '#ffffff',
      patternType: 'arch',
      prompt: 'gold arch',
      layers: [
        { kind: 'arch', x: 50, y: 58, size: 54, height: 64, color: '#d97706', opacity: 0.16 },
        { kind: 'dots', x: 20, y: 22, size: 16, color: '#ffffff', opacity: 0.14 },
      ],
    },
  },
  {
    id: 'emerald-blocks',
    title: 'Forest Blocks',
    keywords: ['blocks', 'emerald', 'studio'],
    scene: {
      baseColor: '#0c1f16',
      accentColor: '#16a34a',
      suggestedTextColor: '#ffffff',
      patternType: 'blocks',
      prompt: 'emerald blocks',
      layers: [
        { kind: 'rect', x: 22, y: 26, size: 32, color: '#16a34a', opacity: 0.18 },
        { kind: 'rect', x: 80, y: 76, size: 28, color: '#ffffff', opacity: 0.1 },
      ],
    },
  },
  {
    id: 'retro-dots',
    title: 'Retro Dots',
    keywords: ['dots', 'circles', 'retro'],
    scene: {
      baseColor: '#141413',
      accentColor: '#2563eb',
      suggestedTextColor: '#ffffff',
      patternType: 'dots',
      prompt: 'retro dots',
      layers: [
        { kind: 'circle', x: 18, y: 24, size: 22, color: '#2563eb', opacity: 0.2 },
        { kind: 'ring', x: 82, y: 78, size: 28, color: '#ffffff', opacity: 0.15 },
      ],
    },
  },
];

const STOP_WORDS = new Set([
  'a', 'an', 'the', 'for', 'and', 'with', 'that', 'this', 'from', 'into', 'like', 'make', 'create', 'style', 'my', 'of', 'on', 'in', 'to',
]);

function extractShortTokens(text: string, max = 4): string[] {
  const words = text
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, ' ')
    .split(/\s+/)
    .map((w) => w.trim())
    .filter((w) => w.length >= 3 && !STOP_WORDS.has(w));
  const unique: string[] = [];
  for (const w of words) {
    if (!unique.includes(w)) unique.push(w);
    if (unique.length >= max) break;
  }
  return unique;
}

export function inferLocalStudioTags(input: {
  kind: StudioAssetKind;
  name?: string;
  note?: string;
  strokeCount?: number;
}): StudioTagResult {
  const combined = `${input.name || ''} ${input.note || ''}`.trim();
  const tokens = extractShortTokens(combined, 3);
  const lower = combined.toLowerCase();

  let theme = 'minimal ink';
  let style = 'clean';
  let font = 'Bricolage Grotesque';
  let symbols: string[] = input.kind === 'symbol' ? ['✦'] : [];

  if (/(bold|heavy|poster|block|impact|thick)/.test(lower)) {
    theme = 'bold ink';
    style = 'bold';
    font = 'Anton';
  } else if (/(royal|serif|gold|luxury|classic|crown)/.test(lower)) {
    theme = 'classic serif';
    style = 'editorial';
    font = 'Playfair Display';
    symbols = input.kind === 'symbol' ? ['♛', '✦'] : symbols;
  } else if (/(neon|cyber|tech|futur|grid|3d)/.test(lower)) {
    theme = 'cobalt grid';
    style = 'geometric';
    font = 'Syne';
    symbols = input.kind === 'symbol' ? ['◈', '✦'] : symbols;
  } else if (/(cute|soft|script|brush|hand|note|letter)/.test(lower)) {
    theme = 'handcrafted';
    style = 'brush';
    font = 'Caveat';
    symbols = input.kind === 'symbol' ? ['♡', '✧'] : symbols;
  } else if ((input.strokeCount || 0) >= 6) {
    style = 'detailed';
  }

  const keywordPool = [input.kind, style, ...tokens, 'custom'];
  const keywords: string[] = [];
  for (const k of keywordPool) {
    const clean = k.toLowerCase().replace(/\s+/g, '-');
    if (clean && !keywords.includes(clean)) keywords.push(clean);
    if (keywords.length >= 4) break;
  }

  const fallbackTitle =
    (input.name || '').trim() ||
    (tokens.length > 0
      ? `${tokens[0].replace(/^\w/, (c) => c.toUpperCase())} ${input.kind.charAt(0).toUpperCase()}${input.kind.slice(1)}`
      : input.kind === 'symbol'
        ? 'Custom Sketch Symbol'
        : input.kind === 'font'
          ? 'Custom Font Style'
          : 'Custom Layout');

  return {
    title: fallbackTitle.slice(0, 48),
    theme,
    style,
    font,
    symbols,
    canvas_keywords: keywords,
  };
}

export function buildLocalBackdropPreset(prompt: string): {
  title: string;
  keywords: string[];
  scene: BackgroundSeed;
} {
  const lower = prompt.toLowerCase();
  const tokens = extractShortTokens(prompt, 3);

  let baseColor = '#111110';
  let accentColor = '#1d4ed8';
  let suggestedTextColor = '#ffffff';
  let patternType: BackgroundSeed['patternType'] = 'grid';

  if (/(white|light|paper|cream|minimal)/.test(lower)) {
    baseColor = '#fafafa';
    accentColor = '#1d4ed8';
    suggestedTextColor = '#111110';
    patternType = 'minimal';
  } else if (/(red|crimson|ruby|fire)/.test(lower)) {
    baseColor = '#1f1012';
    accentColor = '#dc2626';
    patternType = 'diagonal';
  } else if (/(green|emerald|forest|mint)/.test(lower)) {
    baseColor = '#0c1f16';
    accentColor = '#16a34a';
    patternType = 'blocks';
  } else if (/(gold|royal|amber|warm|yellow)/.test(lower)) {
    baseColor = '#18140d';
    accentColor = '#d97706';
    patternType = 'arch';
  } else if (/(wave|ocean|aqua|calm)/.test(lower)) {
    baseColor = '#0b1926';
    accentColor = '#0284c7';
    patternType = 'waves';
  } else if (/(dot|circle|pop|retro)/.test(lower)) {
    baseColor = '#141413';
    accentColor = '#2563eb';
    patternType = 'circles';
  }

  const title =
    tokens.length > 0
      ? tokens.map((t) => t.charAt(0).toUpperCase() + t.slice(1)).join(' ')
      : 'Studio Grid Backdrop';

  return {
    title,
    keywords: [patternType, ...tokens, 'flat-geometry'].slice(0, 4),
    scene: {
      baseColor,
      accentColor,
      suggestedTextColor,
      patternType,
      prompt,
      layers: [
        { kind: 'rect', x: 18, y: 20, size: 34, color: accentColor, opacity: 0.14 },
        { kind: 'ring', x: 82, y: 78, size: 28, color: accentColor, opacity: 0.24 },
        { kind: 'dots', x: 18, y: 80, size: 18, color: suggestedTextColor, opacity: 0.12 },
      ],
    },
  };
}
