'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  KeyRound,
  Lock,
  LogIn,
  LogOut,
  RefreshCw,
  Search,
  ShieldCheck,
  Star,
  Trash2,
} from 'lucide-react';
import { getFirebaseServices, isFirebaseConfigured } from '@/lib/firebase';
import {
  deleteAdminFeedbackFromCloud,
  fetchAdminFeedbackFromCloud,
  type CloudFeedbackEntry,
} from '@/lib/feedback-cloud';
import { FEEDBACK_CATEGORY_LABELS, type FeedbackCategory } from '@/lib/feedback-store';
import { useApp } from './AppContext';

const FILTER_CATEGORIES: Array<'all' | FeedbackCategory> = [
  'all',
  'bug',
  'feature',
  'font-request',
  'other',
];

function formatTimestamp(iso: string): string {
  try {
    return new Date(iso).toLocaleString(undefined, {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return iso;
  }
}

export function AdminFeedbackView() {
  const { showToast } = useApp();

  const [authStatusLoading, setAuthStatusLoading] = useState(true);
  const [passcodeConfigured, setPasscodeConfigured] = useState<boolean>(false);
  const [adminToken, setAdminToken] = useState<string>('');
  const [passcodeInput, setPasscodeInput] = useState<string>('');
  const [confirmPasscodeInput, setConfirmPasscodeInput] = useState<string>('');
  const [authError, setAuthError] = useState<string>('');
  const [submittingAuth, setSubmittingAuth] = useState(false);

  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [firebaseReady] = useState<boolean>(() => isFirebaseConfigured());
  const [items, setItems] = useState<CloudFeedbackEntry[]>([]);
  const [loadingItems, setLoadingItems] = useState(false);
  const [cloudError, setCloudError] = useState<string>('');
  const [topicFilter, setTopicFilter] = useState<'all' | FeedbackCategory>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');

  useEffect(() => {
    let active = true;
    fetch('/api/admin/auth', { method: 'GET' })
      .then((res) => res.json())
      .then((data: { configured?: boolean }) => {
        if (!active) return;
        setPasscodeConfigured(Boolean(data.configured));
        setAuthStatusLoading(false);
      })
      .catch(() => {
        if (!active) return;
        setAuthStatusLoading(false);
      });

    const { auth } = getFirebaseServices();
    if (!auth) return () => { active = false; };

    const unsub = onAuthStateChanged(auth, (user) => {
      if (active) setFirebaseUser(user);
    });
    return () => {
      active = false;
      unsub();
    };
  }, []);

  const loadCloudFeedback = useCallback(async () => {
    if (!adminToken || !firebaseUser) return;
    setLoadingItems(true);
    setCloudError('');
    try {
      const list = await fetchAdminFeedbackFromCloud();
      setItems(list);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to read cloud feedback.';
      setCloudError(
        msg.includes('permission') || msg.includes('PERMISSION_DENIED')
          ? 'Signed-in account does not have Firestore admin permission for /feedback.'
          : msg
      );
    } finally {
      setLoadingItems(false);
    }
  }, [adminToken, firebaseUser]);

  useEffect(() => {
    if (!adminToken || !firebaseUser) return;
    let active = true;
    queueMicrotask(() => {
      if (active) void loadCloudFeedback();
    });
    return () => {
      active = false;
    };
  }, [adminToken, firebaseUser, loadCloudFeedback]);

  const handleSetupPasscode = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    if (passcodeInput.trim().length < 8) {
      setAuthError('Passcode must be at least 8 characters long.');
      return;
    }
    if (passcodeInput !== confirmPasscodeInput) {
      setAuthError('Passcodes do not match.');
      return;
    }

    setSubmittingAuth(true);
    try {
      const res = await fetch('/api/admin/auth', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'setup', passcode: passcodeInput }),
      });
      const data = (await res.json()) as { ok?: boolean; token?: string; error?: string };
      if (!res.ok || !data.ok || !data.token) {
        setAuthError(data.error || 'Could not configure admin passcode.');
        setSubmittingAuth(false);
        return;
      }
      setPasscodeConfigured(true);
      setAdminToken(data.token);
      setPasscodeInput('');
      setConfirmPasscodeInput('');
      showToast('Admin passcode set and vault unlocked.');
    } catch {
      setAuthError('Network error while setting passcode.');
    } finally {
      setSubmittingAuth(false);
    }
  };

  const handleUnlockVault = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    if (!passcodeInput.trim()) {
      setAuthError('Enter your admin passcode.');
      return;
    }

    setSubmittingAuth(true);
    try {
      const res = await fetch('/api/admin/auth', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'unlock', passcode: passcodeInput }),
      });
      const data = (await res.json()) as { ok?: boolean; token?: string; error?: string };
      if (!res.ok || !data.ok || !data.token) {
        setAuthError(data.error || 'Incorrect passcode.');
        setSubmittingAuth(false);
        return;
      }
      setAdminToken(data.token);
      setPasscodeInput('');
      showToast('Admin vault unlocked.');
    } catch {
      setAuthError('Network error verifying passcode.');
    } finally {
      setSubmittingAuth(false);
    }
  };

  const handleGoogleAdminSignIn = async () => {
    const { auth } = getFirebaseServices();
    if (!auth) {
      setCloudError('Firebase config is missing from .env.');
      return;
    }
    setCloudError('');
    try {
      const provider = new GoogleAuthProvider();
      await signInWithPopup(auth, provider);
    } catch (err) {
      setCloudError(err instanceof Error ? err.message : 'Google sign-in failed.');
    }
  };

  const handleSignOutAll = async () => {
    const { auth } = getFirebaseServices();
    if (auth) {
      await signOut(auth).catch(() => {});
    }
    setAdminToken('');
    setItems([]);
    showToast('Locked admin feedback vault.');
  };

  const handleDeleteEntry = async (id: string) => {
    try {
      await deleteAdminFeedbackFromCloud(id);
      setItems((prev) => prev.filter((item) => item.id !== id));
      showToast('Deleted feedback from Firestore.');
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Could not delete feedback entry.',
        'error'
      );
    }
  };

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return items.filter((item) => {
      const catOk = topicFilter === 'all' || item.category === topicFilter;
      const searchOk =
        !q ||
        item.message.toLowerCase().includes(q) ||
        (item.email || '').toLowerCase().includes(q) ||
        item.id.toLowerCase().includes(q);
      return catOk && searchOk;
    });
  }, [items, topicFilter, searchQuery]);

  if (authStatusLoading) {
    return (
      <section className="max-w-3xl mx-auto py-12 text-center text-sm text-[#5a5a54] dark:text-[#a1a19a]">
        Checking vault status...
      </section>
    );
  }

  // Step 1: Passcode setup or unlock gate
  if (!adminToken) {
    return (
      <section className="max-w-md mx-auto py-6 sm:py-10 space-y-5">
        <div className="rounded-2xl border border-[#e4e4df] dark:border-[#2c2c27] bg-white dark:bg-[#161614] p-5 sm:p-6 space-y-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#eff6ff] dark:bg-[#172033] text-[#1d4ed8] dark:text-[#60a5fa] flex items-center justify-center shrink-0">
              {passcodeConfigured ? <Lock className="w-5 h-5" /> : <KeyRound className="w-5 h-5" />}
            </div>
            <div>
              <h1 className="font-display text-xl font-bold text-[#111110] dark:text-[#f4f4f0]">
                {passcodeConfigured ? 'Admin Feedback Vault' : 'Set Admin Passcode'}
              </h1>
              <p className="text-xs text-[#5a5a54] dark:text-[#a1a19a]">
                {passcodeConfigured
                  ? 'Enter your secret passcode to access submitted feedback.'
                  : 'Create your secret admin passcode (minimum 8 characters).'}
              </p>
            </div>
          </div>

          <form
            onSubmit={passcodeConfigured ? handleUnlockVault : handleSetupPasscode}
            className="space-y-3"
          >
            <div className="space-y-1">
              <label htmlFor="admin-passcode" className="block text-xs font-semibold">
                Secret Passcode
              </label>
              <input
                id="admin-passcode"
                type="password"
                autoComplete="current-password"
                value={passcodeInput}
                onChange={(e) => setPasscodeInput(e.target.value)}
                placeholder="Enter secret passcode..."
                className="w-full h-10 px-3 rounded-xl border border-[#e4e4df] dark:border-[#2c2c27] bg-[#fafafa] dark:bg-[#0e0e0d] text-sm focus:outline-none focus:ring-2 focus:ring-[#1d4ed8]"
              />
            </div>

            {!passcodeConfigured && (
              <div className="space-y-1">
                <label htmlFor="admin-passcode-confirm" className="block text-xs font-semibold">
                  Confirm Passcode
                </label>
                <input
                  id="admin-passcode-confirm"
                  type="password"
                  autoComplete="new-password"
                  value={confirmPasscodeInput}
                  onChange={(e) => setConfirmPasscodeInput(e.target.value)}
                  placeholder="Re-enter passcode..."
                  className="w-full h-10 px-3 rounded-xl border border-[#e4e4df] dark:border-[#2c2c27] bg-[#fafafa] dark:bg-[#0e0e0d] text-sm focus:outline-none focus:ring-2 focus:ring-[#1d4ed8]"
                />
              </div>
            )}

            {authError && (
              <div
                role="alert"
                className="rounded-xl border border-[#fecaca] dark:border-[#7f1d1d] bg-[#fef2f2] dark:bg-[#2a1212] px-3 py-2 text-xs font-medium text-[#b91c1c] dark:text-[#fca5a5]"
              >
                {authError}
              </div>
            )}

            <button
              type="submit"
              disabled={submittingAuth}
              className="w-full min-h-[42px] px-4 rounded-xl bg-[#1d4ed8] hover:bg-[#1e40af] disabled:opacity-60 text-white text-sm font-medium inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <ShieldCheck className="w-4 h-4" />
              <span>
                {submittingAuth
                  ? 'Verifying...'
                  : passcodeConfigured
                    ? 'Unlock Feedback Vault'
                    : 'Save Passcode & Open Vault'}
              </span>
            </button>
          </form>
        </div>
      </section>
    );
  }

  // Step 2: Unlocked Vault + Firebase Admin Sign-in & Cloud Inbox
  return (
    <section className="max-w-4xl mx-auto space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight">
            Admin Feedback Vault
          </h1>
          <p className="text-xs sm:text-sm text-[#5a5a54] dark:text-[#a1a19a]">
            Private cloud feedback inbox protected by passcode and Firestore security rules.
          </p>
        </div>

        <div className="flex items-center gap-2">
          {firebaseUser && (
            <button
              type="button"
              onClick={() => void loadCloudFeedback()}
              className="h-9 px-3 rounded-xl border border-[#e4e4df] dark:border-[#2c2c27] bg-white dark:bg-[#161614] text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Refresh</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => void handleSignOutAll()}
            className="h-9 px-3 rounded-xl border border-[#e4e4df] dark:border-[#2c2c27] bg-white dark:bg-[#161614] text-xs font-medium inline-flex items-center gap-1.5 hover:text-[#dc2626] cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Lock Vault</span>
          </button>
        </div>
      </div>

      {!firebaseReady ? (
        <div className="rounded-2xl border border-[#e4e4df] dark:border-[#2c2c27] bg-white dark:bg-[#161614] p-5 text-sm text-[#5a5a54] dark:text-[#a1a19a]">
          Firebase keys are not set in <code>.env</code> yet. Add your <code>NEXT_PUBLIC_FIREBASE_*</code> variables to inspect cloud submissions.
        </div>
      ) : !firebaseUser ? (
        <div className="rounded-2xl border border-[#e4e4df] dark:border-[#2c2c27] bg-white dark:bg-[#161614] p-5 sm:p-6 space-y-3">
          <h2 className="text-sm font-semibold">Verify Admin Firebase Account</h2>
          <p className="text-xs text-[#5a5a54] dark:text-[#a1a19a]">
            Sign in with your authorized admin Google account so Firestore allows private reads and deletes.
          </p>
          <button
            type="button"
            onClick={() => void handleGoogleAdminSignIn()}
            className="min-h-[40px] px-4 rounded-xl bg-[#1d4ed8] hover:bg-[#1e40af] text-white text-xs sm:text-sm font-medium inline-flex items-center gap-2 cursor-pointer"
          >
            <LogIn className="w-4 h-4" />
            <span>Sign in with Google</span>
          </button>
          {cloudError && (
            <p className="text-xs text-[#b91c1c] dark:text-[#fca5a5]">{cloudError}</p>
          )}
        </div>
      ) : (
        <div className="rounded-2xl border border-[#e4e4df] dark:border-[#2c2c27] bg-white dark:bg-[#161614] p-4 sm:p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {FILTER_CATEGORIES.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setTopicFilter(cat)}
                  className={`h-8 px-3 rounded-lg border text-xs font-medium cursor-pointer ${
                    topicFilter === cat
                      ? 'bg-[#111110] dark:bg-[#f4f4f0] text-white dark:text-[#111110] border-[#111110]'
                      : 'bg-[#fafafa] dark:bg-[#0e0e0d] border-[#e4e4df] dark:border-[#2c2c27] text-[#5a5a54] dark:text-[#a1a19a]'
                  }`}
                >
                  {cat === 'all' ? 'All Topics' : FEEDBACK_CATEGORY_LABELS[cat]}
                </button>
              ))}
            </div>

            <div className="relative sm:w-64">
              <Search className="w-3.5 h-3.5 text-[#8a8a80] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search feedback..."
                className="w-full h-9 pl-8 pr-3 rounded-xl border border-[#e4e4df] dark:border-[#2c2c27] bg-[#fafafa] dark:bg-[#0e0e0d] text-xs focus:outline-none focus:ring-2 focus:ring-[#1d4ed8]"
              />
            </div>
          </div>

          {cloudError && (
            <div
              role="alert"
              className="rounded-xl border border-[#fecaca] dark:border-[#7f1d1d] bg-[#fef2f2] dark:bg-[#2a1212] px-3.5 py-2.5 text-xs font-medium text-[#b91c1c] dark:text-[#fca5a5]"
            >
              {cloudError}
            </div>
          )}

          {loadingItems ? (
            <div className="py-8 text-center text-xs text-[#5a5a54] dark:text-[#a1a19a]">
              Loading cloud feedback...
            </div>
          ) : filteredItems.length === 0 ? (
            <div className="py-8 text-center text-xs text-[#5a5a54] dark:text-[#a1a19a] border border-dashed border-[#e4e4df] dark:border-[#2c2c27] rounded-xl">
              No feedback submissions match the current filter.
            </div>
          ) : (
            <ul className="space-y-2.5">
              {filteredItems.map((entry) => (
                <li
                  key={entry.id}
                  className="rounded-xl border border-[#e4e4df] dark:border-[#2c2c27] bg-[#fafafa] dark:bg-[#0e0e0d] p-3.5 flex items-start justify-between gap-3"
                >
                  <div className="min-w-0 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2 text-[11px]">
                      <span className="px-2 py-0.5 rounded-md bg-white dark:bg-[#161614] border border-[#e4e4df] dark:border-[#2c2c27] font-medium">
                        {FEEDBACK_CATEGORY_LABELS[entry.category]}
                      </span>
                      <span className="inline-flex items-center gap-1 font-medium text-[#d97706] dark:text-[#fbbf24]">
                        <Star className="w-3 h-3 fill-current" />
                        <span>{entry.rating}/5</span>
                      </span>
                      <span className="text-[#5a5a54] dark:text-[#a1a19a]">
                        {formatTimestamp(entry.createdAt)}
                      </span>
                    </div>
                    <p className="text-sm text-[#111110] dark:text-[#f4f4f0] break-words">
                      {entry.message}
                    </p>
                    {(entry.email || entry.deviceSummary) && (
                      <p className="text-[11px] text-[#5a5a54] dark:text-[#a1a19a]">
                        {[entry.email, entry.deviceSummary].filter(Boolean).join(' · ')}
                      </p>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => void handleDeleteEntry(entry.id)}
                    aria-label="Delete feedback submission"
                    className="min-w-[34px] min-h-[34px] rounded-lg flex items-center justify-center text-[#5a5a54] dark:text-[#a1a19a] hover:text-[#dc2626] dark:hover:text-[#f87171] hover:bg-white dark:hover:bg-[#161614] shrink-0 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </section>
  );
}
