/**
 * Normalization, deterministic hashing, and strict deduplication helpers
 * for Designer's Shared Community Library.
 *
 * Output hashes strictly match Firestore document ID rule: ^[a-zA-Z0-9_\-]+$
 */

export type SharedItemKind = 'font' | 'symbol' | 'background';

export interface FontStyleSeed {
  name: string;
  baseStyleId: string;
  prefix: string;
  suffix: string;
  separator: string;
  combiner: string;
}

export interface SymbolSeed {
  value: string;
  label?: string;
}

export interface BackgroundLayer {
  kind: 'circle' | 'rect' | 'ring' | 'line' | 'diamond' | 'arch' | 'dots';
  x: number; // normalized 0..100
  y: number; // normalized 0..100
  size: number; // normalized 1..120
  height?: number; // normalized 1..120 (for rect/line)
  rotation?: number; // degrees
  color: string; // #RRGGBB
  opacity: number; // 0.05..1
  strokeWidth?: number;
}

export interface BackgroundSeed {
  baseColor: string;
  accentColor: string;
  suggestedTextColor: string;
  patternType:
    | 'grid'
    | 'circles'
    | 'blocks'
    | 'waves'
    | 'diagonal'
    | 'minimal'
    | 'arch'
    | 'dots';
  layers: BackgroundLayer[];
  prompt?: string;
}

/**
 * Collapses redundant whitespace, trims ends, and normalizes Unicode NFC.
 */
export function normalizeTextKey(input: string): string {
  return input.normalize('NFC').replace(/\s+/g, ' ').trim().toLowerCase();
}

/**
 * Normalizes a visual string (prefixes/suffixes/symbol combos) while preserving
 * exact symbols/decorations and trimming outer whitespace.
 */
export function normalizeVisualToken(input: string): string {
  return input.normalize('NFC').replace(/[\u200B-\u200D\uFEFF]/g, '').trim();
}

/**
 * Pure synchronous deterministic 64-bit dual-FNV1a hash returning a safe
 * lowercase hex string prefixed by item kind (always matches ^[a-zA-Z0-9_-]+$).
 */
export function deterministicHash(namespace: SharedItemKind, payload: string): string {
  const str = `${namespace}:${payload}`;
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b1;
  for (let i = 0; i < str.length; i++) {
    const code = str.charCodeAt(i);
    h1 ^= code;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= code + i * 31;
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  const part1 = (h1 >>> 0).toString(16).padStart(8, '0');
  const part2 = (h2 >>> 0).toString(16).padStart(8, '0');
  // Secondary pass reversed for low collision rate across short Unicode strings
  let h3 = 0xcbf29ce4;
  let h4 = 0x27d4eb2d;
  for (let i = str.length - 1; i >= 0; i--) {
    const code = str.charCodeAt(i);
    h3 ^= code;
    h3 = Math.imul(h3, 0x01000193);
    h4 ^= code ^ (i << 3);
    h4 = Math.imul(h4, 0x1b873593);
  }
  const part3 = (h3 >>> 0).toString(16).padStart(8, '0');
  const part4 = (h4 >>> 0).toString(16).padStart(8, '0');
  return `${namespace}_${part1}${part2}${part3}${part4}`;
}

export function buildFontSignature(seed: FontStyleSeed): string {
  return [
    normalizeTextKey(seed.baseStyleId),
    normalizeVisualToken(seed.prefix),
    normalizeVisualToken(seed.suffix),
    normalizeVisualToken(seed.separator),
    normalizeVisualToken(seed.combiner),
  ].join('|');
}

export function getFontContentHash(seed: FontStyleSeed): string {
  return deterministicHash('font', buildFontSignature(seed));
}

export function buildSymbolSignature(seed: SymbolSeed): string {
  return normalizeVisualToken(seed.value).replace(/\s+/g, ' ');
}

export function getSymbolContentHash(seed: SymbolSeed): string {
  return deterministicHash('symbol', buildSymbolSignature(seed));
}

export function buildBackgroundSignature(seed: BackgroundSeed): string {
  const layerSig = seed.layers
    .slice(0, 24)
    .map(
      (l) =>
        `${l.kind}:${Math.round(l.x)}:${Math.round(l.y)}:${Math.round(l.size)}:${l.color.toLowerCase()}`
    )
    .join(',');
  return [
    seed.baseColor.trim().toLowerCase(),
    seed.accentColor.trim().toLowerCase(),
    seed.patternType.trim().toLowerCase(),
    seed.prompt ? normalizeTextKey(seed.prompt) : '',
    layerSig,
  ].join('|');
}

export function getBackgroundContentHash(seed: BackgroundSeed): string {
  return deterministicHash('background', buildBackgroundSignature(seed));
}

export function isValidFirestoreId(id: string): boolean {
  return typeof id === 'string' && id.length >= 1 && id.length <= 128 && /^[a-zA-Z0-9_-]+$/.test(id);
}

/**
 * Checks whether a candidate hash or normalized signature already exists in a catalog.
 */
export function findDuplicateByHashOrKey<T extends { contentHash: string }>(
  items: T[],
  candidateHash: string,
  extraMatcher?: (item: T) => boolean
): T | null {
  for (const item of items) {
    if (item.contentHash === candidateHash) return item;
    if (extraMatcher && extraMatcher(item)) return item;
  }
  return null;
}

/**
 * Validates and clamps a 6-digit hex color, falling back cleanly if invalid.
 */
export function sanitizeHexColor(input: string | undefined, fallback = '#111110'): string {
  if (!input) return fallback;
  const trimmed = input.trim();
  if (/^#[0-9a-fA-F]{6}$/.test(trimmed)) return trimmed.toLowerCase();
  if (/^#[0-9a-fA-F]{3}$/.test(trimmed)) {
    const r = trimmed[1];
    const g = trimmed[2];
    const b = trimmed[3];
    return `#${r}${r}${g}${g}${b}${b}`.toLowerCase();
  }
  return fallback;
}
