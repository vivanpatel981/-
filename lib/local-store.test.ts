import assert from 'node:assert/strict';
import test from 'node:test';
import {
  clearTfHistory,
  deleteTfGalleryItem,
  deleteTfHistoryItem,
  ensureGallerySnapshot,
  getGallery,
  getGallerySnapshotMeta,
  importRecordsFromJson,
  loadTfGallery,
  loadTfHistory,
  markAllGalleryItemsSeen,
  saveToGallery,
  saveToLocalStore,
  serializeRecordsToJson,
  TF_GALLERY_BASELINE_KEY,
  TF_GALLERY_KEY,
  TF_GALLERY_MAX_ITEMS,
  TF_HISTORY_KEY,
  type StorageLike,
  type TextForgePreset,
} from './local-store';

function createMemoryStorage(maxChars?: number): StorageLike & { store: Map<string, string> } {
  const store = new Map<string, string>();
  return {
    store,
    getItem(key: string) {
      return store.get(key) ?? null;
    },
    setItem(key: string, value: string) {
      if (maxChars !== undefined) {
        let used = 0;
        for (const [k, v] of store.entries()) {
          if (k !== key) used += v.length;
        }
        if (used + value.length > maxChars) {
          const err = new Error('QuotaExceededError: storage limit exceeded');
          err.name = 'QuotaExceededError';
          throw err;
        }
      }
      store.set(key, value);
    },
    removeItem(key: string) {
      store.delete(key);
    },
  };
}

function makePreset(label: string, kind: TextForgePreset['kind'] = 'image'): TextForgePreset {
  return {
    kind,
    title: label,
    text: label,
    font: 'Syne',
    fontFamily: '"Syne", sans-serif',
    symbols: ['◆', '✦'],
    theme: 'neon cobalt',
    canvas_keywords: ['3d-extrude', 'cobalt-grid', 'bold-frame'],
    bgMode: 'ai',
    bgColor: '#0b1120',
    textColor: '#ffffff',
    accentEffectColor: '#2563eb',
    effect: 'glow',
    aspectRatio: '16:9',
  };
}

test('saveToLocalStore persists to tf_history and tf_gallery_store', () => {
  const storage = createMemoryStorage();
  const res = saveToLocalStore(
    {
      text: 'Text Forge',
      font: 'Syne',
      symbols: ['◆'],
      theme: 'cobalt',
      canvas_keywords: ['3d-extrude', 'cobalt-grid', 'bold-frame'],
      preset: makePreset('Text Forge'),
      thumbnail: 'data:image/png;base64,AAA',
    },
    storage
  );

  assert.equal(res.historyStored, true);
  assert.equal(res.galleryStored, true);
  assert.equal(res.compactFallback, false);
  assert.ok(storage.getItem(TF_HISTORY_KEY));
  assert.ok(storage.getItem(TF_GALLERY_KEY));
  assert.equal(loadTfHistory(storage).length, 1);
  assert.equal(loadTfGallery(storage).length, 1);
});

test('tf_gallery_store is strictly capped at latest 50 items', () => {
  const storage = createMemoryStorage();
  for (let i = 1; i <= 62; i++) {
    saveToLocalStore(
      {
        id: `rec_${i}`,
        timestamp: 1000 + i,
        text: `Poster ${i}`,
        font: 'Syne',
        symbols: ['◆'],
        theme: `theme-${i}`,
        canvas_keywords: ['3d-extrude', 'cobalt-grid', `tok-${i}`],
        preset: makePreset(`Poster ${i}`),
      },
      storage
    );
  }

  const gallery = loadTfGallery(storage);
  assert.equal(gallery.length, TF_GALLERY_MAX_ITEMS);
  assert.equal(gallery[0].id, 'rec_62');
  assert.equal(gallery[gallery.length - 1].id, 'rec_13');

  const history = loadTfHistory(storage);
  assert.equal(history.length, 62);
});

test('QuotaExceededError falls back gracefully to compact preset JSON without thumbnail', () => {
  // Enough space for compact preset JSON (~400 chars per record), NOT enough for large PNG dataURL
  const storage = createMemoryStorage(2500);
  const giantPng = `data:image/png;base64,${'A'.repeat(4000)}`;

  const res = saveToLocalStore(
    {
      id: 'quota_test',
      timestamp: 5000,
      text: 'Big Canvas',
      font: 'Anton',
      symbols: ['⚡'],
      theme: 'dark-neon',
      canvas_keywords: ['3d-extrude', 'neon-glow', 'crisp-frame'],
      preset: makePreset('Big Canvas', 'background'),
      thumbnail: giantPng,
    },
    storage
  );

  assert.equal(res.historyStored, true);
  assert.equal(res.galleryStored, true);
  assert.equal(res.compactFallback, true);
  assert.equal(res.record.thumbnail, undefined);

  const saved = loadTfHistory(storage)[0];
  assert.equal(saved.id, 'quota_test');
  assert.equal(saved.thumbnail, undefined);
  assert.deepEqual(saved.canvas_keywords, ['3d-extrude', 'neon-glow', 'crisp-frame']);
  assert.equal(saved.preset.bgColor, '#0b1120');
});

test('delete, clear history, and export JSON work cleanly', () => {
  const storage = createMemoryStorage();
  saveToLocalStore(
    {
      id: 'a',
      timestamp: 100,
      text: 'Alpha',
      font: 'Syne',
      symbols: ['✦'],
      theme: 'mono',
      canvas_keywords: ['grid', 'mono', 'frame'],
      preset: makePreset('Alpha', 'font'),
    },
    storage
  );
  saveToLocalStore(
    {
      id: 'b',
      timestamp: 200,
      text: 'Beta',
      font: 'Anton',
      symbols: ['◆'],
      theme: 'bold',
      canvas_keywords: ['3d', 'bold', 'shadow'],
      preset: makePreset('Beta', 'image'),
    },
    storage
  );

  deleteTfHistoryItem('a', storage);
  assert.deepEqual(
    loadTfHistory(storage).map((x) => x.id),
    ['b']
  );

  deleteTfGalleryItem('b', storage);
  assert.deepEqual(
    loadTfGallery(storage).map((x) => x.id),
    ['a']
  );

  const json = JSON.parse(serializeRecordsToJson(loadTfHistory(storage), 'tf_history'));
  assert.equal(json.app, 'Glyphink');
  assert.equal(json.store, 'tf_history');
  assert.equal(json.count, 1);
  assert.equal(TF_HISTORY_KEY, 'tf_history');
  assert.equal(TF_GALLERY_KEY, 'tf_gallery_store');

  clearTfHistory(storage);
  assert.equal(loadTfHistory(storage).length, 0);
});

test('async getGallery() and saveToGallery() wrap tf_gallery_store cleanly', async () => {
  const storage = createMemoryStorage();
  const saveRes = await saveToGallery(
    {
      id: 'async_1',
      timestamp: 900,
      text: 'Async Card',
      font: 'Syne',
      symbols: ['◈'],
      theme: 'cobalt',
      canvas_keywords: ['3d-extrude', 'cobalt-grid', 'frame'],
      preset: makePreset('Async Card'),
    },
    storage
  );
  assert.equal(saveRes.galleryStored, true);
  const rows = await getGallery(storage);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].id, 'async_1');
});

test('importRecordsFromJson merges valid backups, skips malformed items, and rejects bad JSON', () => {
  const storage = createMemoryStorage();
  saveToLocalStore(
    {
      id: 'orig_1',
      timestamp: 100,
      text: 'Original',
      font: 'Syne',
      symbols: ['✦'],
      theme: 'mono',
      canvas_keywords: ['grid', 'mono', 'frame'],
      preset: makePreset('Original'),
    },
    storage
  );

  const backupJson = JSON.stringify({
    app: 'Text Forge',
    store: 'tf_gallery_store',
    items: [
      {
        id: 'imp_1',
        timestamp: 500,
        text: 'Shared Poster',
        font: 'Anton',
        symbols: ['⚡'],
        theme: 'cobalt',
        canvas_keywords: ['3d-extrude', 'bold', 'grid'],
        preset: makePreset('Shared Poster'),
      },
      { bad: true },
    ],
  });

  const imported = importRecordsFromJson(backupJson, 'tf_gallery_store', storage);
  assert.equal(imported.importedCount, 1);
  assert.equal(imported.skippedCount, 1);
  assert.equal(loadTfGallery(storage).length, 2);
  assert.equal(loadTfGallery(storage)[0].id, 'imp_1');

  assert.throws(() => importRecordsFromJson('{not json', 'tf_history', storage));
  assert.throws(() => importRecordsFromJson('{"items":[]}', 'tf_history', storage));
});

test('gallery snapshot records tf_gallery_baseline and detects new items on returning visit', () => {
  const storage = createMemoryStorage();
  saveToLocalStore(
    {
      id: 'base_1',
      timestamp: 100,
      text: 'Base Poster',
      font: 'Syne',
      symbols: ['✦'],
      theme: 'minimal',
      canvas_keywords: ['minimal', 'ink', 'grid'],
      preset: makePreset('Base Poster', 'font'),
    },
    storage
  );

  const firstVisit = ensureGallerySnapshot(storage);
  assert.equal(firstVisit.isFirstVisit, true);
  assert.deepEqual(firstVisit.baselineIds, ['base_1']);
  assert.deepEqual(firstVisit.newItemIds, []);
  assert.ok(storage.getItem(TF_GALLERY_BASELINE_KEY));

  saveToLocalStore(
    {
      id: 'studio_2',
      timestamp: 200,
      text: 'Bolt Sketch',
      font: 'Anton',
      symbols: ['✎'],
      theme: 'bold ink',
      canvas_keywords: ['symbol', 'hand-drawn', 'minimal'],
      preset: { ...makePreset('Bolt Sketch', 'symbol'), source: 'draw' },
    },
    storage
  );

  const returning = getGallerySnapshotMeta(storage);
  assert.equal(returning.isFirstVisit, false);
  assert.deepEqual(returning.newItemIds, ['studio_2']);

  markAllGalleryItemsSeen(storage);
  assert.deepEqual(getGallerySnapshotMeta(storage).newItemIds, []);
});

test('image presets persist textColor, effect, bgDim, and bgSourceRef without colliding in gallery', () => {
  const storage = createMemoryStorage();
  saveToLocalStore(
    {
      id: 'img_1',
      timestamp: 1000,
      text: 'Hero',
      font: 'Syne',
      symbols: [],
      theme: 'Syne (1:1)',
      canvas_keywords: [],
      preset: {
        ...makePreset('Hero', 'image'),
        textColor: '#06B6D4',
        effect: 'outline',
        bgDim: 0.35,
        bgSourceRef: { kind: 'history', id: 'draw_1', label: 'Ink Star' },
      },
    },
    storage
  );
  saveToLocalStore(
    {
      id: 'img_2',
      timestamp: 1001,
      text: 'Hero',
      font: 'Syne',
      symbols: [],
      theme: 'Syne (1:1)',
      canvas_keywords: [],
      preset: {
        ...makePreset('Hero', 'image'),
        textColor: '#FACC15',
        effect: 'shadow',
        bgDim: 0.6,
        bgSourceRef: { kind: 'gallery', id: 'gal_1', label: 'Sunset Scene' },
      },
    },
    storage
  );

  const gallery = loadTfGallery(storage);
  assert.equal(gallery.length, 2);
  assert.equal(gallery[0].preset.textColor, '#FACC15');
  assert.equal(gallery[0].preset.effect, 'shadow');
  assert.equal(gallery[0].preset.bgDim, 0.6);
  assert.deepEqual(gallery[0].preset.bgSourceRef, {
    kind: 'gallery',
    id: 'gal_1',
    label: 'Sunset Scene',
  });
  assert.equal(gallery[1].preset.textColor, '#06B6D4');
  assert.equal(gallery[1].preset.bgDim, 0.35);
});

test('loadTfHistory safely normalizes corrupted records without crashing signature dedupe', () => {
  const storage = createMemoryStorage();
  storage.setItem(
    TF_HISTORY_KEY,
    JSON.stringify([
      {
        id: 'corrupt_1',
        timestamp: 500,
        text: 'Legacy',
        symbols: null,
        canvas_keywords: 'not-an-array',
        thumbnail: 'javascript:alert(1)',
        preset: { kind: 'font', title: 'Legacy' },
      },
      { id: 'bad_ts', timestamp: NaN, text: 'Skip', preset: { kind: 'font' } },
      'junk',
    ])
  );

  const history = loadTfHistory(storage);
  assert.equal(history.length, 1);
  assert.deepEqual(history[0].symbols, []);
  assert.deepEqual(history[0].canvas_keywords, []);
  assert.equal(history[0].thumbnail, undefined);

  // Saving a new entry should not throw when deduping against normalized legacy entry
  const res = saveToLocalStore(
    {
      id: 'new_1',
      timestamp: 600,
      text: 'Fresh',
      font: 'Syne',
      symbols: ['✦'],
      theme: 'mono',
      canvas_keywords: ['grid'],
      preset: makePreset('Fresh', 'font'),
    },
    storage
  );
  assert.equal(res.historyStored, true);
  assert.equal(res.galleryStored, true);
});

test('QuotaExceededError strips oversized svgAsset strings before dropping preset', () => {
  const storage = createMemoryStorage(2500);
  const giantSvg = `<svg xmlns="http://www.w3.org/2000/svg">${'<circle r="1"/>'.repeat(900)}</svg>`;
  const res = saveToLocalStore(
    {
      id: 'big_svg',
      timestamp: 700,
      text: 'Vector',
      font: 'Syne',
      symbols: ['◈'],
      theme: 'minimal',
      canvas_keywords: ['svg', 'vector'],
      preset: {
        ...makePreset('Vector', 'image'),
        svgAsset: giantSvg,
      },
    },
    storage
  );

  assert.equal(res.historyStored, true);
  assert.equal(res.compactFallback, true);
  const saved = loadTfHistory(storage)[0];
  assert.equal(saved.id, 'big_svg');
  assert.equal(saved.preset.svgAsset, undefined);
});
