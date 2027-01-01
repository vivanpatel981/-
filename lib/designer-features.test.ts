import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildZipBlobFromEntries,
  generateSafeFilename,
  renderDesignToSvg,
} from './batch-export';
import {
  filterRetryableQueueItems,
  mergeHistoryRecords,
  type CachedHistoryRecord,
  type SyncQueueItem,
} from './offline-db';

test('generateSafeFilename strips unsafe characters and diacritics cleanly', () => {
  assert.equal(generateSafeFilename('Hello World! / #1'), 'hello-world-1');
  assert.equal(generateSafeFilename('Café Décor'), 'cafe-decor');
  assert.equal(generateSafeFilename('***'), 'design');
  assert.equal(generateSafeFilename('', 'fallback'), 'fallback');
});

test('renderDesignToSvg outputs valid zero-gradient SVG with RTL and AI shapes', () => {
  const svg = renderDesignToSvg({
    text: 'أهلاً بالمصمم',
    aspectRatio: '16:9',
    fontFamily: '"Noto Sans Arabic", sans-serif',
    fontWeight: 700,
    fontSize: 96,
    textColor: '#FFFFFF',
    accentEffectColor: '#1D4ED8',
    effect: 'outline',
    textAlign: 'auto',
    padding: 96,
    lineHeight: 1.2,
    bgMode: 'ai',
    bgColor: '#111110',
    aiScene: {
      baseColor: '#111110',
      accentColor: '#1D4ED8',
      suggestedTextColor: '#FFFFFF',
      patternType: 'grid',
      layers: [
        { kind: 'circle', x: 20, y: 30, size: 18, color: '#1D4ED8', opacity: 0.7 },
        { kind: 'ring', x: 80, y: 70, size: 22, color: '#FFFFFF', opacity: 0.4, strokeWidth: 4 },
      ],
    },
  });

  assert.match(svg, /^<\?xml version="1\.0" encoding="UTF-8"\?>/);
  assert.match(svg, /viewBox="0 0 1920 1080"/);
  assert.match(svg, /direction="rtl"/);
  assert.match(svg, /<circle /);
  assert.doesNotMatch(svg, /linearGradient|radialGradient/i);
});

test('renderDesignToSvg applies flat bgDim scrim overlay without gradients', () => {
  const svg = renderDesignToSvg(
    {
      text: 'Dimmed',
      aspectRatio: '1:1',
      fontFamily: '"Bricolage Grotesque", sans-serif',
      fontWeight: 700,
      fontSize: 96,
      textColor: '#06B6D4',
      accentEffectColor: '#111110',
      effect: 'shadow',
      textAlign: 'center',
      padding: 96,
      lineHeight: 1.15,
      bgMode: 'gallery',
      bgColor: '#111110',
      bgDim: 0.45,
    },
    'data:image/png;base64,AAA'
  );

  assert.match(svg, /fill="#111110" fill-opacity="0\.45"/);
  assert.doesNotMatch(svg, /linearGradient|radialGradient/i);
});

test('renderDesignToSvg includes clean non-blocking corner micro-mark by default and omits when toggled off', () => {
  const base = {
    text: 'Watermark Check',
    aspectRatio: '16:9' as const,
    fontFamily: '"Bricolage Grotesque", sans-serif',
    fontWeight: 700,
    fontSize: 96,
    textColor: '#FFFFFF',
    accentEffectColor: '#1D4ED8',
    effect: 'none' as const,
    textAlign: 'center' as const,
    padding: 96,
    lineHeight: 1.15,
    bgMode: 'preset' as const,
    bgColor: '#111110',
  };

  const withMark = renderDesignToSvg(base);
  assert.match(withMark, /<g opacity="0\.25" aria-hidden="true">/);
  assert.match(withMark, /Glyphink<\/text>/);
  assert.match(withMark, /fill="#FFFFFF"/);
  assert.doesNotMatch(withMark, /linearGradient|radialGradient/i);

  const withoutMark = renderDesignToSvg({ ...base, showWatermark: false });
  assert.doesNotMatch(withoutMark, /<g opacity="0\.25"/);
});

test('renderDesignToSvg rejects unsafe non-image href protocols', () => {
  const svg = renderDesignToSvg(
    {
      text: 'Safe',
      aspectRatio: '1:1',
      fontFamily: '"DM Sans", sans-serif',
      fontWeight: 700,
      fontSize: 96,
      textColor: '#111110',
      accentEffectColor: '#1D4ED8',
      effect: 'none',
      textAlign: 'center',
      padding: 96,
      lineHeight: 1.15,
      bgMode: 'gallery',
      bgColor: '#FFFFFF',
    },
    'javascript:alert(1)'
  );
  assert.doesNotMatch(svg, /javascript:/i);
  assert.doesNotMatch(svg, /<image /i);
});

test('buildZipBlobFromEntries packages PNG/SVG entries cleanly', async () => {
  const blob = await buildZipBlobFromEntries([
    { path: 'png/sample.png', data: new Uint8Array([137, 80, 78, 71]) },
    { path: 'svg/sample.svg', data: '<svg xmlns="http://www.w3.org/2000/svg"></svg>' },
  ]);
  assert.ok(blob.size > 0);
});

test('mergeHistoryRecords deduplicates and sorts newest-first', () => {
  const older: CachedHistoryRecord = {
    id: 'a',
    ownerId: 'u1',
    type: 'font',
    title: 'Old',
    content: 'hi',
    meta: {},
    createdAtMs: 100,
  };
  const newerCopy: CachedHistoryRecord = { ...older, title: 'Updated', createdAtMs: 250 };
  const second: CachedHistoryRecord = {
    id: 'b',
    ownerId: 'u1',
    type: 'symbol',
    title: 'Star',
    content: '✦',
    meta: {},
    createdAtMs: 300,
  };

  const merged = mergeHistoryRecords([newerCopy], [older, second]);
  assert.equal(merged.length, 2);
  assert.equal(merged[0].id, 'b');
  assert.equal(merged[1].title, 'Updated');
});

test('filterRetryableQueueItems drops exhausted operations and preserves FIFO order', () => {
  const items: SyncQueueItem[] = [
    { id: '2', opType: 'history_create', ownerId: 'u1', payload: {}, createdAtMs: 20, retries: 0 },
    { id: '1', opType: 'shared_font', ownerId: 'u1', payload: {}, createdAtMs: 10, retries: 2 },
    { id: '3', opType: 'history_delete', ownerId: 'u1', payload: {}, createdAtMs: 30, retries: 5 },
  ];
  const filtered = filterRetryableQueueItems(items, 5);
  assert.deepEqual(
    filtered.map((x) => x.id),
    ['1', '2']
  );
});
