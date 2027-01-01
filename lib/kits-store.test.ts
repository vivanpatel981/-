import assert from 'node:assert/strict';
import test from 'node:test';
import {
  GI_KITS_KEY,
  GI_KITS_MAX_ITEMS,
  addItemToKit,
  createKit,
  deleteKit,
  loadKits,
  moveKitItem,
  removeItemFromKit,
  renameKit,
  searchKits,
  togglePinKit,
} from './kits-store';
import type { StorageLike } from './local-store';

function makeMemoryStorage(maxBytes = Infinity): {
  storage: StorageLike;
  map: Map<string, string>;
} {
  const map = new Map<string, string>();
  return {
    map,
    storage: {
      getItem: (k) => (map.has(k) ? map.get(k)! : null),
      setItem: (k, v) => {
        if (v.length > maxBytes) {
          const err = new Error('QuotaExceededError');
          err.name = 'QuotaExceededError';
          throw err;
        }
        map.set(k, v);
      },
      removeItem: (k) => {
        map.delete(k);
      },
    },
  };
}

test('kits-store enforces 50-kit cap and handles corrupt JSON safely', () => {
  const { storage, map } = makeMemoryStorage();
  map.set(GI_KITS_KEY, 'not-json');
  assert.deepEqual(loadKits(storage), []);

  for (let i = 0; i < 60; i++) {
    createKit({ id: `k_${i}`, name: `Kit ${i}`, now: 1000 + i }, storage);
  }
  const kits = loadKits(storage);
  assert.equal(kits.length, GI_KITS_MAX_ITEMS);
  assert.equal(kits[0].id, 'k_59');
});

test('kits-store supports pin sorting, rename, add/reorder/remove items, and delete', () => {
  const { storage } = makeMemoryStorage();
  const { kit: bioKit } = createKit({ id: 'bio', name: 'Daily Bio', now: 100 }, storage);
  const { kit: titleKit } = createKit({ id: 'titles', name: 'Reel Titles', now: 200 }, storage);

  // Newer unpinned kit comes first initially
  assert.equal(loadKits(storage)[0].id, titleKit.id);

  // Pinning Daily Bio moves it to the top
  togglePinKit(bioKit.id, storage, 250);
  assert.equal(loadKits(storage)[0].id, bioKit.id);
  assert.equal(loadKits(storage)[0].pinned, true);

  renameKit(bioKit.id, 'Daily IG Bio', storage, 300);
  assert.equal(loadKits(storage)[0].name, 'Daily IG Bio');

  addItemToKit(
    bioKit.id,
    { id: 'item_a', kind: 'symbol', label: 'Sparkle', value: '✦' },
    storage,
    310
  );
  addItemToKit(
    bioKit.id,
    { id: 'item_b', kind: 'font', label: 'Bold Serif', value: '𝐃𝐞𝐬𝐢𝐠𝐧𝐞𝐫', fontStyleId: 'bold' },
    storage,
    320
  );

  let loaded = loadKits(storage)[0];
  assert.deepEqual(
    loaded.items.map((x) => x.id),
    ['item_b', 'item_a']
  );

  // Move item_b down
  moveKitItem(bioKit.id, 'item_b', 'down', storage, 330);
  loaded = loadKits(storage)[0];
  assert.deepEqual(
    loaded.items.map((x) => x.id),
    ['item_a', 'item_b']
  );

  // Search
  assert.equal(searchKits(loadKits(storage), 'Sparkle').length, 1);

  // Remove item & delete kit
  removeItemFromKit(bioKit.id, 'item_a', storage, 340);
  assert.equal(loadKits(storage)[0].items.length, 1);

  const afterDel = deleteKit(titleKit.id, storage);
  assert.equal(afterDel.length, 1);
});

test('kits-store survives QuotaExceededError without crashing', () => {
  const { storage } = makeMemoryStorage(1200);
  for (let i = 0; i < 12; i++) {
    createKit({ id: `q_${i}`, name: `Saved Kit ${i}`, now: 100 + i }, storage);
  }
  const loaded = loadKits(storage);
  assert.ok(loaded.length >= 1);
});
