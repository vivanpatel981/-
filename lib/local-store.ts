/**
 * Text Forge localStorage persistence engine.
 *
 * Keys:
 * - "tf_history": User's creation history on this browser
 * - "tf_gallery_store": Local gallery feed (strictly capped to latest 50 items)
 *
 * Gracefully handles QuotaExceededError by falling back to compact preset JSON
 * without large PNG dataURL thumbnails, and preserves older presets first.
 */

import type { BackgroundSeed } from './normalize-dedupe';
import type {
  AspectRatioKey,
  CanvasBackgroundMode,
  CanvasTextEffect,
  CanvasTextLayer,
} from './canvas-renderer';

export const TF_HISTORY_KEY = 'tf_history';

/**
 * NOTE: Browser localStorage ("tf_gallery_store") is strictly per-device only —
 * items saved here are not synced across different browsers or users automatically.
 * All gallery reads/writes are wrapped in the async helpers getGallery() and
 * saveToGallery() below so a shared cloud backend (e.g., Firebase Firestore or
 * Supabase) can be plugged in later for true cross-user syncing where new users
 * automatically see previously uploaded items.
 */
export const TF_GALLERY_KEY = 'tf_gallery_store';
export const TF_GALLERY_MAX_ITEMS = 50;
export const TF_GALLERY_BASELINE_KEY = 'tf_gallery_baseline';
export const TF_LAST_SEEN_IDS_KEY = 'tf_last_seen_ids';

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export interface TextForgeFontSpec {
  name: string;
  category: string;
  baseStyleId: string;
  prefix: string;
  suffix: string;
  separator: string;
  combiner: string;
}

export interface TextForgeCompiledPayload {
  mode: 'render';
  theme: string;
  font: string;
  symbols: string[];
  text: string;
  canvas_keywords: string[];
}

export interface TextForgePreset {
  kind: 'font' | 'symbol' | 'emoji' | 'image' | 'background';
  title: string;
  text: string;
  font: string;
  fontFamily?: string;
  symbols: string[];
  theme: string;
  canvas_keywords: string[];
  bgMode?: CanvasBackgroundMode;
  bgColor?: string;
  textColor?: string;
  accentEffectColor?: string;
  effect?: CanvasTextEffect;
  aspectRatio?: AspectRatioKey;
  fontSize?: number;
  bgDim?: number;
  bgSourceRef?: {
    kind: 'device' | 'history' | 'gallery';
    id?: string;
    label?: string;
  };
  layers?: CanvasTextLayer[];
  showWatermark?: boolean;
  aiScene?: BackgroundSeed | null;
  fontSpec?: TextForgeFontSpec;
  compiledPayload?: TextForgeCompiledPayload;
  svgAsset?: string;
  source?: 'compiler' | 'editor' | 'draw' | 'upload';
}

export interface TextForgeRecord {
  id: string;
  timestamp: number;
  text: string;
  font: string;
  symbols: string[];
  theme: string;
  canvas_keywords: string[];
  preset: TextForgePreset;
  thumbnail?: string;
}

export interface SaveLocalStoreResult {
  record: TextForgeRecord;
  historyStored: boolean;
  galleryStored: boolean;
  compactFallback: boolean;
}

export function isQuotaExceededError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const e = err as { name?: string; code?: number; message?: string };
  return (
    e.name === 'QuotaExceededError' ||
    e.name === 'NS_ERROR_DOM_QUOTA_REACHED' ||
    e.code === 22 ||
    e.code === 1014 ||
    (typeof e.message === 'string' && e.message.toLowerCase().includes('quota'))
  );
}

function getDefaultStorage(): StorageLike | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

function safeParseRecords(raw: string | null): TextForgeRecord[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const valid: TextForgeRecord[] = [];
    for (const item of parsed) {
      if (!item || typeof item !== 'object') continue;
      const r = item as Partial<TextForgeRecord>;
      if (
        typeof r.id !== 'string' ||
        !r.id.trim() ||
        typeof r.timestamp !== 'number' ||
        !Number.isFinite(r.timestamp) ||
        typeof r.text !== 'string' ||
        !r.preset ||
        typeof r.preset !== 'object'
      ) {
        continue;
      }
      valid.push({
        id: r.id,
        timestamp: r.timestamp,
        text: r.text,
        font: typeof r.font === 'string' ? r.font : r.preset.font || 'Bricolage Grotesque',
        symbols: Array.isArray(r.symbols) ? r.symbols.map((s) => String(s)) : [],
        theme: typeof r.theme === 'string' ? r.theme : r.preset.theme || 'Style',
        canvas_keywords: Array.isArray(r.canvas_keywords)
          ? r.canvas_keywords.map((k) => String(k))
          : [],
        preset: r.preset,
        ...(typeof r.thumbnail === 'string' && r.thumbnail.startsWith('data:image/')
          ? { thumbnail: r.thumbnail }
          : {}),
      });
    }
    return valid;
  } catch {
    return [];
  }
}

export function stripThumbnail(record: TextForgeRecord): TextForgeRecord {
  if (!('thumbnail' in record) || record.thumbnail === undefined) return record;
  const copy: TextForgeRecord = { ...record };
  delete copy.thumbnail;
  return copy;
}

function stripHeavyAsset(record: TextForgeRecord): TextForgeRecord {
  const base = stripThumbnail(record);
  if (!base.preset.svgAsset || base.preset.svgAsset.length <= 12_000) return base;
  const nextPreset: TextForgePreset = { ...base.preset };
  delete nextPreset.svgAsset;
  return { ...base, preset: nextPreset };
}

function recordSignature(rec: TextForgeRecord): string {
  const syms = Array.isArray(rec.symbols) ? rec.symbols : [];
  const kws = Array.isArray(rec.canvas_keywords) ? rec.canvas_keywords : [];
  return [
    rec.preset.kind || '',
    String(rec.text || '').trim().toLowerCase(),
    String(rec.font || '').trim().toLowerCase(),
    syms.join(','),
    String(rec.theme || '').trim().toLowerCase(),
    kws.join(',').toLowerCase(),
    rec.preset.bgColor || '',
    rec.preset.textColor || '',
    rec.preset.effect || '',
    rec.preset.bgDim ?? 0,
    rec.preset.bgSourceRef?.kind || '',
    rec.preset.bgSourceRef?.id || '',
  ].join('|');
}

/**
 * Writes an array to storage with graceful QuotaExceededError fallback:
 * 1. Tries full payload (including thumbnails)
 * 2. Strips thumbnail from newest item (index 0)
 * 3. Strips thumbnails from ALL items (compact preset JSON only)
 * 4. Drops oldest items until the payload fits
 */
function writeListSafely(
  storage: StorageLike,
  key: string,
  items: TextForgeRecord[],
  maxItems?: number
): { ok: boolean; compactFallback: boolean } {
  const capped = maxItems ? items.slice(0, maxItems) : items;

  try {
    storage.setItem(key, JSON.stringify(capped));
    return { ok: true, compactFallback: false };
  } catch (err) {
    if (!isQuotaExceededError(err)) {
      return { ok: false, compactFallback: false };
    }
  }

  // Step 2: strip thumbnail on the newly added item first
  if (capped.length > 0 && capped[0].thumbnail) {
    const withoutNewestThumb = [stripThumbnail(capped[0]), ...capped.slice(1)];
    try {
      storage.setItem(key, JSON.stringify(withoutNewestThumb));
      return { ok: true, compactFallback: true };
    } catch (err) {
      if (!isQuotaExceededError(err)) {
        return { ok: false, compactFallback: true };
      }
    }
  }

  // Step 3: strip ALL thumbnails (compact preset JSON only)
  const compactAll = capped.map(stripThumbnail);
  try {
    storage.setItem(key, JSON.stringify(compactAll));
    return { ok: true, compactFallback: true };
  } catch (err) {
    if (!isQuotaExceededError(err)) {
      return { ok: false, compactFallback: true };
    }
  }

  // Step 3b: strip oversized embedded svgAsset strings if still over quota
  const ultraCompact = compactAll.map(stripHeavyAsset);
  try {
    storage.setItem(key, JSON.stringify(ultraCompact));
    return { ok: true, compactFallback: true };
  } catch (err) {
    if (!isQuotaExceededError(err)) {
      return { ok: false, compactFallback: true };
    }
  }

  // Step 4: progressively trim oldest entries while keeping compact preset JSON
  let trimmed = ultraCompact;
  while (trimmed.length > 1) {
    trimmed = trimmed.slice(0, Math.max(1, Math.floor(trimmed.length * 0.75)));
    try {
      storage.setItem(key, JSON.stringify(trimmed));
      return { ok: true, compactFallback: true };
    } catch (err) {
      if (!isQuotaExceededError(err)) {
        return { ok: false, compactFallback: true };
      }
    }
  }

  return { ok: false, compactFallback: true };
}

export function createRecordId(prefix = 'tf'): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${Date.now()}_${rand}`;
}

export function loadTfHistory(storage?: StorageLike | null): TextForgeRecord[] {
  const target = storage === undefined ? getDefaultStorage() : storage;
  if (!target) return [];
  return safeParseRecords(target.getItem(TF_HISTORY_KEY)).sort(
    (a, b) => b.timestamp - a.timestamp
  );
}

export function loadTfGallery(storage?: StorageLike | null): TextForgeRecord[] {
  const target = storage === undefined ? getDefaultStorage() : storage;
  if (!target) return [];
  return safeParseRecords(target.getItem(TF_GALLERY_KEY))
    .sort((a, b) => b.timestamp - a.timestamp)
    .slice(0, TF_GALLERY_MAX_ITEMS);
}

export function saveToLocalStore(
  input: Omit<TextForgeRecord, 'id' | 'timestamp'> & { id?: string; timestamp?: number },
  storage?: StorageLike | null
): SaveLocalStoreResult {
  const record: TextForgeRecord = {
    id: input.id || createRecordId('tf'),
    timestamp: typeof input.timestamp === 'number' ? input.timestamp : Date.now(),
    text: input.text,
    font: input.font,
    symbols: Array.isArray(input.symbols) ? input.symbols : [],
    theme: input.theme,
    canvas_keywords: Array.isArray(input.canvas_keywords) ? input.canvas_keywords : [],
    preset: input.preset,
    ...(input.thumbnail ? { thumbnail: input.thumbnail } : {}),
  };

  const target = storage === undefined ? getDefaultStorage() : storage;
  if (!target) {
    return {
      record,
      historyStored: false,
      galleryStored: false,
      compactFallback: false,
    };
  }

  // Save to tf_history (newest first)
  const existingHistory = loadTfHistory(target).filter((item) => item.id !== record.id);
  const historyRes = writeListSafely(target, TF_HISTORY_KEY, [record, ...existingHistory]);

  // Save to tf_gallery_store (dedupe equivalent signature & cap to latest 50 items)
  const sig = recordSignature(record);
  const existingGallery = loadTfGallery(target).filter(
    (item) => item.id !== record.id && recordSignature(item) !== sig
  );
  const galleryRes = writeListSafely(
    target,
    TF_GALLERY_KEY,
    [record, ...existingGallery],
    TF_GALLERY_MAX_ITEMS
  );

  const compactFallback = historyRes.compactFallback || galleryRes.compactFallback;
  return {
    record: compactFallback ? stripThumbnail(record) : record,
    historyStored: historyRes.ok,
    galleryStored: galleryRes.ok,
    compactFallback,
  };
}

export function deleteTfHistoryItem(id: string, storage?: StorageLike | null): TextForgeRecord[] {
  const target = storage === undefined ? getDefaultStorage() : storage;
  if (!target) return [];
  const next = loadTfHistory(target).filter((item) => item.id !== id);
  writeListSafely(target, TF_HISTORY_KEY, next);
  return next;
}

export function deleteTfGalleryItem(id: string, storage?: StorageLike | null): TextForgeRecord[] {
  const target = storage === undefined ? getDefaultStorage() : storage;
  if (!target) return [];
  const next = loadTfGallery(target).filter((item) => item.id !== id);
  writeListSafely(target, TF_GALLERY_KEY, next, TF_GALLERY_MAX_ITEMS);
  return next;
}

export function clearTfHistory(storage?: StorageLike | null): void {
  const target = storage === undefined ? getDefaultStorage() : storage;
  if (!target) return;
  try {
    target.removeItem(TF_HISTORY_KEY);
  } catch {
    // ignore storage errors
  }
}

export function clearTfGallery(storage?: StorageLike | null): void {
  const target = storage === undefined ? getDefaultStorage() : storage;
  if (!target) return;
  try {
    target.removeItem(TF_GALLERY_KEY);
  } catch {
    // ignore storage errors
  }
}

/**
 * Generates a compact thumbnail dataURL (max 256px width) preferring WebP/JPEG
 * with a crisp white backing so saved draw/upload previews stay lightweight in
 * localStorage and gracefully fall back if QuotaExceededError occurs.
 */
export function makeCompactThumbnail(
  sourceCanvas: HTMLCanvasElement,
  maxWidth = 256
): string | undefined {
  if (typeof document === 'undefined') return undefined;
  try {
    const sw = sourceCanvas.width || 1;
    const sh = sourceCanvas.height || 1;
    const scale = Math.min(1, maxWidth / Math.max(sw, sh));
    const tw = Math.max(1, Math.round(sw * scale));
    const th = Math.max(1, Math.round(sh * scale));
    const thumbCanvas = document.createElement('canvas');
    thumbCanvas.width = tw;
    thumbCanvas.height = th;
    const ctx = thumbCanvas.getContext('2d');
    if (!ctx) return undefined;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, tw, th);
    ctx.drawImage(sourceCanvas, 0, 0, tw, th);
    const webp = thumbCanvas.toDataURL('image/webp', 0.72);
    if (webp.startsWith('data:image/webp') && webp.length <= 48_000) return webp;
    const jpeg = thumbCanvas.toDataURL('image/jpeg', 0.72);
    if (jpeg.length <= 48_000) return jpeg;
    const jpegSmall = thumbCanvas.toDataURL('image/jpeg', 0.5);
    return jpegSmall.length <= 65_000 ? jpegSmall : undefined;
  } catch {
    return undefined;
  }
}

export interface GallerySnapshotMeta {
  baselineIds: string[];
  seenIds: string[];
  newItemIds: string[];
  isFirstVisit: boolean;
}

function readIdList(storage: StorageLike, key: string): string[] | null {
  try {
    const raw = storage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return null;
    return parsed.filter((id): id is string => typeof id === 'string');
  } catch {
    return null;
  }
}

/**
 * Records "tf_gallery_baseline" and "tf_last_seen_ids" on a visitor's first
 * load so returning visits can highlight newly added creations ("· New").
 */
export function ensureGallerySnapshot(storage?: StorageLike | null): GallerySnapshotMeta {
  const target = storage === undefined ? getDefaultStorage() : storage;
  if (!target) {
    return { baselineIds: [], seenIds: [], newItemIds: [], isFirstVisit: true };
  }
  const currentIds = loadTfGallery(target).map((item) => item.id);
  const existingBaseline = readIdList(target, TF_GALLERY_BASELINE_KEY);
  const existingSeen = readIdList(target, TF_LAST_SEEN_IDS_KEY);

  if (existingBaseline === null) {
    try {
      target.setItem(TF_GALLERY_BASELINE_KEY, JSON.stringify(currentIds));
      target.setItem(TF_LAST_SEEN_IDS_KEY, JSON.stringify(currentIds));
    } catch {
      // ignore quota error
    }
    return {
      baselineIds: currentIds,
      seenIds: currentIds,
      newItemIds: [],
      isFirstVisit: true,
    };
  }

  const seenIds = existingSeen ?? existingBaseline;
  const seenSet = new Set(seenIds);
  const newItemIds = currentIds.filter((id) => !seenSet.has(id));
  return {
    baselineIds: existingBaseline,
    seenIds,
    newItemIds,
    isFirstVisit: false,
  };
}

export function getGallerySnapshotMeta(storage?: StorageLike | null): GallerySnapshotMeta {
  const target = storage === undefined ? getDefaultStorage() : storage;
  if (!target) {
    return { baselineIds: [], seenIds: [], newItemIds: [], isFirstVisit: true };
  }
  const currentIds = loadTfGallery(target).map((item) => item.id);
  const baseline = readIdList(target, TF_GALLERY_BASELINE_KEY);
  if (baseline === null) {
    return { baselineIds: [], seenIds: [], newItemIds: [], isFirstVisit: true };
  }
  const seenIds = readIdList(target, TF_LAST_SEEN_IDS_KEY) ?? baseline;
  const seenSet = new Set(seenIds);
  return {
    baselineIds: baseline,
    seenIds,
    newItemIds: currentIds.filter((id) => !seenSet.has(id)),
    isFirstVisit: false,
  };
}

export function markAllGalleryItemsSeen(storage?: StorageLike | null): string[] {
  const target = storage === undefined ? getDefaultStorage() : storage;
  if (!target) return [];
  const currentIds = loadTfGallery(target).map((item) => item.id);
  try {
    target.setItem(TF_LAST_SEEN_IDS_KEY, JSON.stringify(currentIds));
  } catch {
    // ignore quota error
  }
  return currentIds;
}

/**
 * Async gallery reader wrapper. Currently reads from per-device localStorage
 * ("tf_gallery_store"); swap the implementation body to fetch from a shared
 * cloud backend later without changing callers.
 */
export async function getGallery(storage?: StorageLike | null): Promise<TextForgeRecord[]> {
  return loadTfGallery(storage);
}

/**
 * Async gallery writer wrapper. Currently writes to per-device localStorage
 * ("tf_gallery_store", capped at 50 items) with QuotaExceededError fallback;
 * swap the implementation body to write to a shared cloud backend later.
 */
export async function saveToGallery(
  input: Omit<TextForgeRecord, 'id' | 'timestamp'> & { id?: string; timestamp?: number },
  storage?: StorageLike | null
): Promise<SaveLocalStoreResult> {
  return saveToLocalStore(input, storage);
}

export interface ImportRecordsResult {
  importedCount: number;
  skippedCount: number;
  compactFallback: boolean;
}

/**
 * Parses an exported Text Forge JSON backup (supports either the wrapped
 * `{ app, store, items: [...] }` format or a raw array of records) and merges
 * valid entries into the chosen store ("tf_history" or "tf_gallery_store").
 */
export function importRecordsFromJson(
  rawJson: string,
  targetStore: 'tf_history' | 'tf_gallery_store',
  storage?: StorageLike | null
): ImportRecordsResult {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    throw new Error('Invalid JSON file. Please select a valid Glyphink backup.');
  }

  const candidateList: unknown[] = Array.isArray(parsed)
    ? parsed
    : parsed &&
        typeof parsed === 'object' &&
        Array.isArray((parsed as { items?: unknown }).items)
      ? ((parsed as { items: unknown[] }).items)
      : [];

  if (candidateList.length === 0) {
    throw new Error('No gallery or history records found in this JSON file.');
  }

  const target = storage === undefined ? getDefaultStorage() : storage;
  if (!target) {
    throw new Error('Browser storage is unavailable.');
  }

  const validIncoming: TextForgeRecord[] = [];
  let skippedCount = 0;

  for (const item of candidateList) {
    if (!item || typeof item !== 'object') {
      skippedCount += 1;
      continue;
    }
    const r = item as Partial<TextForgeRecord>;
    if (!r.preset || typeof r.preset !== 'object' || typeof r.text !== 'string') {
      skippedCount += 1;
      continue;
    }
    validIncoming.push({
      id: typeof r.id === 'string' && r.id.trim() ? r.id : createRecordId('tf_imp'),
      timestamp: typeof r.timestamp === 'number' && Number.isFinite(r.timestamp) ? r.timestamp : Date.now(),
      text: r.text,
      font: typeof r.font === 'string' ? r.font : r.preset.font || 'Bricolage Grotesque',
      symbols: Array.isArray(r.symbols) ? r.symbols.map(String) : [],
      theme: typeof r.theme === 'string' ? r.theme : r.preset.theme || 'Imported',
      canvas_keywords: Array.isArray(r.canvas_keywords) ? r.canvas_keywords.map(String) : [],
      preset: r.preset,
      ...(typeof r.thumbnail === 'string' && r.thumbnail.startsWith('data:image/')
        ? { thumbnail: r.thumbnail }
        : {}),
    });
  }

  if (validIncoming.length === 0) {
    throw new Error('None of the records in this JSON file matched the Glyphink format.');
  }

  if (targetStore === 'tf_gallery_store') {
    const existing = loadTfGallery(target);
    const byKey = new Map<string, TextForgeRecord>();
    for (const item of [...validIncoming, ...existing]) {
      const sig = recordSignature(item);
      if (!byKey.has(sig)) byKey.set(sig, item);
    }
    const merged = Array.from(byKey.values()).sort((a, b) => b.timestamp - a.timestamp);
    const res = writeListSafely(target, TF_GALLERY_KEY, merged, TF_GALLERY_MAX_ITEMS);
    return {
      importedCount: validIncoming.length,
      skippedCount,
      compactFallback: res.compactFallback,
    };
  }

  const existingHistory = loadTfHistory(target);
  const byId = new Map<string, TextForgeRecord>();
  for (const item of [...validIncoming, ...existingHistory]) {
    if (!byId.has(item.id)) byId.set(item.id, item);
  }
  const mergedHistory = Array.from(byId.values()).sort((a, b) => b.timestamp - a.timestamp);
  const res = writeListSafely(target, TF_HISTORY_KEY, mergedHistory);
  return {
    importedCount: validIncoming.length,
    skippedCount,
    compactFallback: res.compactFallback,
  };
}

export function serializeRecordsToJson(items: TextForgeRecord[], label: string): string {
  return JSON.stringify(
    {
      app: 'Glyphink',
      store: label,
      exportedAt: new Date().toISOString(),
      count: items.length,
      items,
    },
    null,
    2
  );
}

export function downloadRecordsJson(items: TextForgeRecord[], storeKey: 'tf_history' | 'tf_gallery_store'): void {
  if (typeof document === 'undefined') return;
  const json = serializeRecordsToJson(items, storeKey);
  const blob = new Blob([json], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `glyphink-${storeKey}-${new Date().toISOString().slice(0, 10)}.json`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
