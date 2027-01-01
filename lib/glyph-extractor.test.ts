import test from 'node:test';
import assert from 'node:assert/strict';
import {
  extractGlyphFromBitmap,
  extractGlyphFromStrokes,
  parseGlyphSvgPrimitives,
} from './glyph-extractor';

test('extractGlyphFromBitmap extracts compact vector SVG and symbol candidates without image data', () => {
  const width = 24;
  const height = 24;
  const rgba = new Uint8ClampedArray(width * height * 4);
  // Fill white paper background
  for (let i = 0; i < rgba.length; i += 4) {
    rgba[i] = 250;
    rgba[i + 1] = 250;
    rgba[i + 2] = 250;
    rgba[i + 3] = 255;
  }
  // Draw a crisp dark cross/sparkle glyph in the center
  for (let y = 4; y < 20; y++) {
    for (let x = 10; x < 14; x++) {
      const idx = (y * width + x) * 4;
      rgba[idx] = 15;
      rgba[idx + 1] = 15;
      rgba[idx + 2] = 15;
    }
  }
  for (let y = 10; y < 14; y++) {
    for (let x = 4; x < 20; x++) {
      const idx = (y * width + x) * 4;
      rgba[idx] = 15;
      rgba[idx + 1] = 15;
      rgba[idx + 2] = 15;
    }
  }

  const res = extractGlyphFromBitmap(rgba, width, height, { threshold: 140 });
  assert.equal(res.empty, false);
  assert.match(res.svgAsset, /^<svg[^>]+viewBox="0 0 64 64"/);
  assert.doesNotMatch(res.svgAsset, /data:image\//);
  assert.ok(res.candidates.length >= 3);
  assert.ok(res.suggestedFont.baseStyleId.length > 0);

  const parsed = parseGlyphSvgPrimitives(res.svgAsset);
  assert.ok(parsed);
  assert.ok(parsed.rects.length > 0);
});

test('extractGlyphFromBitmap returns empty flag on blank frame', () => {
  const rgba = new Uint8ClampedArray(16 * 16 * 4).fill(255);
  const res = extractGlyphFromBitmap(rgba, 16, 16);
  assert.equal(res.empty, true);
  assert.equal(res.svgAsset, '');
});

test('extractGlyphFromStrokes turns Draw Pad strokes into vector glyph SVG and font suggestion', () => {
  const res = extractGlyphFromStrokes([
    {
      color: '#111110',
      size: 6,
      points: [
        { x: 40, y: 20 },
        { x: 120, y: 20 },
        { x: 80, y: 120 },
      ],
    },
  ]);

  assert.equal(res.empty, false);
  assert.match(res.svgAsset, /stroke="currentColor"/);
  assert.ok(res.candidates.length > 0);
  const parsed = parseGlyphSvgPrimitives(res.svgAsset);
  assert.ok(parsed);
  assert.equal(parsed.paths.length, 1);
});
