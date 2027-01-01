import assert from 'node:assert/strict';
import test from 'node:test';
import { buildLocalBackdropPreset, inferLocalStudioTags } from './local-tagger';

test('inferLocalStudioTags returns crisp offline keywords and font match', () => {
  const tags = inferLocalStudioTags({
    kind: 'symbol',
    name: 'Royal Crown',
    note: 'bold classic emblem',
    strokeCount: 4,
  });
  assert.equal(tags.title, 'Royal Crown');
  assert.equal(tags.font, 'Anton');
  assert.ok(tags.canvas_keywords.length >= 2);
  assert.ok(tags.symbols.length >= 1);
});

test('inferLocalStudioTags supplies sensible defaults when fields are blank', () => {
  const tags = inferLocalStudioTags({ kind: 'font' });
  assert.equal(tags.title, 'Custom Font Style');
  assert.equal(tags.theme, 'minimal ink');
  assert.ok(tags.canvas_keywords.includes('font'));
});

test('buildLocalBackdropPreset returns flat geometric scene for light and dark prompts', () => {
  const light = buildLocalBackdropPreset('clean white minimal paper');
  assert.equal(light.scene.baseColor, '#fafafa');
  assert.equal(light.scene.suggestedTextColor, '#111110');
  assert.equal(light.scene.patternType, 'minimal');

  const warm = buildLocalBackdropPreset('royal gold arch');
  assert.equal(warm.scene.accentColor, '#d97706');
  assert.equal(warm.scene.patternType, 'arch');
});
