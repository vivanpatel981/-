'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  Check,
  ExternalLink,
  FileText,
  Info,
  MessageSquarePlus,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import {
  POLICY_DOCUMENTS,
  type LegalSectionId,
} from '@/lib/site-policies';
import {
  clearFeedbackHistory,
  loadFeedbackHistory,
} from '@/lib/feedback-store';
import { useApp } from './AppContext';

const DOC_TABS: ReadonlyArray<{
  id: LegalSectionId;
  label: string;
  href: string;
  Icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'privacy', label: 'Privacy Policy', href: '/privacy', Icon: ShieldCheck },
  { id: 'terms', label: 'Terms of Use', href: '/terms', Icon: FileText },
  { id: 'about', label: 'About', href: '/about', Icon: Info },
];

export function LegalDocumentView({
  section,
  mode = 'app',
  onSelectSection,
  onOpenFeedback,
  onBackToApp,
}: {
  section: LegalSectionId;
  mode?: 'app' | 'page';
  onSelectSection?: (next: LegalSectionId) => void;
  onOpenFeedback?: () => void;
  onBackToApp?: () => void;
}) {
  const { showToast } = useApp();
  const doc = POLICY_DOCUMENTS[section];
  const [savedFeedbackCount, setSavedFeedbackCount] = useState(0);

  useEffect(() => {
    let active = true;
    queueMicrotask(() => {
      if (active) setSavedFeedbackCount(loadFeedbackHistory().length);
    });
    return () => {
      active = false;
    };
  }, [section]);

  const handleClearFeedback = () => {
    clearFeedbackHistory();
    setSavedFeedbackCount(0);
    showToast('Cleared saved feedback from this browser', 'info');
  };

  return (
    <section className="max-w-3xl mx-auto space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-[15rem] flex-1">
          <p className="text-xs font-medium text-[#1d4ed8] dark:text-[#60a5fa]">
            Last updated {doc.lastUpdated}
          </p>
          <h1 className="mt-1 font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#111110] dark:text-[#f4f4f0]">
            {doc.title}
          </h1>
          <p className="mt-1.5 text-sm text-[#5a5a54] dark:text-[#a1a19a]">
            {doc.subtitle}
          </p>
        </div>

        {mode === 'app' && (
          <div className="flex items-center gap-2 shrink-0">
            <Link
              href={`/${section}`}
              className="inline-flex items-center gap-1.5 min-h-[2.375rem] px-3 rounded-xl border border-[#e4e4df] dark:border-[#2c2c27] bg-white dark:bg-[#161614] text-xs font-medium text-[#5a5a54] dark:text-[#a1a19a] hover:text-[#111110] dark:hover:text-[#f4f4f0] transition-colors"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>Standalone page</span>
            </Link>
            {onBackToApp && (
              <button
                type="button"
                onClick={onBackToApp}
                className="inline-flex items-center gap-2 min-h-[2.375rem] px-3 rounded-xl border border-[#e4e4df] dark:border-[#2c2c27] bg-white dark:bg-[#161614] text-xs font-medium text-[#111110] dark:text-[#f4f4f0] hover:bg-[#f2f2ef] dark:hover:bg-[#1f1f1c] transition-colors cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Back to Fonts</span>
              </button>
            )}
          </div>
        )}
      </div>

      {/* Section Switcher */}
      <nav
        aria-label="Policy and info sections"
        className="flex flex-wrap gap-2"
      >
        {DOC_TABS.map(({ id, label, href, Icon }) => {
          const active = section === id;
          const classes = `min-h-[2.375rem] px-3.5 rounded-xl border inline-flex items-center gap-2 text-xs font-medium transition-colors ${
            active
              ? 'bg-[#111110] dark:bg-[#f4f4f0] border-[#111110] dark:border-[#f4f4f0] text-white dark:text-[#111110]'
              : 'bg-white dark:bg-[#161614] border-[#e4e4df] dark:border-[#2c2c27] text-[#5a5a54] dark:text-[#a1a19a] hover:text-[#111110] dark:hover:text-[#f4f4f0]'
          }`;

          if (mode === 'app' && onSelectSection) {
            return (
              <button
                key={id}
                type="button"
                aria-current={active ? 'page' : undefined}
                onClick={() => onSelectSection(id)}
                className={`${classes} cursor-pointer`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{label}</span>
              </button>
            );
          }

          return (
            <Link
              key={id}
              href={href}
              aria-current={active ? 'page' : undefined}
              className={classes}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{label}</span>
            </Link>
          );
        })}

        {mode === 'app' && onOpenFeedback ? (
          <button
            type="button"
            onClick={onOpenFeedback}
            className="min-h-[2.375rem] px-3.5 rounded-xl border border-[#e4e4df] dark:border-[#2c2c27] bg-white dark:bg-[#161614] text-xs font-medium text-[#1d4ed8] dark:text-[#60a5fa] hover:bg-[#eff6ff] dark:hover:bg-[#172033] inline-flex items-center gap-2 transition-colors cursor-pointer"
          >
            <MessageSquarePlus className="w-3.5 h-3.5" />
            <span>Give Feedback</span>
          </button>
        ) : (
          <Link
            href="/feedback"
            className="min-h-[2.375rem] px-3.5 rounded-xl border border-[#e4e4df] dark:border-[#2c2c27] bg-white dark:bg-[#161614] text-xs font-medium text-[#1d4ed8] dark:text-[#60a5fa] hover:bg-[#eff6ff] dark:hover:bg-[#172033] inline-flex items-center gap-2 transition-colors"
          >
            <MessageSquarePlus className="w-3.5 h-3.5" />
            <span>Give Feedback</span>
          </Link>
        )}
      </nav>

      {/* Summary Card */}
      <div className="rounded-2xl border border-[#e4e4df] dark:border-[#2c2c27] bg-white dark:bg-[#161614] p-4 sm:p-5 space-y-3">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-[#5a5a54] dark:text-[#a1a19a]">
          Key Points
        </h2>
        <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {doc.highlights.map((item) => (
            <li
              key={item}
              className="flex items-start gap-2.5 text-xs sm:text-sm text-[#111110] dark:text-[#f4f4f0]"
            >
              <Check className="w-4 h-4 text-[#1d4ed8] dark:text-[#60a5fa] shrink-0 mt-0.5" />
              <span>{item}</span>
            </li>
          ))}
        </ul>
      </div>

      {/* Detailed Sections */}
      <div className="space-y-4">
        {doc.sections.map((item) => (
          <article
            key={item.id}
            className="rounded-2xl border border-[#e4e4df] dark:border-[#2c2c27] bg-white dark:bg-[#161614] p-4 sm:p-6 space-y-2.5"
          >
            <h2 className="font-display text-base sm:text-lg font-semibold text-[#111110] dark:text-[#f4f4f0]">
              {item.title}
            </h2>
            {item.body.map((paragraph, idx) => (
              <p
                key={idx}
                className="text-sm leading-relaxed text-[#5a5a54] dark:text-[#a1a19a]"
              >
                {paragraph}
              </p>
            ))}
          </article>
        ))}
      </div>

      {/* Privacy Data Controls */}
      {section === 'privacy' && (
        <div className="rounded-2xl border border-[#e4e4df] dark:border-[#2c2c27] bg-white dark:bg-[#161614] p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <h2 className="text-sm font-semibold text-[#111110] dark:text-[#f4f4f0]">
              Browser Feedback History Control
            </h2>
            <p className="text-xs text-[#5a5a54] dark:text-[#a1a19a]">
              Currently {savedFeedbackCount} feedback {savedFeedbackCount === 1 ? 'entry' : 'entries'} saved in this browser.
            </p>
          </div>
          {savedFeedbackCount > 0 && (
            <button
              type="button"
              onClick={handleClearFeedback}
              className="min-h-[2.375rem] px-3.5 rounded-xl border border-[#fecaca] dark:border-[#7f1d1d] bg-[#fef2f2] dark:bg-[#2a1212] text-xs font-medium text-[#b91c1c] dark:text-[#fca5a5] inline-flex items-center gap-2 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Clear saved feedback</span>
            </button>
          )}
        </div>
      )}
    </section>
  );
}
