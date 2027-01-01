'use client';

import React from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Check, Info } from 'lucide-react';

export interface ToastMessage {
  id: number;
  text: string;
  tone?: 'success' | 'info' | 'error';
}

export function Toast({ toast }: { toast: ToastMessage | null }) {
  return (
    <div
      aria-live="polite"
      aria-atomic="true"
      className="fixed bottom-[calc(1rem+var(--keyboard-inset,0px))] md:bottom-6 left-1/2 -translate-x-1/2 z-50 pointer-events-none px-4 w-full max-w-xl flex justify-center"
    >
      <AnimatePresence mode="wait">
        {toast && (
          <motion.div
            key={toast.id}
            initial={{ opacity: 0, y: 12, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.96 }}
            transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
            className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border text-xs sm:text-sm font-medium max-w-full sm:whitespace-nowrap ${
              toast.tone === 'error'
                ? 'bg-[#b91c1c] text-white border-[#991b1b]'
                : toast.tone === 'info'
                  ? 'bg-[#1d4ed8] text-white border-[#1e40af]'
                  : 'bg-[#111110] text-white border-[#2c2c27] dark:bg-[#f4f4f0] dark:text-[#111110] dark:border-[#e4e4df]'
            }`}
          >
            {toast.tone === 'info' || toast.tone === 'error' ? (
              <Info className="w-4 h-4 shrink-0" />
            ) : (
              <Check className="w-4 h-4 shrink-0" />
            )}
            <span className="max-w-[calc(100vw-6rem)] sm:max-w-lg leading-snug">{toast.text}</span>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
