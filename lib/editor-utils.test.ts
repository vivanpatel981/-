import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  PREFIX_PRESETS,
  applyFontStyleToSelection,
  applyQuickFormatToSelection,
  countWords,
  insertSnippetAtSelection,
} from './editor-utils';
import { BUILTIN_FONT_STYLES, toPlainUnicodeText } from './font-transforms';

describe('editor-utils selective formatting', () => {
  it('applies Bold formatting only to the highlighted slice and toggles cleanly', () => {
    const input = 'Hello design world';
    const bolded = applyQuickFormatToSelection(input, 6, 12, 'bold');
    assert.ok(bolded.nextText.startsWith('Hello '));
    assert.ok(bolded.nextText.endsWith(' world'));
    assert.notEqual(bolded.nextText.slice(6, bolded.selectionEnd), 'design');
    assert.equal(toPlainUnicodeText(bolded.nextText.slice(6, bolded.selectionEnd)), 'design');

    const unbolded = applyQuickFormatToSelection(
      bolded.nextText,
      bolded.selectionStart,
      bolded.selectionEnd,
      'bold'
    );
    assert.equal(unbolded.nextText, input);
  });

  it('applies Italic, Strikethrough, and Underline selectively without altering surrounding text', () => {
    const input = 'Keep this word styled today';
    const italicized = applyQuickFormatToSelection(input, 10, 14, 'italic');
    assert.ok(italicized.nextText.startsWith('Keep this '));
    assert.ok(italicized.nextText.endsWith(' styled today'));

    const underlined = applyQuickFormatToSelection(
      italicized.nextText,
      italicized.selectionStart,
      italicized.selectionEnd,
      'underline'
    );
    assert.ok(underlined.nextText.includes('\u0332'));

    const struck = applyQuickFormatToSelection(input, 0, 4, 'strikethrough');
    assert.ok(struck.nextText.startsWith('K\u0336e\u0336e\u0336p\u0336'));
    assert.ok(struck.nextText.endsWith(' this word styled today'));
  });

  it('clears Unicode font mapping and combiners back to plain ASCII with clear action', () => {
    const input = 'Hello design world';
    const bolded = applyQuickFormatToSelection(input, 6, 12, 'bold');
    const underlined = applyQuickFormatToSelection(
      bolded.nextText,
      bolded.selectionStart,
      bolded.selectionEnd,
      'underline'
    );
    const cleared = applyQuickFormatToSelection(
      underlined.nextText,
      underlined.selectionStart,
      underlined.selectionEnd,
      'clear'
    );
    assert.equal(cleared.nextText, input);
  });

  it('applies any full FontStyleDefinition to only the selected word', () => {
    const cursive = BUILTIN_FONT_STYLES.find((s) => s.id === 'boldScript');
    assert.ok(cursive);
    const result = applyFontStyleToSelection('Make Glyphink shine', 5, 13, cursive);
    assert.ok(result.nextText.startsWith('Make '));
    assert.ok(result.nextText.endsWith(' shine'));
    assert.equal(
      toPlainUnicodeText(result.nextText.slice(result.selectionStart, result.selectionEnd)),
      'Glyphink'
    );
  });

  it('inserts symbols or emojis at exact cursor position and replaces active selection cleanly', () => {
    const inserted = insertSnippetAtSelection('Hello world', 5, 5, ' ✨');
    assert.equal(inserted.nextText, 'Hello ✨ world');
    assert.equal(inserted.selectionStart, 7);

    const replaced = insertSnippetAtSelection('Hello old world', 6, 9, '★');
    assert.equal(replaced.nextText, 'Hello ★ world');
  });

  it('counts words accurately for multi-line paragraphs', () => {
    assert.equal(countWords(''), 0);
    assert.equal(countWords('   \n  '), 0);
    assert.equal(countWords('One two\nthree   four'), 4);
  });

  it('exposes categorized prefix presets including Font Tags', () => {
    assert.ok(PREFIX_PRESETS.length >= 15);
    assert.ok(PREFIX_PRESETS.some((p) => p.category === 'Font Tags'));
    assert.ok(PREFIX_PRESETS.some((p) => p.category === 'Borders' && p.prefix.includes('【')));
  });
});
