/**
 * Pure parser for in-app visual previews of styled Unicode strings.
 *
 * Chromium / Android Blink resolves font fallback per grapheme cluster. When a
 * cluster combines a base glyph from one font (e.g., Bold Cursive in Noto Sans
 * Math, U+1D400..1D7FF) with a combining diacritic from another font (e.g.,
 * U+0336 Strike, U+0330 Wavy, U+0359 Star Under, or Zalgo glitch marks), no
 * single font covers both code points, causing `.notdef` tofu boxes in-app even
 * though copying and pasting into native apps works.
 *
 * This module separates incompatible U+0300..U+036F marks ONLY for DOM display
 * while leaving the real copied/stored Unicode string untouched.
 */

export interface GlyphDecoration {
  strike: boolean;
  slash: 'long' | 'short' | null;
  underline: 'single' | 'double' | 'wavy' | 'bridge' | 'seagull' | null;
  overline: 'single' | 'double' | null;
  aboveMark: 'tilde' | 'ring' | null;
  belowMark: 'star' | 'arrow' | null;
  glitchUpCount: number;
  glitchDownCount: number;
  glitchSeed: number;
}

export type GlyphPreviewRun =
  | { kind: 'text'; text: string }
  | { kind: 'decorated'; base: string; decoration: GlyphDecoration; raw: string };

const GLITCH_UP_ONLY = new Set([
  0x030d, 0x030e, 0x0304, 0x0306, 0x0310, 0x0311, 0x0352, 0x0357,
]);

const GLITCH_DOWN_ONLY = new Set([
  0x0316, 0x0317, 0x0318, 0x0319, 0x031c, 0x031d, 0x031e, 0x031f, 0x0320, 0x0324,
]);

const HANDLED_COMBINERS = new Set<number>([
  0x0303, // tilde halo
  0x0305, // overline (also appears in GLITCH_UP)
  0x030a, // ring halo
  0x032a, // bridge underline
  0x0330, // wavy underline
  0x0332, // single underline
  0x0333, // double underline
  0x0336, // strike through
  0x0337, // short slash
  0x0338, // long slash
  0x033c, // seagull underline
  0x033f, // double overline (also appears in GLITCH_UP)
  0x034e, // arrow under
  0x0359, // star under
  ...GLITCH_UP_ONLY,
  ...GLITCH_DOWN_ONLY,
]);

function splitGraphemeClusters(text: string): string[] {
  if (!text) return [];
  if (typeof Intl !== 'undefined' && 'Segmenter' in Intl) {
    const seg = new Intl.Segmenter(undefined, { granularity: 'grapheme' });
    return Array.from(seg.segment(text), (s) => s.segment);
  }
  return Array.from(text);
}

function splitCodePoints(cluster: string): number[] {
  const cps: number[] = [];
  for (const ch of cluster) {
    const cp = ch.codePointAt(0);
    if (cp !== undefined) cps.push(cp);
  }
  return cps;
}

export function hasCrossFontCombiners(text: string): boolean {
  for (const ch of text) {
    const cp = ch.codePointAt(0);
    if (cp !== undefined && HANDLED_COMBINERS.has(cp)) {
      return true;
    }
  }
  return false;
}

function buildDecoration(marks: number[]): GlyphDecoration {
  let strike = false;
  let slash: GlyphDecoration['slash'] = null;
  let underline: GlyphDecoration['underline'] = null;
  let overline: GlyphDecoration['overline'] = null;
  let aboveMark: GlyphDecoration['aboveMark'] = null;
  let belowMark: GlyphDecoration['belowMark'] = null;
  let glitchUpCount = 0;
  let glitchDownCount = 0;
  let glitchSeed = 0;

  const hasExplicitGlitchMark = marks.some(
    (cp) => GLITCH_UP_ONLY.has(cp) || GLITCH_DOWN_ONLY.has(cp)
  );

  for (const cp of marks) {
    glitchSeed = (glitchSeed * 31 + cp) & 0xffff;
    switch (cp) {
      case 0x0336:
        strike = true;
        break;
      case 0x0338:
        slash = 'long';
        break;
      case 0x0337:
        if (!slash) slash = 'short';
        break;
      case 0x0333:
        underline = 'double';
        break;
      case 0x0332:
        if (underline !== 'double') underline = 'single';
        break;
      case 0x0330:
        if (!underline) underline = 'wavy';
        break;
      case 0x032a:
        if (!underline) underline = 'bridge';
        break;
      case 0x033c:
        if (!underline) underline = 'seagull';
        break;
      case 0x033f:
        if (hasExplicitGlitchMark) {
          glitchUpCount += 1;
        } else {
          overline = 'double';
        }
        break;
      case 0x0305:
        if (hasExplicitGlitchMark) {
          glitchUpCount += 1;
        } else if (overline !== 'double') {
          overline = 'single';
        }
        break;
      case 0x0303:
        aboveMark = 'tilde';
        break;
      case 0x030a:
        aboveMark = 'ring';
        break;
      case 0x0359:
        belowMark = 'star';
        break;
      case 0x034e:
        belowMark = 'arrow';
        break;
      default:
        if (GLITCH_UP_ONLY.has(cp)) glitchUpCount += 1;
        else if (GLITCH_DOWN_ONLY.has(cp)) glitchDownCount += 1;
        break;
    }
  }

  return {
    strike,
    slash,
    underline,
    overline,
    aboveMark,
    belowMark,
    glitchUpCount,
    glitchDownCount,
    glitchSeed,
  };
}

/**
 * Splits a rendered string into safe text runs and visually decorated base-glyph
 * clusters so Chromium/Android never has to shape mismatched font pairs within a
 * single grapheme cluster. Adjacent plain runs are coalesced.
 */
export function parseGlyphPreviewRuns(text: string): GlyphPreviewRun[] {
  if (!text) return [];
  if (!hasCrossFontCombiners(text)) {
    return [{ kind: 'text', text }];
  }

  const clusters = splitGraphemeClusters(text);
  const runs: GlyphPreviewRun[] = [];
  let pendingPlain = '';

  const flushPlain = () => {
    if (pendingPlain) {
      runs.push({ kind: 'text', text: pendingPlain });
      pendingPlain = '';
    }
  };

  for (const cluster of clusters) {
    const cps = splitCodePoints(cluster);
    const baseCps: number[] = [];
    const handledMarks: number[] = [];

    for (const cp of cps) {
      if (HANDLED_COMBINERS.has(cp)) {
        handledMarks.push(cp);
      } else {
        baseCps.push(cp);
      }
    }

    if (handledMarks.length === 0 || baseCps.length === 0) {
      pendingPlain += cluster;
      continue;
    }

    flushPlain();
    runs.push({
      kind: 'decorated',
      base: String.fromCodePoint(...baseCps),
      decoration: buildDecoration(handledMarks),
      raw: cluster,
    });
  }

  flushPlain();
  return runs;
}

export interface GlyphWordGroup {
  kind: 'space' | 'word';
  runs: GlyphPreviewRun[];
  clusterCount: number;
}

/**
 * Groups parsed preview runs by whitespace vs non-whitespace words so multi-character
 * styled words don't wrap awkwardly mid-word on narrow screens unless very long.
 */
export function groupPreviewRunsByWord(runs: GlyphPreviewRun[]): GlyphWordGroup[] {
  const groups: GlyphWordGroup[] = [];
  let currentRuns: GlyphPreviewRun[] = [];
  let currentCount = 0;

  const flushWord = () => {
    if (currentRuns.length > 0) {
      groups.push({ kind: 'word', runs: currentRuns, clusterCount: currentCount });
      currentRuns = [];
      currentCount = 0;
    }
  };

  for (const run of runs) {
    if (run.kind === 'decorated') {
      currentRuns.push(run);
      currentCount += 1;
      continue;
    }

    // Split text run on whitespace runs while preserving exact whitespace
    const parts = run.text.split(/(\s+)/);
    for (const part of parts) {
      if (!part) continue;
      if (/^\s+$/.test(part)) {
        flushWord();
        groups.push({
          kind: 'space',
          runs: [{ kind: 'text', text: part }],
          clusterCount: part.length,
        });
      } else {
        currentRuns.push({ kind: 'text', text: part });
        currentCount += splitGraphemeClusters(part).length;
      }
    }
  }

  flushWord();
  return groups;
}
