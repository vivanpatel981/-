import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeTextKey,
  normalizeVisualToken,
  getFontContentHash,
  getSymbolContentHash,
  getBackgroundContentHash,
  findDuplicateByHashOrKey,
  isValidFirestoreId,
  sanitizeHexColor,
} from './normalize-dedupe';
import { applyFontStyle, detectScript, BUILTIN_FONT_STYLES } from './font-transforms';
import { BUILTIN_SYMBOLS, EMOJI_LIBRARY } from './symbols-data';
import {
  clampPositionPercent,
  getCanvasDimensions,
  getPresetPositionCoords,
  hitTestTextLayer,
  shouldWatermarkShiftLeft,
  wrapTextLines,
  type CanvasTextLayer,
} from './canvas-renderer';
import { renderDesignToSvg } from './batch-export';

test('normalization strips redundant whitespace and lowercases keys', () => {
  assert.equal(normalizeTextKey('  Hello   WORLD \n '), 'hello world');
  assert.equal(normalizeVisualToken('  ★\u200B✦  '), '★✦');
});

test('deterministic hashes deduplicate equivalent items and match Firestore ID rules', () => {
  const h1 = getFontContentHash({
    name: 'Royal Sparkle',
    baseStyleId: 'boldScript',
    prefix: '  ✧  ',
    suffix: '✧',
    separator: '',
    combiner: '',
  });
  const h2 = getFontContentHash({
    name: 'Different Label Same Style',
    baseStyleId: 'BOLDSCRIPT',
    prefix: '✧',
    suffix: '  ✧',
    separator: '',
    combiner: '',
  });
  assert.equal(h1, h2);
  assert.equal(isValidFirestoreId(h1), true);

  const s1 = getSymbolContentHash({ value: '  ★   ✦  ' });
  const s2 = getSymbolContentHash({ value: '★ ✦' });
  assert.equal(s1, s2);
  assert.equal(isValidFirestoreId(s1), true);

  const b1 = getBackgroundContentHash({
    baseColor: '#111110',
    accentColor: '#1D4ED8',
    patternType: 'grid',
    prompt: '  Cobalt   Grid ',
    layers: [{ kind: 'circle', x: 50, y: 50, size: 40, color: '#1d4ed8', opacity: 0.5 }],
  });
  const b2 = getBackgroundContentHash({
    baseColor: '#111110',
    accentColor: '#1d4ed8',
    patternType: 'GRID',
    prompt: 'cobalt grid',
    layers: [{ kind: 'circle', x: 50.2, y: 49.8, size: 40, color: '#1D4ED8', opacity: 0.5 }],
  });
  assert.equal(b1, b2);
  assert.equal(isValidFirestoreId(b1), true);
});

test('findDuplicateByHashOrKey locates existing record', () => {
  const catalog = [{ contentHash: 'symbol_abc', value: '✦' }];
  const found = findDuplicateByHashOrKey(catalog, 'symbol_abc');
  assert.ok(found);
  assert.equal(found.value, '✦');
  assert.equal(findDuplicateByHashOrKey(catalog, 'symbol_missing'), null);
});

test('sanitizeHexColor validates 3 and 6 digit hex codes', () => {
  assert.equal(sanitizeHexColor('#0F0'), '#00ff00');
  assert.equal(sanitizeHexColor('#1D4ED8'), '#1d4ed8');
  assert.equal(sanitizeHexColor('javascript:alert(1)', '#111110'), '#111110');
});

test('Unicode font styles and symbols libraries are expanded, unique, and transform Latin cleanly', () => {
  assert.ok(BUILTIN_FONT_STYLES.length >= 75);
  const fontIds = new Set(BUILTIN_FONT_STYLES.map((s) => s.id));
  assert.equal(fontIds.size, BUILTIN_FONT_STYLES.length);
  for (const style of BUILTIN_FONT_STYLES) {
    const out = applyFontStyle('Designer', style);
    assert.ok(out.length > 0, `Empty output for ${style.id}`);
  }

  assert.ok(BUILTIN_SYMBOLS.length >= 280);
  const symIds = new Set(BUILTIN_SYMBOLS.map((s) => s.id));
  assert.equal(symIds.size, BUILTIN_SYMBOLS.length);
  assert.ok(EMOJI_LIBRARY.length >= 190);
});

test('multi-language scripts stay intact without corruption and detect RTL', () => {
  const hindi = 'नमस्ते';
  const punjabi = 'ਸਤਿ ਸ੍ਰੀ ਅਕਾਲ';
  const arabic = 'مرحبا';

  assert.equal(detectScript(hindi).hasNonLatin, true);
  assert.equal(detectScript(punjabi).hasNonLatin, true);
  assert.equal(detectScript(arabic).isRtl, true);
  assert.equal(detectScript('Designer').isRtl, false);

  const boldStyle = BUILTIN_FONT_STYLES.find((s) => s.id === 'bold')!;
  assert.equal(applyFontStyle(hindi, boldStyle), hindi);
  assert.equal(applyFontStyle(punjabi, boldStyle), punjabi);
  assert.equal(applyFontStyle(arabic, boldStyle), arabic);

  const frameStyle = BUILTIN_FONT_STYLES.find((s) => s.id === 'royalBracket')!;
  assert.equal(applyFontStyle(hindi, frameStyle), `【 ${hindi} 】`);
});

test('canvas dimensions and word wrapping work across aspect ratios', () => {
  assert.deepEqual(getCanvasDimensions('1:1'), { width: 1080, height: 1080 });
  assert.deepEqual(getCanvasDimensions('16:9'), { width: 1920, height: 1080 });
  assert.deepEqual(getCanvasDimensions('9:16'), { width: 1080, height: 1920 });

  const lines = wrapTextLines('One two three four five', 10, (s) => s.length);
  assert.deepEqual(lines, ['One two', 'three four', 'five']);
});

test('canvas free-position clamping, layer hit-test, and corner watermark avoidance work properly', () => {
  assert.equal(clampPositionPercent(-10), 8);
  assert.equal(clampPositionPercent(120), 92);
  assert.equal(clampPositionPercent(42.34), 42.3);
  assert.deepEqual(getPresetPositionCoords('top-left'), { xPercent: 18, yPercent: 18 });
  assert.deepEqual(getPresetPositionCoords('center'), { xPercent: 50, yPercent: 50 });
  assert.deepEqual(getPresetPositionCoords('bottom-right'), { xPercent: 82, yPercent: 82 });

  const layers: CanvasTextLayer[] = [
    {
      id: 'layer-1',
      text: 'Top Note',
      xPercent: 20,
      yPercent: 20,
      fontFamily: '"DM Sans", sans-serif',
      fontWeight: 700,
      fontSize: 72,
      textColor: '#111110',
      accentEffectColor: '#1d4ed8',
      effect: 'none',
      textAlign: 'center',
    },
    {
      id: 'layer-2',
      text: 'Corner Title',
      xPercent: 82,
      yPercent: 84,
      fontFamily: '"Playfair Display", serif',
      fontWeight: 700,
      fontSize: 64,
      textColor: '#1d4ed8',
      accentEffectColor: '#111110',
      effect: 'none',
      textAlign: 'right',
    },
  ];

  assert.equal(hitTestTextLayer(layers, 18, 22), 'layer-1');
  assert.equal(hitTestTextLayer(layers, 80, 82), 'layer-2');
  assert.equal(shouldWatermarkShiftLeft(layers), true);
  assert.equal(shouldWatermarkShiftLeft([layers[0]]), false);

  const svg = renderDesignToSvg({
    text: 'Fallback',
    aspectRatio: '1:1',
    fontFamily: '"DM Sans", sans-serif',
    fontWeight: 700,
    fontSize: 72,
    textColor: '#111110',
    accentEffectColor: '#1d4ed8',
    effect: 'none',
    textAlign: 'center',
    padding: 80,
    lineHeight: 1.15,
    bgMode: 'preset',
    bgColor: '#ffffff',
    layers,
  });

  assert.match(svg, /Top Note/);
  assert.match(svg, /Corner Title/);
  // Watermark shifts to bottom-left (`text-anchor="start"`) when bottom-right is occupied
  assert.match(svg, /text-anchor="start"[^>]*>Glyphink<\/text>/);
});
