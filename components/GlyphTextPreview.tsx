'use client';

import React, { useMemo } from 'react';
import {
  parseGlyphPreviewRuns,
  groupPreviewRunsByWord,
  type GlyphDecoration,
  type GlyphPreviewRun,
} from '@/lib/glyph-preview';

function DecoratedGlyph({
  base,
  decoration,
}: {
  base: string;
  decoration: GlyphDecoration;
}) {
  const needsBottomRoom =
    Boolean(decoration.underline) ||
    Boolean(decoration.belowMark) ||
    decoration.glitchDownCount > 0;
  const needsTopRoom =
    Boolean(decoration.overline) ||
    Boolean(decoration.aboveMark) ||
    decoration.glitchUpCount > 0;

  return (
    <span
      className={`relative inline-block leading-[1.35] ${
        needsBottomRoom ? 'pb-[0.16em]' : ''
      } ${needsTopRoom ? 'pt-[0.16em]' : ''}`}
    >
      <span>{base}</span>

      {/* Strike (\u0336) */}
      {decoration.strike && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute left-[-0.04em] right-[-0.04em] top-[52%] h-[0.09em] -translate-y-1/2 bg-current opacity-85"
        />
      )}

      {/* Slash (\u0338 long, \u0337 short) */}
      {decoration.slash && (
        <svg
          aria-hidden="true"
          viewBox="0 0 12 16"
          preserveAspectRatio="none"
          className="pointer-events-none absolute inset-0 w-full h-full overflow-visible"
        >
          {decoration.slash === 'long' ? (
            <line
              x1="1.5"
              y1="14.5"
              x2="10.5"
              y2="1.5"
              stroke="currentColor"
              strokeWidth="1.35"
              strokeLinecap="round"
            />
          ) : (
            <line
              x1="2.5"
              y1="12"
              x2="9.5"
              y2="4"
              stroke="currentColor"
              strokeWidth="1.35"
              strokeLinecap="round"
            />
          )}
        </svg>
      )}

      {/* Underlines (\u0332, \u0333, \u0330, \u032a, \u033c) */}
      {decoration.underline === 'single' && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute left-0 right-0 bottom-[0.03em] h-[0.08em] bg-current opacity-90"
        />
      )}

      {decoration.underline === 'double' && (
        <>
          <span
            aria-hidden="true"
            className="pointer-events-none absolute left-0 right-0 bottom-[0.11em] h-[0.065em] bg-current opacity-90"
          />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute left-0 right-0 bottom-[0em] h-[0.065em] bg-current opacity-90"
          />
        </>
      )}

      {decoration.underline === 'wavy' && (
        <svg
          aria-hidden="true"
          viewBox="0 0 12 4"
          preserveAspectRatio="none"
          className="pointer-events-none absolute left-0 right-0 bottom-[-0.01em] w-full h-[0.22em] overflow-visible"
        >
          <path
            d="M 0 2 Q 1.5 0.2 3 2 T 6 2 T 9 2 T 12 2"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.1"
            strokeLinecap="round"
          />
        </svg>
      )}

      {decoration.underline === 'bridge' && (
        <svg
          aria-hidden="true"
          viewBox="0 0 12 5"
          preserveAspectRatio="none"
          className="pointer-events-none absolute left-[12%] right-[12%] bottom-[0em] w-[76%] h-[0.22em]"
        >
          <path
            d="M 1 4.5 V 1.5 H 11 V 4.5"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.15"
            strokeLinecap="square"
          />
        </svg>
      )}

      {decoration.underline === 'seagull' && (
        <svg
          aria-hidden="true"
          viewBox="0 0 12 5"
          preserveAspectRatio="none"
          className="pointer-events-none absolute left-[10%] right-[10%] bottom-[0em] w-[80%] h-[0.22em]"
        >
          <path
            d="M 1 1.5 L 4.5 4 L 6 2 L 7.5 4 L 11 1.5"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.1"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      )}

      {/* Overlines (\u0305, \u033f) */}
      {decoration.overline === 'single' && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute left-0 right-0 top-[0.04em] h-[0.08em] bg-current opacity-90"
        />
      )}

      {decoration.overline === 'double' && (
        <>
          <span
            aria-hidden="true"
            className="pointer-events-none absolute left-0 right-0 top-[0em] h-[0.065em] bg-current opacity-90"
          />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute left-0 right-0 top-[0.11em] h-[0.065em] bg-current opacity-90"
          />
        </>
      )}

      {/* Above halos (\u0303 tilde, \u030a ring) */}
      {decoration.aboveMark === 'tilde' && (
        <svg
          aria-hidden="true"
          viewBox="0 0 12 4"
          className="pointer-events-none absolute left-1/2 -translate-x-1/2 top-[0em] w-[0.55em] h-[0.22em]"
        >
          <path
            d="M 1 2.6 Q 3.5 0.5 6 2 T 11 1.4"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.2"
            strokeLinecap="round"
          />
        </svg>
      )}

      {decoration.aboveMark === 'ring' && (
        <svg
          aria-hidden="true"
          viewBox="0 0 8 8"
          className="pointer-events-none absolute left-1/2 -translate-x-1/2 top-[-0.02em] w-[0.28em] h-[0.28em]"
        >
          <circle
            cx="4"
            cy="4"
            r="2.4"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.2"
          />
        </svg>
      )}

      {/* Below marks (\u0359 star, \u034e arrow) */}
      {decoration.belowMark === 'star' && (
        <svg
          aria-hidden="true"
          viewBox="0 0 10 10"
          className="pointer-events-none absolute left-1/2 -translate-x-1/2 bottom-[-0.04em] w-[0.34em] h-[0.34em]"
        >
          <path
            d="M 5 1 V 9 M 1.5 3 L 8.5 7 M 8.5 3 L 1.5 7"
            stroke="currentColor"
            strokeWidth="1.2"
            strokeLinecap="round"
          />
        </svg>
      )}

      {decoration.belowMark === 'arrow' && (
        <svg
          aria-hidden="true"
          viewBox="0 0 10 10"
          className="pointer-events-none absolute left-1/2 -translate-x-1/2 bottom-[-0.04em] w-[0.34em] h-[0.34em]"
        >
          <path
            d="M 5 9 V 1.5 M 2 4.5 L 5 1.5 L 8 4.5"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      )}

      {/* Glitch tick marks (Zalgo up / down) */}
      {decoration.glitchUpCount > 0 && (
        <svg
          aria-hidden="true"
          viewBox="0 0 12 8"
          className="pointer-events-none absolute left-1/2 -translate-x-1/2 top-[-0.08em] w-[0.72em] h-[0.34em] overflow-visible"
        >
          {Array.from({ length: Math.min(3, decoration.glitchUpCount) }, (_, i) => {
            const x = 2 + ((decoration.glitchSeed + i * 3) % 8);
            const h = 3 + ((decoration.glitchSeed + i * 2) % 4);
            return (
              <path
                key={i}
                d={`M ${x} 7 V ${7 - h} M ${Math.max(1, x - 1)} ${7 - h} H ${Math.min(11, x + 1)}`}
                fill="none"
                stroke="currentColor"
                strokeWidth="1.05"
                strokeLinecap="square"
              />
            );
          })}
        </svg>
      )}

      {decoration.glitchDownCount > 0 && (
        <svg
          aria-hidden="true"
          viewBox="0 0 12 8"
          className="pointer-events-none absolute left-1/2 -translate-x-1/2 bottom-[-0.08em] w-[0.72em] h-[0.34em] overflow-visible"
        >
          {Array.from({ length: Math.min(3, decoration.glitchDownCount) }, (_, i) => {
            const x = 2 + ((decoration.glitchSeed + i * 5 + 2) % 8);
            const h = 3 + ((decoration.glitchSeed + i * 3) % 4);
            return (
              <path
                key={i}
                d={`M ${x} 1 V ${1 + h} M ${Math.max(1, x - 1)} ${1 + h} H ${Math.min(11, x + 1)}`}
                fill="none"
                stroke="currentColor"
                strokeWidth="1.05"
                strokeLinecap="square"
              />
            );
          })}
        </svg>
      )}
    </span>
  );
}

function renderRun(run: GlyphPreviewRun, key: string | number) {
  if (run.kind === 'text') {
    return <React.Fragment key={key}>{run.text}</React.Fragment>;
  }
  return <DecoratedGlyph key={key} base={run.base} decoration={run.decoration} />;
}

export function GlyphTextPreview({
  text,
  dir,
  className = '',
}: {
  text: string;
  dir?: 'ltr' | 'rtl' | 'auto';
  className?: string;
}) {
  const runs = useMemo(() => parseGlyphPreviewRuns(text), [text]);
  const hasDecorated = runs.some((r) => r.kind === 'decorated');

  if (!hasDecorated) {
    return (
      <span dir={dir} className={`font-glyph-preview ${className}`}>
        {text}
      </span>
    );
  }

  const wordGroups = groupPreviewRunsByWord(runs);

  return (
    <span dir={dir} aria-label={text} className={`font-glyph-preview ${className}`}>
      {wordGroups.map((group, gi) => {
        if (group.kind === 'space') {
          return <React.Fragment key={gi}>{group.runs[0]?.kind === 'text' ? group.runs[0].text : ' '}</React.Fragment>;
        }
        // Keep short/medium decorated words together so words like "Glyphink" don't split mid-word,
        // while allowing ultra-long unbroken tokens (> 16 chars) to wrap cleanly on mobile screens.
        const keepWordTogether = group.clusterCount <= 16;
        if (keepWordTogether) {
          return (
            <span key={gi} className="inline-block whitespace-nowrap">
              {group.runs.map((run, ri) => renderRun(run, `${gi}-${ri}`))}
            </span>
          );
        }
        return (
          <React.Fragment key={gi}>
            {group.runs.map((run, ri) => renderRun(run, `${gi}-${ri}`))}
          </React.Fragment>
        );
      })}
    </span>
  );
}
