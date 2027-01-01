import assert from 'node:assert/strict';
import test from 'node:test';
import {
  applyHighContrastToPixels,
  clampCropRect,
  normalizeAndCenterStrokes,
  smoothStrokePoints,
  strokesToSvg,
  suggestStudioPresetName,
} from './studio-utils';

test('smoothStrokePoints anchors endpoints and inserts smoothed points', () => {
  const pts = [
    { x: 0, y: 0 },
    { x: 50, y: 100 },
    { x: 100, y: 0 },
  ];
  const smoothed = smoothStrokePoints(pts, 1);
  assert.ok(smoothed.length > pts.length);
  assert.deepEqual(smoothed[0], { x: 0, y: 0 });
  assert.deepEqual(smoothed[smoothed.length - 1], { x: 100, y: 0 });
});

test('normalizeAndCenterStrokes centers and scales strokes cleanly ignoring eraser', () => {
  const strokes = [
    {
      color: '#111110',
      size: 6,
      points: [
        { x: 10, y: 10 },
        { x: 110, y: 10 },
        { x: 110, y: 60 },
      ],
    },
    {
      color: '#ffffff',
      size: 20,
      eraser: true,
      points: [
        { x: 400, y: 400 },
        { x: 450, y: 450 },
      ],
    },
  ];
  const normalized = normalizeAndCenterStrokes(strokes, 512, 512, 0.14);
  assert.equal(normalized.length, 1);
  assert.equal(normalized[0].eraser, false);
  const xs = normalized[0].points.map((p) => p.x);
  const avgX = xs.reduce((a, b) => a + b, 0) / xs.length;
  assert.ok(avgX > 150 && avgX < 360);
});

test('strokesToSvg outputs crisp zero-gradient SVG with rounded paths', () => {
  const svg = strokesToSvg(
    [
      {
        color: '#1d4ed8',
        size: 8,
        points: [
          { x: 10, y: 10 },
          { x: 60, y: 80 },
          { x: 120, y: 20 },
        ],
      },
    ],
    256,
    256,
    { backgroundColor: '#ffffff', title: 'Spark' }
  );
  assert.match(svg, /<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg"/);
  assert.match(svg, /stroke-linecap="round"/);
  assert.match(svg, /<title>Spark<\/title>/);
  assert.doesNotMatch(svg, /gradient/i);
});

test('clampCropRect handles negative drag directions and image bounds', () => {
  const rect = clampCropRect({ x: 300, y: 250, width: -120, height: -100 }, 400, 300);
  assert.deepEqual(rect, { x: 180, y: 150, width: 120, height: 100 });

  const clamped = clampCropRect({ x: -20, y: 295, width: 10, height: 10 }, 200, 300, 20);
  assert.equal(clamped.x, 0);
  assert.ok(clamped.width >= 20);
  assert.ok(clamped.y + clamped.height <= 300);
});

test('applyHighContrastToPixels binarizes and supports inversion', () => {
  // 2 pixels: dark ink (20,20,20) and light paper (240,240,240)
  const raw = new Uint8ClampedArray([20, 20, 20, 255, 240, 240, 240, 255]);
  const normal = applyHighContrastToPixels(raw, 150, false, true);
  assert.equal(normal[0], 17);
  assert.equal(normal[4], 255);

  const inverted = applyHighContrastToPixels(raw, 150, true, true);
  assert.equal(inverted[0], 238);
  assert.equal(inverted[4], 0);
});

test('suggestStudioPresetName falls back gracefully when unnamed', () => {
  assert.equal(suggestStudioPresetName('symbol', '  Ink Crown ', ['bold']), 'Ink Crown');
  assert.equal(suggestStudioPresetName('font', '', ['sharp-serif']), 'Sharp Serif Font');
  assert.equal(suggestStudioPresetName('background', '', []), 'Custom Layout Background');
});
