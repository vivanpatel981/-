/**
 * Zero-dependency IndexedDB offline cache & sync queue for Designer.
 * Supports both Guest and Signed-In users across:
 * - history (cached timeline entries)
 * - recentSymbols (recently used symbols & emojis)
 * - fonts (community Unicode styles + downloaded canvas fonts)
 * - backgrounds (AI / community geometric backdrops)
 * - syncQueue (pending Firestore mutations replayed when online)
 */

import type { FontStyleDefinition } from './font-transforms';
import type { BackgroundSeed } from './normalize-dedupe';

export interface CachedHistoryRecord {
  id: string;
  ownerId: string;
  type: 'ai' | 'font' | 'symbol' | 'emoji' | 'image';
  title: string;
  content: string;
  meta: Record<string, string | number | boolean>;
  createdAtMs: number;
  synced?: boolean;
}

export interface RecentSymbolRecord {
  key: string;
  kind: 'symbol' | 'emoji';
  value: string;
  label: string;
  category: string;
  usedAtMs: number;
}

export interface CachedFontRecord {
  id: string;
  kind: 'unicode-style' | 'canvas-font';
  name: string;
  category: string;
  styleDef?: FontStyleDefinition;
  family?: string;
  weight?: number;
  savedAtMs: number;
}

export interface CachedBackgroundRecord extends BackgroundSeed {
  id: string;
  contentHash: string;
  title: string;
  prompt: string;
  tags: string;
  source: 'ai' | 'community';
  usageCount: number;
  createdBy: string;
  createdAtMs: number;
}

export type SyncQueueOpType =
  | 'history_create'
  | 'history_delete'
  | 'shared_font'
  | 'shared_symbol'
  | 'shared_background';

export interface SyncQueueItem {
  id: string;
  opType: SyncQueueOpType;
  ownerId: string;
  payload: Record<string, unknown>;
  createdAtMs: number;
  retries: number;
}

const DB_NAME = 'designer_offline_db';
const DB_VERSION = 1;
const STORE_HISTORY = 'history';
const STORE_SYMBOLS = 'recentSymbols';
const STORE_FONTS = 'fonts';
const STORE_BACKGROUNDS = 'backgrounds';
const STORE_QUEUE = 'syncQueue';
const MAX_RETRIES = 5;

let dbPromise: Promise<IDBDatabase | null> | null = null;

/**
 * Pure merge helper: deduplicates by id and sorts newest-first.
 */
export function mergeHistoryRecords(
  primary: CachedHistoryRecord[],
  secondary: CachedHistoryRecord[]
): CachedHistoryRecord[] {
  const byId = new Map<string, CachedHistoryRecord>();
  for (const item of secondary) {
    byId.set(item.id, item);
  }
  for (const item of primary) {
    const existing = byId.get(item.id);
    if (!existing || item.createdAtMs >= existing.createdAtMs) {
      byId.set(item.id, item);
    }
  }
  return Array.from(byId.values()).sort((a, b) => b.createdAtMs - a.createdAtMs);
}

/**
 * Pure filter helper: retains queue items below max retry count in FIFO order.
 */
export function filterRetryableQueueItems(
  items: SyncQueueItem[],
  maxRetries = MAX_RETRIES
): SyncQueueItem[] {
  return items
    .filter((item) => item.retries < maxRetries)
    .sort((a, b) => a.createdAtMs - b.createdAtMs);
}

function openOfflineDb(): Promise<IDBDatabase | null> {
  if (typeof window === 'undefined' || typeof indexedDB === 'undefined') {
    return Promise.resolve(null);
  }
  if (dbPromise) return dbPromise;

  dbPromise = new Promise<IDBDatabase | null>((resolve) => {
    try {
      const request = indexedDB.open(DB_NAME, DB_VERSION);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(STORE_HISTORY)) {
          db.createObjectStore(STORE_HISTORY, { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains(STORE_SYMBOLS)) {
          db.createObjectStore(STORE_SYMBOLS, { keyPath: 'key' });
        }
        if (!db.objectStoreNames.contains(STORE_FONTS)) {
          db.createObjectStore(STORE_FONTS, { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains(STORE_BACKGROUNDS)) {
          db.createObjectStore(STORE_BACKGROUNDS, { keyPath: 'contentHash' });
        }
        if (!db.objectStoreNames.contains(STORE_QUEUE)) {
          db.createObjectStore(STORE_QUEUE, { keyPath: 'id' });
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
  return dbPromise;
}

function runTx<T>(
  storeName: string,
  mode: IDBTransactionMode,
  executor: (store: IDBObjectStore) => IDBRequest<T>
): Promise<T | null> {
  return openOfflineDb().then((db) => {
    if (!db) return null;
    return new Promise<T | null>((resolve) => {
      try {
        const tx = db.transaction(storeName, mode);
        const store = tx.objectStore(storeName);
        const req = executor(store);
        req.onsuccess = () => resolve(req.result ?? null);
        req.onerror = () => resolve(null);
      } catch {
        resolve(null);
      }
    });
  });
}

function putMany(storeName: string, items: unknown[]): Promise<void> {
  if (items.length === 0) return Promise.resolve();
  return openOfflineDb().then((db) => {
    if (!db) return;
    return new Promise<void>((resolve) => {
      try {
        const tx = db.transaction(storeName, 'readwrite');
        const store = tx.objectStore(storeName);
        for (const item of items) {
          store.put(item);
        }
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      } catch {
        resolve();
      }
    });
  });
}

// --- History Store ---

export async function cacheHistoryRecord(record: CachedHistoryRecord): Promise<void> {
  await runTx(STORE_HISTORY, 'readwrite', (store) => store.put(record));
}

export async function cacheHistoryBatch(records: CachedHistoryRecord[]): Promise<void> {
  await putMany(STORE_HISTORY, records);
}

export async function getCachedHistory(ownerId: string): Promise<CachedHistoryRecord[]> {
  const all = await runTx<CachedHistoryRecord[]>(STORE_HISTORY, 'readonly', (store) =>
    store.getAll()
  );
  if (!all) return [];
  return all
    .filter((item) => item.ownerId === ownerId)
    .sort((a, b) => b.createdAtMs - a.createdAtMs)
    .slice(0, 120);
}

export async function deleteCachedHistoryRecord(id: string): Promise<void> {
  await runTx(STORE_HISTORY, 'readwrite', (store) => store.delete(id));
}

export async function clearCachedHistoryForOwner(ownerId: string): Promise<void> {
  const rows = await getCachedHistory(ownerId);
  if (rows.length === 0) return;
  const db = await openOfflineDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_HISTORY, 'readwrite');
      const store = tx.objectStore(STORE_HISTORY);
      for (const row of rows) {
        store.delete(row.id);
      }
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

// --- Recent Symbols & Emojis Store ---

export async function saveRecentSymbolOffline(
  record: Omit<RecentSymbolRecord, 'usedAtMs'> & { usedAtMs?: number }
): Promise<void> {
  const full: RecentSymbolRecord = {
    ...record,
    usedAtMs: record.usedAtMs ?? Date.now(),
  };
  await runTx(STORE_SYMBOLS, 'readwrite', (store) => store.put(full));
}

export async function getRecentSymbolsOffline(
  kind?: 'symbol' | 'emoji',
  limitCount = 24
): Promise<RecentSymbolRecord[]> {
  const all = await runTx<RecentSymbolRecord[]>(STORE_SYMBOLS, 'readonly', (store) =>
    store.getAll()
  );
  if (!all) return [];
  return all
    .filter((item) => (!kind ? true : item.kind === kind))
    .sort((a, b) => b.usedAtMs - a.usedAtMs)
    .slice(0, limitCount);
}

// --- Fonts Store (Unicode Styles + Downloaded Canvas Fonts) ---

export async function cacheFontRecord(record: CachedFontRecord): Promise<void> {
  await runTx(STORE_FONTS, 'readwrite', (store) => store.put(record));
}

export async function cacheFontsBatch(records: CachedFontRecord[]): Promise<void> {
  await putMany(STORE_FONTS, records);
}

export async function removeCachedFontRecord(id: string): Promise<void> {
  await runTx(STORE_FONTS, 'readwrite', (store) => store.delete(id));
}

export async function getCachedFonts(kind?: CachedFontRecord['kind']): Promise<CachedFontRecord[]> {
  const all = await runTx<CachedFontRecord[]>(STORE_FONTS, 'readonly', (store) => store.getAll());
  if (!all) return [];
  return all
    .filter((item) => (!kind ? true : item.kind === kind))
    .sort((a, b) => b.savedAtMs - a.savedAtMs);
}

// --- Backgrounds Store ---

export async function cacheBackgroundRecord(record: CachedBackgroundRecord): Promise<void> {
  await runTx(STORE_BACKGROUNDS, 'readwrite', (store) => store.put(record));
}

export async function cacheBackgroundsBatch(records: CachedBackgroundRecord[]): Promise<void> {
  await putMany(STORE_BACKGROUNDS, records);
}

export async function getCachedBackgrounds(): Promise<CachedBackgroundRecord[]> {
  const all = await runTx<CachedBackgroundRecord[]>(STORE_BACKGROUNDS, 'readonly', (store) =>
    store.getAll()
  );
  if (!all) return [];
  return all.sort((a, b) => b.createdAtMs - a.createdAtMs);
}

// --- Sync Queue Store ---

export async function enqueueSyncMutation(item: {
  opType: SyncQueueOpType;
  ownerId: string;
  payload: Record<string, unknown>;
}): Promise<void> {
  const full: SyncQueueItem = {
    id: `sq_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    opType: item.opType,
    ownerId: item.ownerId,
    payload: item.payload,
    createdAtMs: Date.now(),
    retries: 0,
  };
  await runTx(STORE_QUEUE, 'readwrite', (store) => store.put(full));
}

export async function getSyncQueue(): Promise<SyncQueueItem[]> {
  const all = await runTx<SyncQueueItem[]>(STORE_QUEUE, 'readonly', (store) => store.getAll());
  if (!all) return [];
  return filterRetryableQueueItems(all);
}

export async function getPendingSyncCount(): Promise<number> {
  const items = await getSyncQueue();
  return items.length;
}

export async function removeSyncQueueItem(id: string): Promise<void> {
  await runTx(STORE_QUEUE, 'readwrite', (store) => store.delete(id));
}

export async function bumpSyncQueueRetry(item: SyncQueueItem): Promise<void> {
  if (item.retries + 1 >= MAX_RETRIES) {
    await removeSyncQueueItem(item.id);
    return;
  }
  await runTx(STORE_QUEUE, 'readwrite', (store) =>
    store.put({ ...item, retries: item.retries + 1 })
  );
}
