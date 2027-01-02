'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  Bug,
  CheckCircle2,
  FileText,
  Info,
  Lightbulb,
  MessageSquare,
  Send,
  ShieldCheck,
  Star,
  Trash2,
  Type,
} from 'lucide-react';
import {
  buildDeviceSummary,
  clearFeedbackHistory,
  createFeedbackDocId,
  deleteFeedbackRecord,
  FEEDBACK_CATEGORY_LABELS,
  FEEDBACK_MESSAGE_MAX,
  getFeedbackCooldownRemainingMs,
  isHoneypotTriggered,
  loadFeedbackHistory,
  RATING_LABELS,
  recordFeedbackCooldown,
  saveFeedbackRecord,
  validateFeedbackInput,
  type FeedbackCategory,
  type FeedbackRating,
  type FeedbackRecord,
} from '@/lib/feedback-store';
import { submitFeedbackToCloud } from '@/lib/feedback-cloud';
import { useApp } from './AppContext';
import type { LegalSectionId } from '@/lib/site-policies';

const CATEGORY_OPTIONS: ReadonlyArray<{
  id: FeedbackCategory;
  label: string;
  Icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'bug', label: 'Bug Report', Icon: Bug },
  { id: 'feature', label: 'Feature Idea', Icon: Lightbulb },
  { id: 'font-request', label: 'Font / Symbol', Icon: Type },
  { id: 'other', label: 'General', Icon: MessageSquare },
];

const STARS: readonly FeedbackRating[] = [1, 2, 3, 4, 5];

function formatShortDate(iso: string): string {
  try {
    return new Date(iso).toLocaleDateString(undefined, {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
  } catch {
    return 'Just now';
  }
}

export function FeedbackView({
  mode = 'app',
  onBackToApp,
  onOpenLegal,
}: {
  mode?: 'app' | 'page';
  onBackToApp?: () => void;
  onOpenLegal?: (section: LegalSectionId) => void;
}) {
  const { showToast } = useApp();

  const [category, setCategory] = useState<FeedbackCategory>('feature');
  const [rating, setRating] = useState<FeedbackRating>(5);
  const [message, setMessage] = useState('');
  const [email, setEmail] = useState('');
  const [includeDeviceInfo, setIncludeDeviceInfo] = useState(true);
  const [websiteTrap, setWebsiteTrap] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [fieldError, setFieldError] = useState<{ field?: string; text: string } | null>(null);
  const [lastSubmittedId, setLastSubmittedId] = useState<string | null>(null);
  const [lastCloudSaved, setLastCloudSaved] = useState(false);
  const [history, setHistory] = useState<FeedbackRecord[]>([]);

  useEffect(() => {
    let active = true;
    queueMicrotask(() => {
      if (active) setHistory(loadFeedbackHistory());
    });
    return () => {
      active = false;
    };
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFieldError(null);
    setLastSubmittedId(null);
    setLastCloudSaved(false);

    if (isHoneypotTriggered(websiteTrap)) {
      setMessage('');
      setLastSubmittedId(createFeedbackDocId());
      return;
    }

    const cooldownMs = getFeedbackCooldownRemainingMs();
    if (cooldownMs > 0) {
      const waitSec = Math.ceil(cooldownMs / 1000);
      setFieldError({
        field: 'message',
        text: `Please wait ${waitSec}s before sending another feedback message.`,
      });
      return;
    }

    const deviceSummary = includeDeviceInfo ? buildDeviceSummary() : undefined;
    const validation = validateFeedbackInput({
      category,
      rating,
      message,
      email,
      includeDeviceInfo,
      deviceSummary,
    });

    if (!validation.valid || !validation.sanitized) {
      setFieldError({
        field: validation.field,
        text: validation.error || 'Please check your feedback details.',
      });
      return;
    }

    setSubmitting(true);
    let docId = createFeedbackDocId();
    let finalCreatedAt = new Date().toISOString();
    let status: 'sent' | 'saved-offline' = 'saved-offline';

    try {
      const gateRes = await fetch('/api/feedback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...validation.sanitized,
          website: websiteTrap,
        }),
      });

      if (gateRes.status === 400 || gateRes.status === 429) {
        const errData = (await gateRes.json().catch(() => null)) as {
          error?: string;
          field?: string;
        } | null;
        setFieldError({
          field: errData?.field,
          text:
            errData?.error ||
            (gateRes.status === 429
              ? 'Too many feedback submissions. Please try again shortly.'
              : 'Please check your feedback details.'),
        });
        setSubmitting(false);
        return;
      }

      if (gateRes.ok) {
        const data = (await gateRes.json().catch(() => null)) as {
          id?: string;
          receivedAt?: string;
        } | null;
        if (data?.id) docId = data.id;
        if (data?.receivedAt) finalCreatedAt = data.receivedAt;
      }
    } catch {
      // Offline or transient API error: still attempt direct anonymous Firestore write
    }

    const cloudRes = await submitFeedbackToCloud(validation.sanitized, docId);
    if (cloudRes.savedToCloud) {
      status = 'sent';
      docId = cloudRes.id;
      finalCreatedAt = cloudRes.createdAt;
      setLastCloudSaved(true);
      recordFeedbackCooldown();
    } else if (typeof navigator !== 'undefined' && !navigator.onLine) {
      status = 'saved-offline';
    }

    const record: FeedbackRecord = {
      id: docId,
      category: validation.sanitized.category,
      rating: validation.sanitized.rating,
      message: validation.sanitized.message,
      email: validation.sanitized.email,
      includeDeviceInfo: validation.sanitized.includeDeviceInfo,
      deviceSummary: validation.sanitized.deviceSummary,
      createdAt: finalCreatedAt,
      status,
    };

    const updated = saveFeedbackRecord(record);
    setHistory(updated);
    setMessage('');
    setLastSubmittedId(record.id);
    setSubmitting(false);

    showToast(
      cloudRes.savedToCloud
        ? 'Feedback saved to cloud anonymously! Thank you.'
        : 'Saved locally on device while offline.',
      cloudRes.savedToCloud ? 'success' : 'info'
    );
  };

  const handleDeleteItem = (id: string) => {
    const next = deleteFeedbackRecord(id);
    setHistory(next);
    showToast('Feedback entry removed', 'info');
  };

  const handleClearAll = () => {
    clearFeedbackHistory();
    setHistory([]);
    showToast('Cleared saved feedback list', 'info');
  };

  return (
    <section className="max-w-3xl mx-auto space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#111110] dark:text-[#f4f4f0]">
            Feedback
          </h1>
          <p className="mt-1 text-sm text-[#5a5a54] dark:text-[#a1a19a]">
            Submit bugs, feature ideas, or new font &amp; symbol requests anonymously—no login required.
          </p>
        </div>

        {mode === 'app' && onBackToApp && (
          <button
            type="button"
            onClick={onBackToApp}
            className="inline-flex items-center gap-2 min-h-[38px] px-3 rounded-xl border border-[#e4e4df] dark:border-[#2c2c27] bg-white dark:bg-[#161614] text-xs font-medium text-[#111110] dark:text-[#f4f4f0] hover:bg-[#f2f2ef] dark:hover:bg-[#1f1f1c] transition-colors cursor-pointer shrink-0"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Fonts</span>
          </button>
        )}
      </div>

      <form
        onSubmit={handleSubmit}
        noValidate
        className="rounded-2xl border border-[#e4e4df] dark:border-[#2c2c27] bg-white dark:bg-[#161614] p-4 sm:p-6 space-y-5"
      >
        {/* Honeypot anti-spam trap (hidden from real users & screen readers) */}
        <div
          aria-hidden="true"
          className="absolute -left-[9999px] w-px h-px overflow-hidden opacity-0 pointer-events-none"
        >
          <label htmlFor="feedback-website">Leave blank</label>
          <input
            id="feedback-website"
            name="website"
            type="text"
            tabIndex={-1}
            autoComplete="off"
            value={websiteTrap}
            onChange={(e) => setWebsiteTrap(e.target.value)}
          />
        </div>

        {/* Topic */}
        <div className="space-y-2">
          <span className="block text-xs font-semibold uppercase tracking-wider text-[#5a5a54] dark:text-[#a1a19a]">
            Topic
          </span>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2" role="group" aria-label="Feedback category">
            {CATEGORY_OPTIONS.map(({ id, label, Icon }) => {
              const active = category === id;
              return (
                <button
                  key={id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setCategory(id)}
                  className={`min-h-[42px] px-3 rounded-xl border flex items-center justify-center gap-2 text-xs font-medium transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#1d4ed8] border-[#1d4ed8] text-white'
                      : 'bg-[#fafafa] dark:bg-[#0e0e0d] border-[#e4e4df] dark:border-[#2c2c27] text-[#5a5a54] dark:text-[#a1a19a] hover:text-[#111110] dark:hover:text-[#f4f4f0]'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">{label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Rating */}
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold uppercase tracking-wider text-[#5a5a54] dark:text-[#a1a19a]">
              Experience Rating
            </span>
            <span className="text-xs font-medium text-[#111110] dark:text-[#f4f4f0]">
              {rating} / 5 — {RATING_LABELS[rating]}
            </span>
          </div>
          <div className="flex items-center gap-1.5" role="group" aria-label="Experience rating">
            {STARS.map((value) => {
              const filled = value <= rating;
              return (
                <button
                  key={value}
                  type="button"
                  onClick={() => setRating(value)}
                  aria-label={`Rate ${value} out of 5 stars`}
                  aria-pressed={rating === value}
                  className={`min-w-[42px] min-h-[42px] rounded-xl border flex items-center justify-center transition-colors cursor-pointer ${
                    filled
                      ? 'border-[#d97706] bg-[#fef3c7] dark:bg-[#2a1f0b] text-[#d97706] dark:text-[#fbbf24]'
                      : 'border-[#e4e4df] dark:border-[#2c2c27] bg-[#fafafa] dark:bg-[#0e0e0d] text-[#a1a19a] hover:text-[#5a5a54]'
                  }`}
                >
                  <Star className={`w-4 h-4 ${filled ? 'fill-current' : ''}`} />
                </button>
              );
            })}
          </div>
        </div>

        {/* Message */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <label
              htmlFor="feedback-message"
              className="text-xs font-semibold uppercase tracking-wider text-[#5a5a54] dark:text-[#a1a19a]"
            >
              Message
            </label>
            <span className="text-[11px] font-mono text-[#5a5a54] dark:text-[#a1a19a]">
              {message.length} / {FEEDBACK_MESSAGE_MAX}
            </span>
          </div>
          <textarea
            id="feedback-message"
            rows={4}
            maxLength={FEEDBACK_MESSAGE_MAX}
            value={message}
            onChange={(e) => {
              setMessage(e.target.value);
              if (fieldError?.field === 'message') setFieldError(null);
            }}
            placeholder="Tell us what works well, what looks broken, or which font/symbol you want added..."
            className={`w-full rounded-xl border px-3.5 py-2.5 text-sm bg-[#fafafa] dark:bg-[#0e0e0d] text-[#111110] dark:text-[#f4f4f0] placeholder:text-[#8c8c85] focus:outline-none focus:ring-2 focus:ring-[#1d4ed8] ${
              fieldError?.field === 'message'
                ? 'border-[#dc2626]'
                : 'border-[#e4e4df] dark:border-[#2c2c27]'
            }`}
          />
        </div>

        {/* Optional Email */}
        <div className="space-y-1.5">
          <label
            htmlFor="feedback-email"
            className="block text-xs font-semibold uppercase tracking-wider text-[#5a5a54] dark:text-[#a1a19a]"
          >
            Reply Email (Optional)
          </label>
          <input
            id="feedback-email"
            type="email"
            autoComplete="email"
            value={email}
            onChange={(e) => {
              setEmail(e.target.value);
              if (fieldError?.field === 'email') setFieldError(null);
            }}
            placeholder="you@example.com"
            className={`w-full min-h-[42px] rounded-xl border px-3.5 text-sm bg-[#fafafa] dark:bg-[#0e0e0d] text-[#111110] dark:text-[#f4f4f0] placeholder:text-[#8c8c85] focus:outline-none focus:ring-2 focus:ring-[#1d4ed8] ${
              fieldError?.field === 'email'
                ? 'border-[#dc2626]'
                : 'border-[#e4e4df] dark:border-[#2c2c27]'
            }`}
          />
        </div>

        {/* Privacy-first toggle */}
        <label className="flex items-start gap-3 p-3 rounded-xl border border-[#e4e4df] dark:border-[#2c2c27] bg-[#fafafa] dark:bg-[#0e0e0d] cursor-pointer">
          <input
            type="checkbox"
            checked={includeDeviceInfo}
            onChange={(e) => setIncludeDeviceInfo(e.target.checked)}
            className="mt-0.5 w-4 h-4 accent-[#1d4ed8] rounded cursor-pointer shrink-0"
          />
          <span className="text-xs leading-relaxed text-[#5a5a54] dark:text-[#a1a19a]">
            <strong className="font-semibold text-[#111110] dark:text-[#f4f4f0]">
              Include basic viewport size
            </strong>{' '}
            (helps debug mobile vs desktop layout issues; your typed Studio text is never attached).
          </span>
        </label>

        {fieldError && (
          <div
            role="alert"
            className="rounded-xl border border-[#fecaca] dark:border-[#7f1d1d] bg-[#fef2f2] dark:bg-[#2a1212] px-3.5 py-2.5 text-xs font-medium text-[#b91c1c] dark:text-[#fca5a5]"
          >
            {fieldError.text}
          </div>
        )}

        {lastSubmittedId && !fieldError && (
          <div
            role="status"
            className="rounded-xl border border-[#bbf7d0] dark:border-[#14532d] bg-[#f0fdf4] dark:bg-[#0f2417] px-3.5 py-2.5 flex items-center gap-2 text-xs font-medium text-[#15803d] dark:text-[#86efac]"
          >
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>
              {lastCloudSaved
                ? `Thank you! Feedback saved securely (Ref: ${lastSubmittedId}).`
                : `Saved locally on your device (Ref: ${lastSubmittedId}).`}
            </span>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <span className="text-[11px] text-[#5a5a54] dark:text-[#a1a19a] inline-flex items-center gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5 text-[#1d4ed8] dark:text-[#60a5fa]" />
            <span>Submitted privately—other users cannot read your feedback.</span>
          </span>

          <button
            type="submit"
            disabled={submitting}
            className="min-h-[42px] px-5 rounded-xl bg-[#1d4ed8] hover:bg-[#1e40af] disabled:opacity-60 text-white text-sm font-medium inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            <Send className="w-4 h-4" />
            <span>{submitting ? 'Sending...' : 'Send Feedback'}</span>
          </button>
        </div>
      </form>

      {/* Saved Feedback History */}
      <div className="rounded-2xl border border-[#e4e4df] dark:border-[#2c2c27] bg-white dark:bg-[#161614] p-4 sm:p-5 space-y-3">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-[#111110] dark:text-[#f4f4f0]">
              Your Sent Feedback ({history.length})
            </h2>
            <p className="text-xs text-[#5a5a54] dark:text-[#a1a19a]">
              Private local receipt saved in your browser.
            </p>
          </div>
          {history.length > 0 && (
            <button
              type="button"
              onClick={handleClearAll}
              className="min-h-[34px] px-3 rounded-lg border border-[#e4e4df] dark:border-[#2c2c27] text-xs font-medium text-[#5a5a54] dark:text-[#a1a19a] hover:text-[#dc2626] dark:hover:text-[#f87171] hover:border-[#fecaca] transition-colors cursor-pointer"
            >
              Clear all
            </button>
          )}
        </div>

        {history.length === 0 ? (
          <p className="text-xs text-[#5a5a54] dark:text-[#a1a19a] py-4 text-center border border-dashed border-[#e4e4df] dark:border-[#2c2c27] rounded-xl">
            No feedback sent from this device yet.
          </p>
        ) : (
          <ul className="space-y-2.5">
            {history.map((item) => (
              <li
                key={item.id}
                className="rounded-xl border border-[#e4e4df] dark:border-[#2c2c27] bg-[#fafafa] dark:bg-[#0e0e0d] p-3.5 flex items-start justify-between gap-3"
              >
                <div className="min-w-0 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2 text-[11px]">
                    <span className="px-2 py-0.5 rounded-md bg-white dark:bg-[#161614] border border-[#e4e4df] dark:border-[#2c2c27] font-medium text-[#111110] dark:text-[#f4f4f0]">
                      {FEEDBACK_CATEGORY_LABELS[item.category]}
                    </span>
                    <span className="inline-flex items-center gap-1 font-medium text-[#d97706] dark:text-[#fbbf24]">
                      <Star className="w-3 h-3 fill-current" />
                      <span>{item.rating}/5</span>
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-md font-medium ${
                        item.status === 'sent'
                          ? 'bg-[#f0fdf4] dark:bg-[#0f2417] text-[#15803d] dark:text-[#86efac]'
                          : 'bg-[#eff6ff] dark:bg-[#172033] text-[#1d4ed8] dark:text-[#60a5fa]'
                      }`}
                    >
                      {item.status === 'sent' ? 'Cloud Saved' : 'Saved offline'}
                    </span>
                    <span className="text-[#5a5a54] dark:text-[#a1a19a]">
                      {formatShortDate(item.createdAt)}
                    </span>
                  </div>
                  <p className="text-sm text-[#111110] dark:text-[#f4f4f0] break-words">
                    {item.message}
                  </p>
                  {(item.email || item.deviceSummary) && (
                    <p className="text-[11px] text-[#5a5a54] dark:text-[#a1a19a]">
                      {[item.email, item.deviceSummary].filter(Boolean).join(' · ')}
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => handleDeleteItem(item.id)}
                  aria-label="Delete feedback entry"
                  className="min-w-[34px] min-h-[34px] rounded-lg flex items-center justify-center text-[#5a5a54] dark:text-[#a1a19a] hover:text-[#dc2626] dark:hover:text-[#f87171] hover:bg-white dark:hover:bg-[#161614] transition-colors shrink-0 cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* Quick Policy Navigation */}
      <div className="flex flex-wrap items-center gap-2 pt-1 text-xs text-[#5a5a54] dark:text-[#a1a19a]">
        <span>Related:</span>
        {onOpenLegal ? (
          <>
            <button
              type="button"
              onClick={() => onOpenLegal('privacy')}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-[#e4e4df] dark:border-[#2c2c27] bg-white dark:bg-[#161614] hover:text-[#111110] dark:hover:text-[#f4f4f0] cursor-pointer"
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>Privacy Policy</span>
            </button>
            <button
              type="button"
              onClick={() => onOpenLegal('terms')}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-[#e4e4df] dark:border-[#2c2c27] bg-white dark:bg-[#161614] hover:text-[#111110] dark:hover:text-[#f4f4f0] cursor-pointer"
            >
              <FileText className="w-3.5 h-3.5" />
              <span>Terms of Use</span>
            </button>
            <button
              type="button"
              onClick={() => onOpenLegal('about')}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-[#e4e4df] dark:border-[#2c2c27] bg-white dark:bg-[#161614] hover:text-[#111110] dark:hover:text-[#f4f4f0] cursor-pointer"
            >
              <Info className="w-3.5 h-3.5" />
              <span>About</span>
            </button>
          </>
        ) : (
          <>
            <Link
              href="/privacy"
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-[#e4e4df] dark:border-[#2c2c27] bg-white dark:bg-[#161614] hover:text-[#111110] dark:hover:text-[#f4f4f0]"
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>Privacy Policy</span>
            </Link>
            <Link
              href="/terms"
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-[#e4e4df] dark:border-[#2c2c27] bg-white dark:bg-[#161614] hover:text-[#111110] dark:hover:text-[#f4f4f0]"
            >
              <FileText className="w-3.5 h-3.5" />
              <span>Terms of Use</span>
            </Link>
            <Link
              href="/about"
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-[#e4e4df] dark:border-[#2c2c27] bg-white dark:bg-[#161614] hover:text-[#111110] dark:hover:text-[#f4f4f0]"
            >
              <Info className="w-3.5 h-3.5" />
              <span>About</span>
            </Link>
          </>
        )}
      </div>
    </section>
  );
}
