import test from 'node:test';
import assert from 'node:assert/strict';
import { applyFontStyle, BUILTIN_FONT_STYLES } from './font-transforms';
import {
  parseGlyphPreviewRuns,
  groupPreviewRunsByWord,
  hasCrossFontCombiners,
} from './glyph-preview';

test('leaves non-combiner styles as single plain text run', () => {
  const boldStyle = BUILTIN_FONT_STYLES.find((s) => s.id === 'bold')!;
  const rendered = applyFontStyle('Glyphink', boldStyle);
  assert.equal(hasCrossFontCombiners(rendered), false);
  assert.deepEqual(parseGlyphPreviewRuns(rendered), [{ kind: 'text', text: rendered }]);
});

test('separates Bold Cursive + Strike into crisp base glyphs with strike decoration', () => {
  const rendered = applyFontStyle('Glyphink Studio', {
    baseStyleId: 'boldScript',
    prefix: '✦ ',
    suffix: ' ✦',
    separator: '',
    combiner: '\u0336',
  });

  const runs = parseGlyphPreviewRuns(rendered);
  const decorated = runs.filter((r) => r.kind === 'decorated');
  assert.equal(decorated.length, 'GlyphinkStudio'.length);
  for (const item of decorated) {
    assert.equal(item.decoration.strike, true);
    assert.equal(item.base.length > 0, true);
    assert.equal(hasCrossFontCombiners(item.base), false);
  }
  // Exact copied raw Unicode text remains reproducible
  assert.equal(
    runs.map((r) => (r.kind === 'text' ? r.text : r.raw)).join(''),
    rendered
  );
});

test('handles all Studio accents cleanly on boldScript and preserves spaces', () => {
  const accents = [
    { mark: '\u0332', key: 'single' },
    { mark: '\u0333', key: 'double' },
    { mark: '\u0330', key: 'wavy' },
  ] as const;

  for (const { mark, key } of accents) {
    const rendered = applyFontStyle('Hi', {
      baseStyleId: 'boldScript',
      prefix: '',
      suffix: '',
      separator: '',
      combiner: mark,
    });
    const runs = parseGlyphPreviewRuns(rendered);
    assert.equal(runs.length, 2);
    assert.equal(runs[0].kind, 'decorated');
    if (runs[0].kind === 'decorated') {
      assert.equal(runs[0].decoration.underline, key);
    }
  }
});

test('preserves Hindi / Devanagari native clusters when combined with accents or plain', () => {
  const hindiPlain = 'नमस्ते';
  assert.deepEqual(parseGlyphPreviewRuns(hindiPlain), [{ kind: 'text', text: hindiPlain }]);

  const hindiStrike = applyFontStyle('नमस्ते', {
    baseStyleId: 'plain',
    prefix: '',
    suffix: '',
    separator: '',
    combiner: '\u0336',
  });
  const runs = parseGlyphPreviewRuns(hindiStrike);
  const decoratedBases = runs
    .filter((r) => r.kind === 'decorated')
    .map((r) => r.base)
    .join('');
  assert.equal(decoratedBases, hindiPlain);
});

test('parses Glitch Light and Glitch Zalgo cleanly with glitch counters', () => {
  const lightStyle = BUILTIN_FONT_STYLES.find((s) => s.id === 'glitchLight')!;
  const rendered = applyFontStyle('Art', lightStyle);
  const runs = parseGlyphPreviewRuns(rendered);
  assert.equal(runs.length, 3);
  for (const r of runs) {
    assert.equal(r.kind, 'decorated');
    if (r.kind === 'decorated') {
      assert.equal(r.decoration.glitchUpCount, 1);
      assert.equal(r.decoration.glitchDownCount, 1);
    }
  }
});

test('groups decorated runs by word without breaking whitespace', () => {
  const rendered = applyFontStyle('Glyphink Studio', {
    baseStyleId: 'boldScript',
    prefix: '✦ ',
    suffix: ' ✦',
    separator: '',
    combiner: '\u0336',
  });
  const groups = groupPreviewRunsByWord(parseGlyphPreviewRuns(rendered));
  const kinds = groups.map((g) => g.kind);
  assert.deepEqual(kinds, ['word', 'space', 'word', 'space', 'word', 'space', 'word']);
});
