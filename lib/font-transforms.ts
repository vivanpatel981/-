/**
 * Multi-language Unicode font transformer supporting 34+ styles.
 *
 * For Latin characters, applies full Unicode mathematical/decorative mapping.
 * For non-Latin scripts (Devanagari/Hindi, Gurmukhi/Punjabi, Arabic, Urdu,
 * Bengali, Tamil, Telugu, CJK, Cyrillic, Greek), preserves native glyphs cleanly
 * without corruption and layers universal combiners, spacing, borders, and frames.
 */

export type FontCategory =
  | 'All'
  | 'Popular'
  | 'Aesthetic'
  | 'Cute'
  | 'Gaming'
  | 'Glitch'
  | 'Saved & Custom';

export interface FontStyleDefinition {
  id: string;
  name: string;
  category: Exclude<FontCategory, 'All'>;
  tags: string;
  baseStyleId: string;
  prefix: string;
  suffix: string;
  separator: string;
  combiner: string;
  isCommunity?: boolean;
  source?: 'builtin' | 'custom';
  usageCount?: number;
  contentHash?: string;
}

export interface DetectedScript {
  name: string;
  isRtl: boolean;
  hasNonLatin: boolean;
  recommendedFontStack: string;
}

const SCRIPT_PATTERNS: { name: string; regex: RegExp; isRtl: boolean; stack: string }[] = [
  { name: 'Arabic / Urdu', regex: /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF]/, isRtl: true, stack: '"Noto Sans Arabic", sans-serif' },
  { name: 'Hebrew', regex: /[\u0590-\u05FF]/, isRtl: true, stack: 'sans-serif' },
  { name: 'Hindi / Devanagari', regex: /[\u0900-\u097F]/, isRtl: false, stack: '"Noto Sans Devanagari", sans-serif' },
  { name: 'Bengali', regex: /[\u0980-\u09FF]/, isRtl: false, stack: '"Noto Sans Bengali", sans-serif' },
  { name: 'Punjabi / Gurmukhi', regex: /[\u0A00-\u0A7F]/, isRtl: false, stack: '"Noto Sans Gurmukhi", sans-serif' },
  { name: 'Tamil', regex: /[\u0B80-\u0BFF]/, isRtl: false, stack: '"Noto Sans Tamil", sans-serif' },
  { name: 'Telugu', regex: /[\u0C00-\u0C7F]/, isRtl: false, stack: '"Noto Sans Telugu", sans-serif' },
  { name: 'Japanese', regex: /[\u3040-\u30FF\u31F0-\u31FF]/, isRtl: false, stack: '"Noto Sans JP", sans-serif' },
  { name: 'Korean', regex: /[\uAC00-\uD7AF\u1100-\u11FF]/, isRtl: false, stack: '"Noto Sans KR", sans-serif' },
  { name: 'Chinese', regex: /[\u4E00-\u9FFF\u3400-\u4DBF]/, isRtl: false, stack: '"Noto Sans SC", sans-serif' },
  { name: 'Cyrillic', regex: /[\u0400-\u04FF]/, isRtl: false, stack: '"DM Sans", sans-serif' },
  { name: 'Greek', regex: /[\u0370-\u03FF]/, isRtl: false, stack: '"DM Sans", sans-serif' },
];

export function detectScript(text: string): DetectedScript {
  const sample = text.trim();
  if (!sample) {
    return {
      name: 'Latin / Universal',
      isRtl: false,
      hasNonLatin: false,
      recommendedFontStack: '"DM Sans", sans-serif',
    };
  }
  const matched: string[] = [];
  let isRtl = false;
  let stack = '"DM Sans", sans-serif';
  for (const s of SCRIPT_PATTERNS) {
    if (s.regex.test(sample)) {
      matched.push(s.name);
      if (s.isRtl) isRtl = true;
      if (stack === '"DM Sans", sans-serif') stack = s.stack;
    }
  }
  if (matched.length === 0) {
    return {
      name: 'Latin',
      isRtl: false,
      hasNonLatin: false,
      recommendedFontStack: '"DM Sans", sans-serif',
    };
  }
  return {
    name: matched.slice(0, 2).join(' + '),
    isRtl,
    hasNonLatin: true,
    recommendedFontStack: stack,
  };
}

function buildRangeMap(
  upperStart: number,
  lowerStart: number,
  digitStart?: number,
  exceptions?: Record<string, string>
): Record<string, string> {
  const map: Record<string, string> = {};
  for (let i = 0; i < 26; i++) {
    map[String.fromCharCode(65 + i)] = String.fromCodePoint(upperStart + i);
    map[String.fromCharCode(97 + i)] = String.fromCodePoint(lowerStart + i);
  }
  if (digitStart !== undefined) {
    for (let i = 0; i < 10; i++) {
      map[String.fromCharCode(48 + i)] = String.fromCodePoint(digitStart + i);
    }
  }
  if (exceptions) {
    Object.assign(map, exceptions);
  }
  return map;
}

const CHAR_MAPS: Record<string, Record<string, string>> = {
  plain: {},
  bold: buildRangeMap(0x1d400, 0x1d41a, 0x1d7ce),
  italic: buildRangeMap(0x1d434, 0x1d44e, undefined, { h: 'ℎ' }),
  boldItalic: buildRangeMap(0x1d468, 0x1d482, 0x1d7ce),
  serifBold: buildRangeMap(0x1d400, 0x1d41a, 0x1d7ce),
  sansBold: buildRangeMap(0x1d5d4, 0x1d5ee, 0x1d7ec),
  sansItalic: buildRangeMap(0x1d608, 0x1d622),
  sansBoldItalic: buildRangeMap(0x1d63c, 0x1d656, 0x1d7ec),
  script: buildRangeMap(0x1d49c, 0x1d4b6, undefined, {
    B: 'ℬ', E: 'ℰ', F: 'ℱ', H: 'ℋ', I: 'ℐ', L: 'ℒ', M: 'ℳ', R: 'ℛ',
    e: 'ℯ', g: 'ℊ', o: 'ℴ',
  }),
  boldScript: buildRangeMap(0x1d4d0, 0x1d4ea),
  gothic: buildRangeMap(0x1d504, 0x1d51e, undefined, {
    C: 'ℭ', H: 'ℌ', I: 'ℑ', R: 'ℜ', Z: 'ℨ',
  }),
  boldGothic: buildRangeMap(0x1d56c, 0x1d586),
  doubleStruck: buildRangeMap(0x1d538, 0x1d552, 0x1d7d8, {
    C: 'ℂ', H: 'ℍ', N: 'ℕ', P: 'ℙ', Q: 'ℚ', R: 'ℝ', Z: 'ℤ',
  }),
  monospace: buildRangeMap(0x1d670, 0x1d68a, 0x1d7f6),
  bubble: (() => {
    const map = buildRangeMap(0x24b6, 0x24d0);
    map['0'] = '⓪';
    for (let i = 1; i <= 9; i++) map[String(i)] = String.fromCodePoint(0x2460 + i - 1);
    return map;
  })(),
  solidBubble: (() => {
    const map: Record<string, string> = {};
    for (let i = 0; i < 26; i++) {
      const ch = String.fromCodePoint(0x1f150 + i);
      map[String.fromCharCode(65 + i)] = ch;
      map[String.fromCharCode(97 + i)] = ch;
    }
    map['0'] = '⓿';
    for (let i = 1; i <= 9; i++) map[String(i)] = String.fromCodePoint(0x2776 + i - 1);
    return map;
  })(),
  squared: (() => {
    const map: Record<string, string> = {};
    for (let i = 0; i < 26; i++) {
      const ch = String.fromCodePoint(0x1f130 + i);
      map[String.fromCharCode(65 + i)] = ch;
      map[String.fromCharCode(97 + i)] = ch;
    }
    return map;
  })(),
  negativeSquared: (() => {
    const map: Record<string, string> = {};
    for (let i = 0; i < 26; i++) {
      const ch = String.fromCodePoint(0x1f170 + i);
      map[String.fromCharCode(65 + i)] = ch;
      map[String.fromCharCode(97 + i)] = ch;
    }
    return map;
  })(),
  smallCaps: {
    a: 'ᴀ', b: 'ʙ', c: 'ᴄ', d: 'ᴅ', e: 'ᴇ', f: 'ꜰ', g: 'ɢ', h: 'ʜ', i: 'ɪ',
    j: 'ᴊ', k: 'ᴋ', l: 'ʟ', m: 'ᴍ', n: 'ɴ', o: 'ᴏ', p: 'ᴘ', q: 'ǫ', r: 'ʀ',
    s: 's', t: 'ᴛ', u: 'ᴜ', v: 'ᴠ', w: 'ᴡ', x: 'x', y: 'ʏ', z: 'ᴢ',
  },
  vaporwave: (() => {
    const map: Record<string, string> = { ' ': '　' };
    for (let i = 33; i <= 126; i++) {
      map[String.fromCharCode(i)] = String.fromCodePoint(0xff00 + i - 32);
    }
    return map;
  })(),
  superscript: {
    a: 'ᵃ', b: 'ᵇ', c: 'ᶜ', d: 'ᵈ', e: 'ᵉ', f: 'ᶠ', g: 'ᵍ', h: 'ʰ', i: 'ⁱ',
    j: 'ʲ', k: 'ᵏ', l: 'ˡ', m: 'ᵐ', n: 'ⁿ', o: 'ᵒ', p: 'ᵖ', q: 'ᵠ', r: 'ʳ',
    s: 'ˢ', t: 'ᵗ', u: 'ᵘ', v: 'ᵛ', w: 'ʷ', x: 'ˣ', y: 'ʸ', z: 'ᶻ',
    '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹',
  },
  subscript: {
    a: 'ₐ', e: 'ₑ', h: 'ₕ', i: 'ᵢ', j: 'ⱼ', k: 'ₖ', l: 'ₗ', m: 'ₘ', n: 'ₙ',
    o: 'ₒ', p: 'ₚ', r: 'ᵣ', s: 'ₛ', t: 'ₜ', u: 'ᵤ', v: 'ᵥ', x: 'ₓ',
    '0': '₀', '1': '₁', '2': '₂', '3': '₃', '4': '₄', '5': '₅', '6': '₆', '7': '₇', '8': '₈', '9': '₉',
  },
  upsideDown: {
    a: 'ɐ', b: 'q', c: 'ɔ', d: 'p', e: 'ǝ', f: 'ɟ', g: 'ƃ', h: 'ɥ', i: 'ᴉ',
    j: 'ɾ', k: 'ʞ', l: 'l', m: 'ɯ', n: 'u', o: 'o', p: 'd', q: 'b', r: 'ɹ',
    s: 's', t: 'ʇ', u: 'n', v: 'ʌ', w: 'ʍ', x: 'x', y: 'ʎ', z: 'z',
    A: '∀', B: '𐐒', C: 'Ɔ', D: 'ᗡ', E: 'Ǝ', F: 'Ⅎ', G: 'פ', H: 'H', I: 'I',
    J: 'ſ', K: 'ʞ', L: '˥', M: 'W', N: 'N', O: 'O', P: 'Ԁ', Q: 'Ό', R: 'ᴚ',
    S: 'S', T: '⊥', U: '∩', V: 'Λ', W: 'M', X: 'X', Y: '⅄', Z: 'Z',
    '1': 'Ɩ', '2': 'ᄅ', '3': 'Ɛ', '4': 'ㄣ', '5': 'ϛ', '6': '9', '7': 'ㄥ', '8': '8', '9': '6', '0': '0',
    '.': '˙', ',': "'", '!': '¡', '?': '¿', '(': ')', ')': '(', '[': ']', ']': '[',
  },
  mirror: {
    a: 'ɒ', b: 'd', c: 'ɔ', d: 'b', e: 'ɘ', f: 'Ꮈ', g: 'ǫ', h: 'ʜ', i: 'i',
    j: 'ꞁ', k: 'ʞ', l: 'l', m: 'm', n: 'n', o: 'o', p: 'q', q: 'p', r: 'ɿ',
    s: 'ꙅ', t: 'ƚ', u: 'u', v: 'v', w: 'w', x: 'x', y: 'y', z: 'z',
    A: 'A', B: 'ᙠ', C: 'Ɔ', D: 'ᗡ', E: 'Ǝ', F: 'ꟻ', G: 'Ꭾ', H: 'H', I: 'I',
    J: 'Ⴑ', K: '⋊', L: '⅃', M: 'M', N: 'И', O: 'O', P: 'ꟼ', Q: 'Ọ', R: 'Я',
    S: 'Ꙅ', T: 'T', U: 'U', V: 'V', W: 'W', X: 'X', Y: 'Y', Z: 'Z',
  },
  tinyCaps: {
    a: 'ᴀ', b: 'ʙ', c: 'ᴄ', d: 'ᴅ', e: 'ᴇ', f: 'ꜰ', g: 'ɢ', h: 'ʜ', i: 'ɪ',
    j: 'ᴊ', k: 'ᴋ', l: 'ʟ', m: 'ᴍ', n: 'ɴ', o: 'ᴏ', p: 'ᴘ', q: 'ǫ', r: 'ʀ',
    s: 'ꜱ', t: 'ᴛ', u: 'ᴜ', v: 'ᴠ', w: 'ᴡ', x: 'x', y: 'ʏ', z: 'ᴢ',
  },
  greekLook: {
    a: 'α', b: 'в', c: '¢', d: '∂', e: 'є', f: 'ƒ', g: 'g', h: 'н', i: 'ι',
    j: 'נ', k: 'к', l: 'ℓ', m: 'м', n: 'η', o: 'σ', p: 'ρ', q: 'q', r: 'я',
    s: 'ѕ', t: 'т', u: 'υ', v: 'ν', w: 'ω', x: 'χ', y: 'у', z: 'z',
  },
  runic: {
    a: 'ค', b: '๒', c: 'ς', d: '๔', e: 'є', f: 'Ŧ', g: 'ﻮ', h: 'ђ', i: 'เ',
    j: 'ן', k: 'к', l: 'ɭ', m: '๓', n: 'ภ', o: '๏', p: 'ק', q: 'ợ', r: 'г',
    s: 'ร', t: 'Շ', u: 'ย', v: 'ש', w: 'ฬ', x: 'א', y: 'ץ', z: 'չ',
  },
  parenthesized: (() => {
    const map = buildRangeMap(0x249c, 0x249c);
    for (let i = 1; i <= 9; i++) map[String(i)] = String.fromCodePoint(0x2474 + i - 1);
    return map;
  })(),
  aestheticSoft: {
    a: 'ǟ', b: 'ɮ', c: 'ƈ', d: 'ɖ', e: 'ɛ', f: 'ʄ', g: 'ɢ', h: 'ɦ', i: 'ɨ',
    j: 'ʝ', k: 'ӄ', l: 'ʟ', m: 'ʍ', n: 'ռ', o: 'օ', p: 'ք', q: 'զ', r: 'ʀ',
    s: 'ֆ', t: 'ȶ', u: 'ʊ', v: 'ʋ', w: 'ա', x: 'Ӽ', y: 'ʏ', z: 'ʐ',
  },
  asianClan: {
    a: '卂', b: '乃', c: '匚', d: '刀', e: '乇', f: '下', g: 'ム', h: '卄', i: '工',
    j: '丁', k: '长', l: '乚', m: '爪', n: '几', o: '口', p: '尸', q: '㔿', r: '尺',
    s: 'ち', t: '匕', u: '∪', v: '∨', w: '山', x: 'メ', y: 'ㄚ', z: '乙',
    A: '卂', B: '乃', C: '匚', D: '刀', E: '乇', F: '下', G: 'ム', H: '卄', I: '工',
    J: '丁', K: '长', L: '乚', M: '爪', N: '几', O: '口', P: '尸', Q: '㔿', R: '尺',
    S: 'ち', T: '匕', U: '∪', V: '∨', W: '山', X: 'メ', Y: 'ㄚ', Z: '乙',
  },
  elderRune: {
    a: 'ᚨ', b: 'ᛒ', c: 'ᚲ', d: 'ᛞ', e: 'ᛖ', f: 'ᚠ', g: 'ᚷ', h: 'ᚺ', i: 'ᛁ',
    j: 'ᛃ', k: 'ᚲ', l: 'ᛚ', m: 'ᛗ', n: 'ᚾ', o: 'ᛟ', p: 'ᛈ', q: 'ᛩ', r: 'ᚱ',
    s: 'ᛊ', t: 'ᛏ', u: 'ᚢ', v: 'ᚡ', w: 'ᚹ', x: 'ᛪ', y: 'ᛇ', z: 'ᛉ',
    A: 'ᚨ', B: 'ᛒ', C: 'ᚲ', D: 'ᛞ', E: 'ᛖ', F: 'ᚠ', G: 'ᚷ', H: 'ᚺ', I: 'ᛁ',
    J: 'ᛃ', K: 'ᚲ', L: 'ᛚ', M: 'ᛗ', N: 'ᚾ', O: 'ᛟ', P: 'ᛈ', Q: 'ᛩ', R: 'ᚱ',
    S: 'ᛊ', T: 'ᛏ', U: 'ᚢ', V: 'ᚡ', W: 'ᚹ', X: 'ᛪ', Y: 'ᛇ', Z: 'ᛉ',
  },
  fancyCurl: {
    a: 'ą', b: 'ҍ', c: 'ç', d: 'ժ', e: 'ҽ', f: 'ƒ', g: 'ց', h: 'հ', i: 'ì',
    j: 'ʝ', k: 'ҟ', l: 'Ӏ', m: 'ʍ', n: 'ղ', o: 'օ', p: 'ք', q: 'զ', r: 'ɾ',
    s: 'ʂ', t: 'է', u: 'մ', v: 'ѵ', w: 'ա', x: '×', y: 'վ', z: 'Հ',
    A: 'Ą', B: 'Ҍ', C: 'Ç', D: 'Ժ', E: 'Ҽ', F: 'Ƒ', G: 'Ց', H: 'Հ', I: 'Ì',
    J: 'Ĵ', K: 'Ҟ', L: 'Ӏ', M: 'ʍ', N: 'Ղ', O: 'Օ', P: 'Ք', Q: 'Զ', R: 'ɾ',
    S: 'Ş', T: 'Ե', U: 'Մ', V: 'Ѵ', W: 'Ɯ', X: '×', Y: 'Վ', Z: 'Հ',
  },
};

const GLITCH_UP = ['\u030d', '\u030e', '\u0304', '\u0305', '\u033f', '\u0311', '\u0306', '\u0310', '\u0352', '\u0357'];
const GLITCH_DOWN = ['\u0316', '\u0317', '\u0318', '\u0319', '\u031c', '\u031d', '\u031e', '\u031f', '\u0320', '\u0324'];

function splitGraphemes(text: string): string[] {
  // Use Intl.Segmenter when available so Indic vowel signs (matras), Arabic marks,
  // and emoji sequences stay strictly intact when applying universal combiners/spacing.
  if (typeof Intl !== 'undefined' && 'Segmenter' in Intl) {
    const seg = new Intl.Segmenter(undefined, { granularity: 'grapheme' });
    return Array.from(seg.segment(text), (s) => s.segment);
  }
  return Array.from(text);
}

export function applyFontStyle(text: string, style: Pick<FontStyleDefinition, 'baseStyleId' | 'prefix' | 'suffix' | 'separator' | 'combiner'>): string {
  if (!text) return '';
  const baseId = style.baseStyleId || 'plain';

  // Special deterministic glitch combiners
  if (baseId === 'glitchLight' || baseId === 'glitchHeavy') {
    const count = baseId === 'glitchHeavy' ? 3 : 1;
    const clusters = splitGraphemes(text);
    const out = clusters
      .map((cluster, idx) => {
        if (/\s/.test(cluster)) return cluster;
        let marks = '';
        for (let k = 0; k < count; k++) {
          marks += GLITCH_UP[(idx + k * 3) % GLITCH_UP.length];
          marks += GLITCH_DOWN[(idx + k * 5) % GLITCH_DOWN.length];
        }
        return cluster + marks;
      })
      .join('');
    return `${style.prefix}${out}${style.suffix}`;
  }

  const map = CHAR_MAPS[baseId] || CHAR_MAPS.plain;
  const shouldReverse = baseId === 'upsideDown' || baseId === 'mirror';

  const clusters = splitGraphemes(text);
  const transformed = clusters.map((cluster) => {
    // Only map single ASCII Latin/Digit/Punctuation code points;
    // leave every non-Latin grapheme cluster (Hindi, Punjabi, Arabic, CJK, etc.) untouched!
    if (cluster.length === 1) {
      const code = cluster.charCodeAt(0);
      const isAscii = code >= 32 && code <= 126;
      const mapped = isAscii ? map[cluster] ?? cluster : cluster;
      if (style.combiner && !/\s/.test(cluster)) {
        return mapped + style.combiner;
      }
      return mapped;
    }
    // Non-ASCII multi-codepoint cluster: keep native glyphs pristine, apply combiner if non-whitespace
    if (style.combiner && !/\s/.test(cluster)) {
      return cluster + style.combiner;
    }
    return cluster;
  });

  if (shouldReverse) {
    transformed.reverse();
  }

  const joined = style.separator ? transformed.join(style.separator) : transformed.join('');
  return `${style.prefix}${joined}${style.suffix}`;
}

const COMBINING_DIACRITICS_REGEX = /[\u0300-\u036f]/g;

const REVERSE_CHAR_MAP: Record<string, string> = (() => {
  const rev: Record<string, string> = {};
  const reversibleStyleIds = [
    'bold',
    'italic',
    'boldItalic',
    'serifBold',
    'sansBold',
    'sansItalic',
    'sansBoldItalic',
    'script',
    'boldScript',
    'gothic',
    'boldGothic',
    'doubleStruck',
    'monospace',
    'bubble',
    'solidBubble',
    'squared',
    'negativeSquared',
    'smallCaps',
    'tinyCaps',
    'vaporwave',
    'superscript',
    'subscript',
    'parenthesized',
    'greekLook',
    'runic',
    'aestheticSoft',
    'asianClan',
    'elderRune',
    'fancyCurl',
  ];
  for (const styleId of reversibleStyleIds) {
    const map = CHAR_MAPS[styleId];
    if (!map) continue;
    for (const [ascii, styled] of Object.entries(map)) {
      if (styled && !rev[styled]) {
        rev[styled] = ascii;
      }
    }
  }
  return rev;
})();

export function stripUnicodeCombiners(text: string): string {
  return text.replace(COMBINING_DIACRITICS_REGEX, '');
}

export function toPlainUnicodeText(text: string): string {
  if (!text) return '';
  const noMarks = stripUnicodeCombiners(text);
  let out = '';
  for (const ch of noMarks) {
    if (ch === '\u3000') {
      out += ' ';
    } else {
      out += REVERSE_CHAR_MAP[ch] ?? ch;
    }
  }
  return out;
}

export const BUILTIN_FONT_STYLES: FontStyleDefinition[] = [
  { id: 'bold', name: 'Bold Serif', category: 'Popular', tags: 'bold heavy strong title', baseStyleId: 'bold', prefix: '', suffix: '', separator: '', combiner: '' },
  { id: 'sansBold', name: 'Bold Sans', category: 'Popular', tags: 'bold clean modern sans', baseStyleId: 'sansBold', prefix: '', suffix: '', separator: '', combiner: '' },
  { id: 'italic', name: 'Italic', category: 'Popular', tags: 'italic slant emphasis serif', baseStyleId: 'italic', prefix: '', suffix: '', separator: '', combiner: '' },
  { id: 'boldItalic', name: 'Bold Italic', category: 'Popular', tags: 'bold italic strong slant', baseStyleId: 'boldItalic', prefix: '', suffix: '', separator: '', combiner: '' },
  { id: 'sansItalic', name: 'Clean Italic', category: 'Aesthetic', tags: 'italic modern minimal sans', baseStyleId: 'sansItalic', prefix: '', suffix: '', separator: '', combiner: '' },
  { id: 'sansBoldItalic', name: 'Dynamic Bold Italic', category: 'Gaming', tags: 'bold italic sport gaming', baseStyleId: 'sansBoldItalic', prefix: '', suffix: '', separator: '', combiner: '' },
  { id: 'script', name: 'Cursive Script', category: 'Aesthetic', tags: 'cursive script handwriting signature', baseStyleId: 'script', prefix: '', suffix: '', separator: '', combiner: '' },
  { id: 'boldScript', name: 'Bold Cursive', category: 'Popular', tags: 'cursive bold calligraphy script', baseStyleId: 'boldScript', prefix: '', suffix: '', separator: '', combiner: '' },
  { id: 'gothic', name: 'Gothic Fraktur', category: 'Gaming', tags: 'gothic blackletter old english dark', baseStyleId: 'gothic', prefix: '', suffix: '', separator: '', combiner: '' },
  { id: 'boldGothic', name: 'Bold Gothic', category: 'Gaming', tags: 'bold gothic blackletter metal', baseStyleId: 'boldGothic', prefix: '', suffix: '', separator: '', combiner: '' },
  { id: 'doubleStruck', name: 'Double-Struck', category: 'Aesthetic', tags: 'outline double blackboard math', baseStyleId: 'doubleStruck', prefix: '', suffix: '', separator: '', combiner: '' },
  { id: 'monospace', name: 'Monospace', category: 'Popular', tags: 'mono typewriter code tech', baseStyleId: 'monospace', prefix: '', suffix: '', separator: '', combiner: '' },
  { id: 'bubble', name: 'Bubble Outline', category: 'Cute', tags: 'bubble circle round cute', baseStyleId: 'bubble', prefix: '', suffix: '', separator: '', combiner: '' },
  { id: 'solidBubble', name: 'Bubble Solid', category: 'Cute', tags: 'bubble dark filled circle', baseStyleId: 'solidBubble', prefix: '', suffix: '', separator: '', combiner: '' },
  { id: 'squared', name: 'Square Outline', category: 'Gaming', tags: 'square box block clean', baseStyleId: 'squared', prefix: '', suffix: '', separator: '', combiner: '' },
  { id: 'negativeSquared', name: 'Square Solid', category: 'Gaming', tags: 'square dark badge block', baseStyleId: 'negativeSquared', prefix: '', suffix: '', separator: '', combiner: '' },
  { id: 'smallCaps', name: 'Small Caps', category: 'Aesthetic', tags: 'small caps editorial minimal', baseStyleId: 'smallCaps', prefix: '', suffix: '', separator: '', combiner: '' },
  { id: 'vaporwave', name: 'Vaporwave Wide', category: 'Aesthetic', tags: 'vaporwave fullwidth retro aesthetic', baseStyleId: 'vaporwave', prefix: '', suffix: '', separator: '', combiner: '' },
  { id: 'spaced', name: 'Wide Spaced', category: 'Aesthetic', tags: 'wide spaced letterspace airy all languages', baseStyleId: 'smallCaps', prefix: '', suffix: '', separator: ' ', combiner: '' },
  { id: 'dotSpaced', name: 'Dot Separated', category: 'Aesthetic', tags: 'dots minimal separator universal', baseStyleId: 'plain', prefix: '', suffix: '', separator: '·', combiner: '' },
  { id: 'strikethrough', name: 'Strikethrough', category: 'Glitch', tags: 'strike cross line universal all languages', baseStyleId: 'plain', prefix: '', suffix: '', separator: '', combiner: '\u0336' },
  { id: 'slashThrough', name: 'Slash Through', category: 'Glitch', tags: 'slash diagonal cross universal', baseStyleId: 'plain', prefix: '', suffix: '', separator: '', combiner: '\u0338' },
  { id: 'underline', name: 'Underline', category: 'Popular', tags: 'underline line universal all languages', baseStyleId: 'plain', prefix: '', suffix: '', separator: '', combiner: '\u0332' },
  { id: 'doubleUnderline', name: 'Double Underline', category: 'Aesthetic', tags: 'double underline emphasis universal', baseStyleId: 'plain', prefix: '', suffix: '', separator: '', combiner: '\u0333' },
  { id: 'wavyUnderline', name: 'Wavy Accent', category: 'Cute', tags: 'wavy tilde playful universal', baseStyleId: 'plain', prefix: '', suffix: '', separator: '', combiner: '\u0330' },
  { id: 'superscript', name: 'Tiny Superscript', category: 'Cute', tags: 'tiny small superscript high', baseStyleId: 'superscript', prefix: '', suffix: '', separator: '', combiner: '' },
  { id: 'subscript', name: 'Tiny Subscript', category: 'Cute', tags: 'tiny small subscript low', baseStyleId: 'subscript', prefix: '', suffix: '', separator: '', combiner: '' },
  { id: 'upsideDown', name: 'Upside Down', category: 'Glitch', tags: 'flip inverted upside down reversed', baseStyleId: 'upsideDown', prefix: '', suffix: '', separator: '', combiner: '' },
  { id: 'mirror', name: 'Mirror Flip', category: 'Glitch', tags: 'mirror flipped reverse', baseStyleId: 'mirror', prefix: '', suffix: '', separator: '', combiner: '' },
  { id: 'glitchLight', name: 'Glitch Light', category: 'Glitch', tags: 'zalgo glitch distorted universal all languages', baseStyleId: 'glitchLight', prefix: '', suffix: '', separator: '', combiner: '' },
  { id: 'glitchHeavy', name: 'Glitch Zalgo', category: 'Glitch', tags: 'zalgo heavy corrupted horror glitch universal', baseStyleId: 'glitchHeavy', prefix: '', suffix: '', separator: '', combiner: '' },
  { id: 'greekLook', name: 'Aesthetic Mix', category: 'Aesthetic', tags: 'stylish greek bio aesthetic', baseStyleId: 'greekLook', prefix: '', suffix: '', separator: '', combiner: '' },
  { id: 'runic', name: 'Mystic Runes', category: 'Gaming', tags: 'runic clan gamer mystic', baseStyleId: 'runic', prefix: '', suffix: '', separator: '', combiner: '' },
  { id: 'sparkleFrame', name: 'Sparkle Frame', category: 'Cute', tags: 'sparkle star border frame universal all languages', baseStyleId: 'boldScript', prefix: '✧ ˚ · ', suffix: ' · ˚ ✧', separator: '', combiner: '' },
  { id: 'starBorder', name: 'Star Border', category: 'Cute', tags: 'star frame decorated universal all languages', baseStyleId: 'plain', prefix: '★·.·´¯`·.·★ ', suffix: ' ★·.·´¯`·.·★', separator: '', combiner: '' },
  { id: 'royalBracket', name: 'Royal Brackets', category: 'Gaming', tags: 'bracket royal clan frame universal all languages', baseStyleId: 'sansBold', prefix: '【 ', suffix: ' 】', separator: '', combiner: '' },
  { id: 'waveFrame', name: 'Wave Frame', category: 'Aesthetic', tags: 'wave calm border universal all languages', baseStyleId: 'italic', prefix: '〜 ', suffix: ' 〜', separator: '', combiner: '' },
  { id: 'diamondTag', name: 'Diamond Frame', category: 'Gaming', tags: 'diamond sharp gamer frame universal all languages', baseStyleId: 'boldGothic', prefix: '◆ ', suffix: ' ◆', separator: '', combiner: '' },
  { id: 'tinyCaps', name: 'Tiny Small Caps', category: 'Aesthetic', tags: 'tiny small caps editorial clean', baseStyleId: 'tinyCaps', prefix: '', suffix: '', separator: '', combiner: '' },
  { id: 'parenthesized', name: 'Parenthesized', category: 'Cute', tags: 'parentheses round cute bracket', baseStyleId: 'parenthesized', prefix: '', suffix: '', separator: '', combiner: '' },
  { id: 'aestheticSoft', name: 'Soft Aesthetic', category: 'Cute', tags: 'soft curved cute aesthetic bio', baseStyleId: 'aestheticSoft', prefix: '', suffix: '', separator: '', combiner: '' },
  { id: 'asianClan', name: 'Clan Katakana', category: 'Gaming', tags: 'clan japanese style esports tag', baseStyleId: 'asianClan', prefix: '', suffix: '', separator: '', combiner: '' },
  { id: 'elderRune', name: 'Elder Futhark', category: 'Gaming', tags: 'viking norse rune ancient dark', baseStyleId: 'elderRune', prefix: '', suffix: '', separator: '', combiner: '' },
  { id: 'fancyCurl', name: 'Fancy Curl', category: 'Aesthetic', tags: 'fancy swirl stylish instagram bio', baseStyleId: 'fancyCurl', prefix: '', suffix: '', separator: '', combiner: '' },
  { id: 'boldWide', name: 'Bold Wide', category: 'Popular', tags: 'bold spaced wide clean headline', baseStyleId: 'sansBold', prefix: '', suffix: '', separator: ' ', combiner: '' },
  { id: 'serifWide', name: 'Serif Wide', category: 'Aesthetic', tags: 'serif editorial wide luxury', baseStyleId: 'bold', prefix: '', suffix: '', separator: ' ', combiner: '' },
  { id: 'cursiveWide', name: 'Cursive Spaced', category: 'Aesthetic', tags: 'cursive script wide airy', baseStyleId: 'boldScript', prefix: '', suffix: '', separator: ' ', combiner: '' },
  { id: 'gothicWide', name: 'Gothic Spaced', category: 'Gaming', tags: 'gothic wide dramatic header', baseStyleId: 'boldGothic', prefix: '', suffix: '', separator: ' ', combiner: '' },
  { id: 'doubleWide', name: 'Outline Spaced', category: 'Aesthetic', tags: 'double struck outline wide', baseStyleId: 'doubleStruck', prefix: '', suffix: '', separator: ' ', combiner: '' },
  { id: 'monoWide', name: 'Code Spaced', category: 'Popular', tags: 'mono wide minimal tech', baseStyleId: 'monospace', prefix: '', suffix: '', separator: ' ', combiner: '' },
  { id: 'dottedBold', name: 'Bold Dotted', category: 'Popular', tags: 'bold dot separated sharp', baseStyleId: 'sansBold', prefix: '', suffix: '', separator: '·', combiner: '' },
  { id: 'bulletItalic', name: 'Italic Bullets', category: 'Aesthetic', tags: 'italic bullet spaced', baseStyleId: 'boldItalic', prefix: '', suffix: '', separator: '•', combiner: '' },
  { id: 'dashMono', name: 'Dashed Mono', category: 'Gaming', tags: 'mono dash hyphen gamer', baseStyleId: 'monospace', prefix: '', suffix: '', separator: '-', combiner: '' },
  { id: 'overline', name: 'Overline', category: 'Aesthetic', tags: 'overline top line universal', baseStyleId: 'plain', prefix: '', suffix: '', separator: '', combiner: '\u0305' },
  { id: 'doubleOverline', name: 'Double Overline', category: 'Glitch', tags: 'double top line universal', baseStyleId: 'plain', prefix: '', suffix: '', separator: '', combiner: '\u033f' },
  { id: 'shortSlash', name: 'Short Slash', category: 'Glitch', tags: 'slash strike glitch universal', baseStyleId: 'plain', prefix: '', suffix: '', separator: '', combiner: '\u0337' },
  { id: 'tildeAccent', name: 'Tilde Halo', category: 'Cute', tags: 'tilde halo accent universal', baseStyleId: 'plain', prefix: '', suffix: '', separator: '', combiner: '\u0303' },
  { id: 'ringHalo', name: 'Ring Halo', category: 'Cute', tags: 'ring dot halo cute universal', baseStyleId: 'plain', prefix: '', suffix: '', separator: '', combiner: '\u030a' },
  { id: 'starUnder', name: 'Star Under', category: 'Cute', tags: 'asterisk star under universal', baseStyleId: 'plain', prefix: '', suffix: '', separator: '', combiner: '\u0359' },
  { id: 'arrowUnder', name: 'Arrow Under', category: 'Gaming', tags: 'arrow under sharp universal', baseStyleId: 'plain', prefix: '', suffix: '', separator: '', combiner: '\u034e' },
  { id: 'seagullAccent', name: 'Seagull Wave', category: 'Cute', tags: 'seagull wave cute universal', baseStyleId: 'plain', prefix: '', suffix: '', separator: '', combiner: '\u033c' },
  { id: 'bridgeAccent', name: 'Bridge Underline', category: 'Aesthetic', tags: 'bridge underline minimal universal', baseStyleId: 'plain', prefix: '', suffix: '', separator: '', combiner: '\u032a' },
  { id: 'boldUnderline', name: 'Bold Underlined', category: 'Popular', tags: 'bold underline headline strong', baseStyleId: 'sansBold', prefix: '', suffix: '', separator: '', combiner: '\u0332' },
  { id: 'cursiveUnderline', name: 'Cursive Underlined', category: 'Aesthetic', tags: 'cursive underline signature', baseStyleId: 'boldScript', prefix: '', suffix: '', separator: '', combiner: '\u0332' },
  { id: 'royalSwirl', name: 'Royal Swirl', category: 'Aesthetic', tags: 'royal swirl ornamental frame universal', baseStyleId: 'boldScript', prefix: '꧁ ', suffix: ' ꧂', separator: '', combiner: '' },
  { id: 'tibetanCrest', name: 'Ornamental Crest', category: 'Aesthetic', tags: 'crest vintage ornamental frame universal', baseStyleId: 'italic', prefix: '༺ ', suffix: ' ༻', separator: '', combiner: '' },
  { id: 'crownTag', name: 'Crown Header', category: 'Popular', tags: 'crown king queen vip frame universal', baseStyleId: 'bold', prefix: '♛ ', suffix: ' ♛', separator: '', combiner: '' },
  { id: 'heartWrap', name: 'Heart Frame', category: 'Cute', tags: 'heart love cute bio frame universal', baseStyleId: 'script', prefix: '♡ ', suffix: ' ♡', separator: '', combiner: '' },
  { id: 'flowerWrap', name: 'Blossom Frame', category: 'Cute', tags: 'flower sakura cute bio frame universal', baseStyleId: 'aestheticSoft', prefix: '✿ ', suffix: ' ✿', separator: '', combiner: '' },
  { id: 'moonWrap', name: 'Crescent Frame', category: 'Aesthetic', tags: 'moon night soft aesthetic frame universal', baseStyleId: 'sansItalic', prefix: '☾ ', suffix: ' ☽', separator: '', combiner: '' },
  { id: 'swordClan', name: 'Battle Clan', category: 'Gaming', tags: 'sword pvp gaming clan tag universal', baseStyleId: 'boldGothic', prefix: '⚔ ', suffix: ' ⚔', separator: '', combiner: '' },
  { id: 'boltTag', name: 'Voltage Tag', category: 'Gaming', tags: 'lightning speed esports tag universal', baseStyleId: 'sansBoldItalic', prefix: '⚡ ', suffix: ' ⚡', separator: '', combiner: '' },
  { id: 'clanDash', name: 'Clan Dash', category: 'Gaming', tags: 'clan speed katakana tag universal', baseStyleId: 'sansBold', prefix: '彡 ', suffix: ' 彡', separator: '', combiner: '' },
  { id: 'jpQuotes', name: 'Studio Brackets', category: 'Aesthetic', tags: 'japanese quotes minimal clean universal', baseStyleId: 'smallCaps', prefix: '『 ', suffix: ' 』', separator: '', combiner: '' },
  { id: 'editorialAngle', name: 'Editorial Title', category: 'Popular', tags: 'double angle editorial book universal', baseStyleId: 'bold', prefix: '《 ', suffix: ' 》', separator: '', combiner: '' },
  { id: 'retroShade', name: 'Retro Shade', category: 'Glitch', tags: 'shade pixel retro block universal', baseStyleId: 'monospace', prefix: '░▒▓ ', suffix: ' ▓▒░', separator: '', combiner: '' },
  { id: 'wingFrame', name: 'Angel Wings', category: 'Cute', tags: 'wings angel cute gamer tag universal', baseStyleId: 'fancyCurl', prefix: 'ʚ ', suffix: ' ɞ', separator: '', combiner: '' },
  { id: 'dividerRule', name: 'Minimal Rule', category: 'Aesthetic', tags: 'rule line divider clean universal', baseStyleId: 'sansBold', prefix: '─── ', suffix: ' ───', separator: '', combiner: '' },
  { id: 'crossTag', name: 'Shadow Cross', category: 'Glitch', tags: 'cross gothic dark tag universal', baseStyleId: 'gothic', prefix: '✞ ', suffix: ' ✞', separator: '', combiner: '' },
];

export const BUILTIN_FONT_BASE_STYLES = Object.keys(CHAR_MAPS).concat(['glitchLight', 'glitchHeavy']);
