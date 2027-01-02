import { describe, it, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildFirestoreFeedbackPayload,
  clearFeedbackHistory,
  createFeedbackDocId,
  deleteFeedbackRecord,
  FEEDBACK_COOLDOWN_MS,
  FEEDBACK_MESSAGE_MAX,
  FEEDBACK_STORAGE_KEY,
  getFeedbackCooldownRemainingMs,
  isHoneypotTriggered,
  isValidFeedbackDocId,
  loadFeedbackHistory,
  recordFeedbackCooldown,
  saveFeedbackRecord,
  validateFeedbackInput,
  type FeedbackRecord,
} from './feedback-store';

function createMemoryStorage(): Storage {
  const map = new Map<string, string>();
  return {
    get length() {
      return map.size;
    },
    clear() {
      map.clear();
    },
    getItem(key: string) {
      return map.has(key) ? map.get(key)! : null;
    },
    key(index: number) {
      return Array.from(map.keys())[index] ?? null;
    },
    removeItem(key: string) {
      map.delete(key);
    },
    setItem(key: string, value: string) {
      map.set(key, value);
    },
  };
}

describe('feedback validation', () => {
  it('accepts valid feedback payload and trims fields', () => {
    const res = validateFeedbackInput({
      category: 'feature',
      rating: 5,
      message: '  Love the Unicode font copy speed!  ',
      email: ' user@example.com ',
      includeDeviceInfo: true,
      deviceSummary: 'Web 390x844',
    });

    assert.equal(res.valid, true);
    assert.deepEqual(res.sanitized, {
      category: 'feature',
      rating: 5,
      message: 'Love the Unicode font copy speed!',
      email: 'user@example.com',
      includeDeviceInfo: true,
      deviceSummary: 'Web 390x844',
    });
  });

  it('rejects empty or too short message', () => {
    const res = validateFeedbackInput({
      category: 'bug',
      rating: 3,
      message: 'hi',
    });
    assert.equal(res.valid, false);
    assert.equal(res.field, 'message');
  });

  it('rejects overly long message', () => {
    const res = validateFeedbackInput({
      category: 'other',
      rating: 4,
      message: 'a'.repeat(FEEDBACK_MESSAGE_MAX + 1),
    });
    assert.equal(res.valid, false);
    assert.equal(res.field, 'message');
  });

  it('rejects invalid category and invalid rating', () => {
    const badCat = validateFeedbackInput({
      category: 'unknown',
      rating: 4,
      message: 'Valid length feedback message',
    });
    assert.equal(badCat.valid, false);
    assert.equal(badCat.field, 'category');

    const badRating = validateFeedbackInput({
      category: 'bug',
      rating: 6,
      message: 'Valid length feedback message',
    });
    assert.equal(badRating.valid, false);
    assert.equal(badRating.field, 'rating');
  });

  it('validates email only when provided and drops deviceSummary when opted out', () => {
    const badEmail = validateFeedbackInput({
      category: 'font-request',
      rating: 4,
      message: 'Please add more Runic fonts',
      email: 'not-an-email',
    });
    assert.equal(badEmail.valid, false);
    assert.equal(badEmail.field, 'email');

    const optedOut = validateFeedbackInput({
      category: 'font-request',
      rating: 5,
      message: 'Add more star borders please',
      email: '',
      includeDeviceInfo: false,
      deviceSummary: 'Should be removed',
    });
    assert.equal(optedOut.valid, true);
    assert.equal(optedOut.sanitized?.email, undefined);
    assert.equal(optedOut.sanitized?.deviceSummary, undefined);
  });
});

describe('feedback local persistence', () => {
  const originalWindow = globalThis.window;

  beforeEach(() => {
    const storage = createMemoryStorage();
    Object.defineProperty(globalThis, 'window', {
      value: { localStorage: storage },
      configurable: true,
      writable: true,
    });
  });

  afterEach(() => {
    if (originalWindow === undefined) {
      // @ts-expect-error cleanup test window stub
      delete globalThis.window;
    } else {
      Object.defineProperty(globalThis, 'window', {
        value: originalWindow,
        configurable: true,
        writable: true,
      });
    }
  });

  it('saves, loads, deletes, and clears feedback records safely', () => {
    const sample1: FeedbackRecord = {
      id: 'fb_1',
      category: 'bug',
      rating: 4,
      message: 'Tested dark mode toggle behavior.',
      includeDeviceInfo: false,
      createdAt: '2027-01-01T10:00:00.000Z',
      status: 'sent',
    };
    const sample2: FeedbackRecord = {
      id: 'fb_2',
      category: 'font-request',
      rating: 5,
      message: 'Add cursive script variations.',
      includeDeviceInfo: true,
      deviceSummary: 'Web 1440x900',
      createdAt: '2027-01-01T11:00:00.000Z',
      status: 'saved-offline',
    };

    saveFeedbackRecord(sample1);
    saveFeedbackRecord(sample2);

    const loaded = loadFeedbackHistory();
    assert.equal(loaded.length, 2);
    assert.equal(loaded[0].id, 'fb_2');
    assert.equal(loaded[1].id, 'fb_1');

    deleteFeedbackRecord('fb_1');
    assert.equal(loadFeedbackHistory().length, 1);

    // Corrupted JSON resilience
    window.localStorage.setItem(FEEDBACK_STORAGE_KEY, '{broken');
    assert.deepEqual(loadFeedbackHistory(), []);

    saveFeedbackRecord(sample1);
    clearFeedbackHistory();
    assert.deepEqual(loadFeedbackHistory(), []);
  });

  it('builds valid Firestore feedback payloads and enforces anti-spam cooldown & honeypot', () => {
    const id = createFeedbackDocId();
    assert.equal(isValidFeedbackDocId(id), true);
    assert.equal(isValidFeedbackDocId('invalid-id'), false);

    assert.equal(isHoneypotTriggered(''), false);
    assert.equal(isHoneypotTriggered('   '), false);
    assert.equal(isHoneypotTriggered('https://spam.invalid'), true);

    const payload = buildFirestoreFeedbackPayload(id, {
      category: 'feature',
      rating: 5,
      message: 'Please add more border symbols!',
      includeDeviceInfo: true,
      deviceSummary: 'Web 1440x900',
    });
    assert.equal(payload.id, id);
    assert.equal('email' in payload, false);
    assert.equal(payload.deviceSummary, 'Web 1440x900');

    const now = 1_700_000_000_000;
    assert.equal(getFeedbackCooldownRemainingMs(now), 0);
    recordFeedbackCooldown(now);
    assert.equal(getFeedbackCooldownRemainingMs(now + 5_000), FEEDBACK_COOLDOWN_MS - 5_000);
    assert.equal(getFeedbackCooldownRemainingMs(now + FEEDBACK_COOLDOWN_MS + 1), 0);
  });
});
