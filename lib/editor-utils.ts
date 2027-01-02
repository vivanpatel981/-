import {
  applyFontStyle,
  stripUnicodeCombiners,
  toPlainUnicodeText,
  type FontStyleDefinition,
} from './font-transforms';

export type PrefixCategory =
  | 'All'
  | 'Font Tags'
  | 'Aesthetic'
  | 'Cute'
  | 'Gaming'
  | 'Borders';

export interface PrefixPreset {
  id: string;
  label: string;
  category: Exclude<PrefixCategory, 'All'>;
  prefix: string;
  suffix: string;
  tags: string;
}

export const PREFIX_CATEGORIES: PrefixCategory[] = [
  'All',
  'Font Tags',
  'Aesthetic',
  'Cute',
  'Gaming',
  'Borders',
];

export const PREFIX_PRESETS: PrefixPreset[] = [
  { id: 'none', label: 'Plain (None)', category: 'Font Tags', prefix: '', suffix: '', tags: 'none clear plain reset' },
  { id: 'sparkle-pair', label: 'Sparkle Star', category: 'Aesthetic', prefix: '✦ ', suffix: ' ✦', tags: 'sparkle star clean minimal' },
  { id: 'twinkle-halo', label: 'Twinkle Dust', category: 'Aesthetic', prefix: '✧ ˚ · ', suffix: ' · ˚ ✧', tags: 'twinkle glow soft aesthetic' },
  { id: 'royal-swirl', label: 'Royal Swirl', category: 'Aesthetic', prefix: '꧁ ', suffix: ' ꧂', tags: 'royal ornamental calligraphy swirl' },
  { id: 'crest-frame', label: 'Ornamental Crest', category: 'Aesthetic', prefix: '༺ ', suffix: ' ༻', tags: 'crest vintage frame border' },
  { id: 'studio-jp', label: 'Studio Brackets', category: 'Borders', prefix: '『 ', suffix: ' 』', tags: 'japanese bracket clean studio' },
  { id: 'royal-brackets', label: 'Royal Brackets', category: 'Borders', prefix: '【 ', suffix: ' 】', tags: 'bold bracket header box' },
  { id: 'editorial-angle', label: 'Editorial Angle', category: 'Borders', prefix: '《 ', suffix: ' 》', tags: 'double angle book title' },
  { id: 'minimal-rule', label: 'Minimal Rule', category: 'Borders', prefix: '─── ', suffix: ' ───', tags: 'divider line minimal rule' },
  { id: 'wave-calm', label: 'Wave Calm', category: 'Aesthetic', prefix: '〜 ', suffix: ' 〜', tags: 'wave calm soft border' },
  { id: 'crescent-moon', label: 'Crescent Moon', category: 'Aesthetic', prefix: '☾ ', suffix: ' ☽', tags: 'moon night aesthetic dream' },
  { id: 'heart-wrap', label: 'Heart Frame', category: 'Cute', prefix: '♡ ', suffix: ' ♡', tags: 'heart love cute bio' },
  { id: 'blossom-wrap', label: 'Blossom Frame', category: 'Cute', prefix: '✿ ', suffix: ' ✿', tags: 'flower blossom sakura cute' },
  { id: 'angel-wings', label: 'Angel Wings', category: 'Cute', prefix: 'ʚ ', suffix: ' ɞ', tags: 'wings angel soft bio' },
  { id: 'star-classic', label: 'Star Banner', category: 'Cute', prefix: '★·.·´¯`·.·★ ', suffix: ' ★·.·´¯`·.·★', tags: 'star retro decorated banner' },
  { id: 'crown-vip', label: 'Crown Header', category: 'Font Tags', prefix: '♛ ', suffix: ' ♛', tags: 'crown king queen vip' },
  { id: 'tag-by', label: 'Signed Tag', category: 'Font Tags', prefix: '✎ ', suffix: ' ✎', tags: 'pen signature author note' },
  { id: 'tag-pro', label: 'Verified Badge', category: 'Font Tags', prefix: '❖ ', suffix: ' ❖', tags: 'diamond badge emblem tag' },
  { id: 'tag-arrow', label: 'Forward Arrow', category: 'Font Tags', prefix: '➤ ', suffix: '', tags: 'arrow bullet list item' },
  { id: 'clan-sword', label: 'Battle Clan', category: 'Gaming', prefix: '⚔ ', suffix: ' ⚔', tags: 'sword pvp clan esports' },
  { id: 'clan-bolt', label: 'Voltage Tag', category: 'Gaming', prefix: '⚡ ', suffix: ' ⚡', tags: 'lightning bolt energy gamer' },
  { id: 'clan-dash', label: 'Speed Katakana', category: 'Gaming', prefix: '彡 ', suffix: ' 彡', tags: 'speed wind clan katakana' },
  { id: 'clan-diamond', label: 'Sharp Diamond', category: 'Gaming', prefix: '◆ ', suffix: ' ◆', tags: 'diamond sharp gamer frame' },
  { id: 'gothic-cross', label: 'Shadow Cross', category: 'Gaming', prefix: '✞ ', suffix: ' ✞', tags: 'cross gothic dark metal' },
  { id: 'retro-shade', label: 'Retro Shade', category: 'Borders', prefix: '░▒▓ ', suffix: ' ▓▒░', tags: 'pixel shade retro block' },
];

export type QuickFormatAction =
  | 'bold'
  | 'italic'
  | 'strikethrough'
  | 'underline'
  | 'doubleUnderline'
  | 'wavyUnderline'
  | 'overline'
  | 'slashThrough'
  | 'clear';

const COMBINER_FOR_ACTION: Partial<Record<QuickFormatAction, string>> = {
  strikethrough: '\u0336',
  underline: '\u0332',
  doubleUnderline: '\u0333',
  wavyUnderline: '\u0330',
  overline: '\u0305',
  slashThrough: '\u0338',
};

function splitClusters(text: string): string[] {
  if (typeof Intl !== 'undefined' && 'Segmenter' in Intl) {
    const seg = new Intl.Segmenter(undefined, { granularity: 'grapheme' });
    return Array.from(seg.segment(text), (s) => s.segment);
  }
  return Array.from(text);
}

export function toggleCombinerOnText(text: string, combiner: string): string {
  if (!text) return '';
  const clusters = splitClusters(text);
  const nonSpace = clusters.filter((c) => !/\s/.test(c));
  const allAlreadyHaveCombiner =
    nonSpace.length > 0 && nonSpace.every((c) => c.includes(combiner));

  if (allAlreadyHaveCombiner) {
    return clusters
      .map((c) => (/\s/.test(c) ? c : c.split(combiner).join('')))
      .join('');
  }

  return clusters
    .map((c) => {
      if (/\s/.test(c) || c.includes(combiner)) return c;
      return c + combiner;
    })
    .join('');
}

export function applyQuickFormatToText(
  selectedText: string,
  action: QuickFormatAction
): string {
  if (!selectedText) return '';

  if (action === 'clear') {
    return toPlainUnicodeText(selectedText);
  }

  const combiner = COMBINER_FOR_ACTION[action];
  if (combiner) {
    return toggleCombinerOnText(selectedText, combiner);
  }

  const existingMarksMatch = selectedText.match(/[\u0300-\u036f]/g);
  const hasSingleUniformCombiner =
    existingMarksMatch &&
    new Set(existingMarksMatch).size === 1 &&
    splitClusters(selectedText)
      .filter((c) => !/\s/.test(c))
      .every((c) => c.includes(existingMarksMatch[0]));

  const preservedCombiner = hasSingleUniformCombiner ? existingMarksMatch![0] : '';
  const stripped = stripUnicodeCombiners(selectedText);
  const plain = toPlainUnicodeText(stripped);

  const styledAsSame = applyFontStyle(plain, {
    baseStyleId: action === 'bold' ? 'sansBold' : 'sansItalic',
    prefix: '',
    suffix: '',
    separator: '',
    combiner: '',
  });

  const baseResult = stripped === styledAsSame ? plain : styledAsSame;

  if (!preservedCombiner) return baseResult;
  return toggleCombinerOnText(baseResult, preservedCombiner);
}

export interface SelectionEditResult {
  nextText: string;
  selectionStart: number;
  selectionEnd: number;
}

export function applyQuickFormatToSelection(
  fullText: string,
  start: number,
  end: number,
  action: QuickFormatAction
): SelectionEditResult {
  const safeStart = Math.max(0, Math.min(start, fullText.length));
  const safeEnd = Math.max(safeStart, Math.min(end, fullText.length));
  if (safeStart === safeEnd) {
    return { nextText: fullText, selectionStart: safeStart, selectionEnd: safeEnd };
  }

  const before = fullText.slice(0, safeStart);
  const selected = fullText.slice(safeStart, safeEnd);
  const after = fullText.slice(safeEnd);
  const transformed = applyQuickFormatToText(selected, action);

  return {
    nextText: `${before}${transformed}${after}`,
    selectionStart: safeStart,
    selectionEnd: safeStart + transformed.length,
  };
}

export function applyFontStyleToSelection(
  fullText: string,
  start: number,
  end: number,
  style: Pick<FontStyleDefinition, 'baseStyleId' | 'prefix' | 'suffix' | 'separator' | 'combiner'>
): SelectionEditResult {
  const safeStart = Math.max(0, Math.min(start, fullText.length));
  const safeEnd = Math.max(safeStart, Math.min(end, fullText.length));
  if (safeStart === safeEnd) {
    return { nextText: fullText, selectionStart: safeStart, selectionEnd: safeEnd };
  }

  const before = fullText.slice(0, safeStart);
  const selected = fullText.slice(safeStart, safeEnd);
  const after = fullText.slice(safeEnd);
  const normalized = toPlainUnicodeText(selected);
  const transformed = applyFontStyle(normalized, style);

  return {
    nextText: `${before}${transformed}${after}`,
    selectionStart: safeStart,
    selectionEnd: safeStart + transformed.length,
  };
}

export function insertSnippetAtSelection(
  fullText: string,
  start: number,
  end: number,
  snippet: string
): SelectionEditResult {
  const safeStart = Math.max(0, Math.min(start, fullText.length));
  const safeEnd = Math.max(safeStart, Math.min(end, fullText.length));
  const before = fullText.slice(0, safeStart);
  const after = fullText.slice(safeEnd);
  const nextCursor = safeStart + snippet.length;
  return {
    nextText: `${before}${snippet}${after}`,
    selectionStart: nextCursor,
    selectionEnd: nextCursor,
  };
}

export function countWords(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).length;
}
