'use client';

import React from 'react';

export interface AdSlotProps {
  placement?: 'footer' | 'inline';
  slotId?: string;
  children?: React.ReactNode;
}

/**
 * Minimal, non-intrusive ad slot designed for zero layout shift.
 * Placed strictly outside the Canvas and navigation bars.
 * Collapses completely to null (0px) when ads are disabled, unconfigured,
 * or no creative loads so zero blank gaps appear in the UI.
 */
export function AdSlot({ placement = 'footer', slotId, children }: AdSlotProps) {
  const adsEnabled = process.env.NEXT_PUBLIC_ADS_ENABLED === 'true';
  const configuredSlot = slotId || process.env.NEXT_PUBLIC_AD_SLOT_FOOTER || '';

  // Collapse cleanly when no ad provider or creative is active
  if (!children && (!adsEnabled || !configuredSlot)) {
    return null;
  }

  return (
    <aside
      aria-label="Sponsored"
      data-ad-placement={placement}
      data-ad-slot={configuredSlot || undefined}
      className="w-full max-w-6xl mx-auto px-4 md:px-8 pb-4"
    >
      <div className="w-full h-[3.125rem] md:h-[3.75rem] rounded-xl border border-[#e4e4df] dark:border-[#2c2c27] bg-white dark:bg-[#161614] px-3 flex items-center justify-between gap-3 overflow-hidden">
        <span className="text-[0.625rem] font-medium uppercase tracking-wider text-[#5a5a54] dark:text-[#a1a19a] shrink-0">
          Ad
        </span>
        <div className="flex-1 min-w-0 flex items-center justify-center overflow-hidden">
          {children}
        </div>
      </div>
    </aside>
  );
}
