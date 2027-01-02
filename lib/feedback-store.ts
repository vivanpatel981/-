export type FeedbackCategory = 'bug' | 'feature' | 'font-request' | 'other';
export type FeedbackRating = 1 | 2 | 3 | 4 | 5;
export type FeedbackSyncStatus = 'sent' | 'saved-offline';

export interface FeedbackInput {
  category: string;
  rating: number;
  message: string;
  email?: string;
  includeDeviceInfo?: boolean;
  deviceSummary?: string;
}

export interface SanitizedFeedbackInput {
  category: FeedbackCategory;
  rating: FeedbackRating;
  message: string;
  email?: string;
  includeDeviceInfo: boolean;
  deviceSummary?: string;
}

export interface FeedbackValidationResult {
  valid: boolean;
  error?: string;
  field?: 'category' | 'rating' | 'message' | 'email';
  sanitized?: SanitizedFeedbackInput;
}

export interface FeedbackRecord {
  id: string;
  category: FeedbackCategory;
  rating: FeedbackRating;
  message: string;
  email?: string;
  includeDeviceInfo: boolean;
  deviceSummary?: string;
  createdAt: string;
  status: FeedbackSyncStatus;
}

export const FEEDBACK_STORAGE_KEY = 'gi_feedback_v1';
export const FEEDBACK_MAX_ITEMS = 30;
export const FEEDBACK_MESSAGE_MIN = 5;
export const FEEDBACK_MESSAGE_MAX = 1000;
export const FEEDBACK_EMAIL_MAX = 200;

const ALLOWED_CATEGORIES: ReadonlySet<FeedbackCategory> = new Set([
  'bug',
  'feature',
  'font-request',
  'other',
]);

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export const FEEDBACK_CATEGORY_LABELS: Record<FeedbackCategory, string> = {
  bug: 'Bug Report',
  feature: 'Feature Idea',
  'font-request': 'Font / Symbol',
  other: 'General',
};

export const RATING_LABELS: Record<FeedbackRating, string> = {
  1: 'Needs work',
  2: 'Fair',
  3: 'Okay',
  4: 'Good',
  5: 'Great',
};

export function isValidFeedbackCategory(value: string): value is FeedbackCategory {
  return ALLOWED_CATEGORIES.has(value as FeedbackCategory);
}

export function isValidFeedbackRating(value: number): value is FeedbackRating {
  return Number.isInteger(value) && value >= 1 && value <= 5;
}

export function validateFeedbackInput(input: FeedbackInput): FeedbackValidationResult {
  if (!input || typeof input !== 'object') {
    return { valid: false, error: 'Invalid feedback payload.', field: 'message' };
  }

  const rawCategory = typeof input.category === 'string' ? input.category.trim() : '';
  if (!isValidFeedbackCategory(rawCategory)) {
    return {
      valid: false,
      error: 'Please choose a feedback category.',
      field: 'category',
    };
  }

  const rating = Number(input.rating);
  if (!isValidFeedbackRating(rating)) {
    return {
      valid: false,
      error: 'Please select a rating from 1 to 5.',
      field: 'rating',
    };
  }

  const message = typeof input.message === 'string' ? input.message.trim() : '';
  if (message.length < FEEDBACK_MESSAGE_MIN) {
    return {
      valid: false,
      error: `Please write at least ${FEEDBACK_MESSAGE_MIN} characters so we can understand your feedback.`,
      field: 'message',
    };
  }
  if (message.length > FEEDBACK_MESSAGE_MAX) {
    return {
      valid: false,
      error: `Feedback message must be under ${FEEDBACK_MESSAGE_MAX} characters.`,
      field: 'message',
    };
  }

  const email = typeof input.email === 'string' ? input.email.trim() : '';
  if (email.length > 0) {
    if (email.length > FEEDBACK_EMAIL_MAX || !EMAIL_PATTERN.test(email)) {
      return {
        valid: false,
        error: 'Enter a valid email address or leave it blank.',
        field: 'email',
      };
    }
  }

  const includeDeviceInfo = Boolean(input.includeDeviceInfo);
  const rawDeviceSummary =
    includeDeviceInfo && typeof input.deviceSummary === 'string'
      ? input.deviceSummary.trim().slice(0, 160)
      : '';

  return {
    valid: true,
    sanitized: {
      category: rawCategory,
      rating,
      message,
      email: email || undefined,
      includeDeviceInfo,
      deviceSummary: rawDeviceSummary || undefined,
    },
  };
}

export function buildDeviceSummary(): string {
  if (typeof window === 'undefined') return '';
  const width = window.innerWidth || 0;
  const height = window.innerHeight || 0;
  const standalone =
    window.matchMedia?.('(display-mode: standalone)').matches ? 'PWA' : 'Web';
  return `${standalone} ${width}x${height}`;
}

export function loadFeedbackHistory(): FeedbackRecord[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(FEEDBACK_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is FeedbackRecord =>
        Boolean(
          item &&
            typeof item === 'object' &&
            typeof item.id === 'string' &&
            typeof item.message === 'string' &&
            isValidFeedbackCategory(item.category) &&
            isValidFeedbackRating(Number(item.rating))
        )
    );
  } catch {
    return [];
  }
}

function persistFeedbackList(items: FeedbackRecord[]): FeedbackRecord[] {
  const capped = items.slice(0, FEEDBACK_MAX_ITEMS);
  if (typeof window === 'undefined') return capped;
  try {
    window.localStorage.setItem(FEEDBACK_STORAGE_KEY, JSON.stringify(capped));
  } catch {
    // Handle QuotaExceededError cleanly by trimming older items
    try {
      window.localStorage.setItem(FEEDBACK_STORAGE_KEY, JSON.stringify(capped.slice(0, 10)));
    } catch {
      // Ignore unrecoverable storage errors
    }
  }
  return capped;
}

export function saveFeedbackRecord(record: FeedbackRecord): FeedbackRecord[] {
  const existing = loadFeedbackHistory().filter((item) => item.id !== record.id);
  return persistFeedbackList([record, ...existing]);
}

export function deleteFeedbackRecord(id: string): FeedbackRecord[] {
  const next = loadFeedbackHistory().filter((item) => item.id !== id);
  return persistFeedbackList(next);
}

export function clearFeedbackHistory(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(FEEDBACK_STORAGE_KEY);
  } catch {
    // ignore storage errors
  }
}

export const FEEDBACK_COOLDOWN_KEY = 'gi_feedback_last_sent_at';
export const FEEDBACK_COOLDOWN_MS = 30_000;

export function createFeedbackDocId(): string {
  const timePart = Date.now().toString(36);
  const randPart = Math.random().toString(36).slice(2, 8);
  return `fb_${timePart}_${randPart}`;
}

export function isValidFeedbackDocId(id: string): boolean {
  return typeof id === 'string' && /^fb_[a-zA-Z0-9_\-]{6,60}$/.test(id);
}

export function isHoneypotTriggered(honeypot?: string | null): boolean {
  return typeof honeypot === 'string' && honeypot.trim().length > 0;
}

export function buildFirestoreFeedbackPayload(
  id: string,
  sanitized: SanitizedFeedbackInput
): Record<string, unknown> {
  const docData: Record<string, unknown> = {
    id,
    category: sanitized.category,
    rating: sanitized.rating,
    message: sanitized.message,
    includeDeviceInfo: Boolean(sanitized.includeDeviceInfo),
  };
  if (sanitized.email) {
    docData.email = sanitized.email;
  }
  if (sanitized.deviceSummary) {
    docData.deviceSummary = sanitized.deviceSummary;
  }
  return docData;
}

export function getFeedbackCooldownRemainingMs(nowMs = Date.now()): number {
  if (typeof window === 'undefined') return 0;
  try {
    const raw = window.localStorage.getItem(FEEDBACK_COOLDOWN_KEY);
    if (!raw) return 0;
    const lastSent = Number(raw);
    if (!Number.isFinite(lastSent) || lastSent <= 0) return 0;
    const remaining = FEEDBACK_COOLDOWN_MS - (nowMs - lastSent);
    return remaining > 0 ? remaining : 0;
  } catch {
    return 0;
  }
}

export function recordFeedbackCooldown(nowMs = Date.now()): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(FEEDBACK_COOLDOWN_KEY, String(nowMs));
  } catch {
    // ignore storage errors
  }
}

