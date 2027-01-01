'use client';

import React, { useMemo } from 'react';
import { parseGlyphSvgPrimitives } from '@/lib/glyph-extractor';

export function GlyphSvgPreview({
  svgAsset,
  className = 'w-7 h-7',
  label,
}: {
  svgAsset?: string;
  className?: string;
  label?: string;
}) {
  const parsed = useMemo(
    () => (svgAsset ? parseGlyphSvgPrimitives(svgAsset) : null),
    [svgAsset]
  );

  if (!parsed) return null;

  return (
    <svg
      viewBox={parsed.viewBox}
      aria-label={label || 'Custom vector glyph'}
      role={label ? 'img' : undefined}
      aria-hidden={label ? undefined : true}
      className={className}
    >
      {parsed.rects.map((r, i) => (
        <rect
          key={`r-${i}`}
          x={r.x}
          y={r.y}
          width={r.width}
          height={r.height}
          fill={r.fill || 'currentColor'}
        />
      ))}
      {parsed.circles.map((c, i) => (
        <circle
          key={`c-${i}`}
          cx={c.cx}
          cy={c.cy}
          r={c.r}
          fill={c.fill || 'currentColor'}
        />
      ))}
      {parsed.paths.map((p, i) => (
        <path
          key={`p-${i}`}
          d={p.d}
          stroke={p.stroke || 'currentColor'}
          strokeWidth={p.strokeWidth}
          strokeLinecap="round"
          strokeLinejoin="round"
          fill={p.fill || 'none'}
        />
      ))}
    </svg>
  );
}
