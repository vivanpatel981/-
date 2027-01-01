import assert from 'node:assert/strict';
import test from 'node:test';
import {
  GI_NOTES_KEY,
  GI_NOTES_MAX_ITEMS,
  createNote,
  deleteNote,
  loadNotes,
  searchNotes,
  updateNote,
} from './notes-store';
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

test('notes-store enforces 50-item cap and recovers from corrupt JSON safely', () => {
  const { storage, map } = makeMemoryStorage();
  map.set(GI_NOTES_KEY, '{corrupt json');
  assert.deepEqual(loadNotes(storage), []);

  for (let i = 0; i < 60; i++) {
    createNote(
      {
        id: `n_${i}`,
        kind: 'text',
        title: `Note ${i}`,
        content: `Body ${i}`,
        now: 1000 + i,
      },
      storage
    );
  }

  const all = loadNotes(storage);
  assert.equal(all.length, GI_NOTES_MAX_ITEMS);
  assert.equal(all[0].id, 'n_59');
  assert.equal(all[49].id, 'n_10');
});

test('notes-store supports update, search, and delete across kinds', () => {
  const { storage } = makeMemoryStorage();
  const { note: textNote } = createNote(
    { kind: 'text', title: 'Reel Hook', content: 'Minimal bold caption', now: 100 },
    storage
  );
  createNote(
    { kind: 'symbol', title: 'Arrows', symbols: ['→', '✦'], content: '→ ✦', now: 200 },
    storage
  );
  createNote(
    {
      kind: 'image',
      title: 'Studio Snap',
      content: 'Dark backdrop',
      imageUrl: 'data:image/png;base64,AAA',
      now: 300,
    },
    storage
  );

  updateNote(textNote.id, { content: 'Updated reel hook', now: 400 }, storage);
  const loaded = loadNotes(storage);
  assert.equal(loaded[0].id, textNote.id);
  assert.equal(loaded[0].content, 'Updated reel hook');

  assert.equal(searchNotes(loaded, 'reel', 'text').length, 1);
  assert.equal(searchNotes(loaded, '✦', 'symbol').length, 1);
  assert.equal(searchNotes(loaded, 'snap', 'image').length, 1);

  const afterDelete = deleteNote(textNote.id, storage);
  assert.equal(afterDelete.length, 2);
});

test('notes-store drops image thumbnails on QuotaExceededError before dropping text notes', () => {
  const { storage } = makeMemoryStorage(1200);
  createNote({ id: 't1', kind: 'text', title: 'Important Text', content: 'Keep me safe', now: 100 }, storage);
  const largePng = `data:image/png;base64,${'A'.repeat(2500)}`;
  const res = createNote(
    {
      id: 'img1',
      kind: 'image',
      title: 'Heavy Image Note',
      content: 'Caption kept even without preview',
      imageUrl: largePng,
      now: 200,
    },
    storage
  );

  assert.equal(res.strippedImages, true);
  const loaded = loadNotes(storage);
  assert.equal(loaded.length, 2);
  assert.equal(loaded.some((n) => n.id === 't1' && n.content === 'Keep me safe'), true);
  const imgEntry = loaded.find((n) => n.id === 'img1');
  assert.ok(imgEntry);
  assert.equal(imgEntry.imageUrl, undefined);
});
