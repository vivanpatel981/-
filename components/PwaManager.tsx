'use client';

import React, { useEffect, useState } from 'react';
import { Download, X, Share } from 'lucide-react';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

/**
 * Registers the lightweight Glyphink service worker cleanly.
 * Silently ignores failures in sandboxed/iframe preview contexts.
 */
export function PwaRegister() {
  useEffect(() => {
    if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return;
    if (!window.isSecureContext && window.location.hostname !== 'localhost') return;

    const register = () => {
      navigator.serviceWorker
        .register('/sw.js', { scope: '/' })
        .then((reg) => {
          // Ensure updated workers take over cleanly on next reload
          void reg.update().catch(() => undefined);
        })
        .catch(() => {
          // Gracefully ignore in restricted iframe environments
        });
    };

    if (document.readyState === 'complete') {
      register();
    } else {
      window.addEventListener('load', register, { once: true });
      return () => window.removeEventListener('load', register);
    }
  }, []);

  return null;
}

export function usePWAInstall() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState(false);
  const [isIOS, setIsIOS] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const isStandalone =
      window.matchMedia?.('(display-mode: standalone)').matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone === true;

    const ua = window.navigator.userAgent.toLowerCase();
    const isIOSDevice = /iphone|ipad|ipod/.test(ua);

    queueMicrotask(() => {
      setIsInstalled(isStandalone);
      setIsIOS(isIOSDevice);
    });

    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    const handleAppInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('appinstalled', handleAppInstalled);
    };
  }, []);

  const install = async () => {
    if (!deferredPrompt) return false;
    try {
      await deferredPrompt.prompt();
      const { outcome } = await deferredPrompt.userChoice;
      if (outcome === 'accepted') {
        setIsInstalled(true);
        setDeferredPrompt(null);
        return true;
      }
    } catch {
      return false;
    }
    return false;
  };

  return {
    isInstallable: Boolean(deferredPrompt),
    isInstalled,
    isIOS,
    install,
  };
}

export function PWAInstallButton({ compact = false }: { compact?: boolean }) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) return null;

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={() => void install()}
        aria-label="Install Glyphink app"
        className={
          compact
            ? 'min-w-[2.25rem] min-h-[2.25rem] px-2 rounded-lg border border-[#e4e4df] dark:border-[#2c2c27] bg-[#fafafa] dark:bg-[#0e0e0d] text-[#1d4ed8] dark:text-[#60a5fa] inline-flex items-center justify-center gap-1 text-xs font-medium cursor-pointer'
            : 'w-full min-h-[2.5rem] px-3 rounded-xl bg-[#1d4ed8] hover:bg-[#1e40af] text-white text-xs font-medium flex items-center justify-between gap-2 transition-colors cursor-pointer'
        }
      >
        {!compact && <span>Install app</span>}
        <Download className="w-4 h-4 shrink-0" />
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          aria-label="Install Glyphink on iPhone or iPad"
          className={
            compact
              ? 'min-w-[2.25rem] min-h-[2.25rem] px-2 rounded-lg border border-[#e4e4df] dark:border-[#2c2c27] bg-[#fafafa] dark:bg-[#0e0e0d] text-[#111110] dark:text-[#f4f4f0] inline-flex items-center justify-center cursor-pointer'
              : 'w-full min-h-[2.5rem] px-3 rounded-xl border border-[#e4e4df] dark:border-[#2c2c27] text-xs font-medium text-[#5a5a54] dark:text-[#a1a19a] hover:bg-[#f2f2ef] dark:hover:bg-[#1f1f1c] flex items-center justify-between gap-2 cursor-pointer'
          }
        >
          {!compact && <span>Add to Home</span>}
          <Share className="w-3.5 h-3.5 shrink-0" />
        </button>

        {showIOSGuide && (
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Install Glyphink on iOS"
            className="fixed top-[var(--vv-offset-top,0px)] left-0 right-0 h-[var(--vvh,100dvh)] z-50 flex items-center justify-center bg-black/50 p-4"
          >
            <div className="w-full max-w-sm rounded-2xl border border-[#e4e4df] dark:border-[#2c2c27] bg-white dark:bg-[#161614] p-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-display text-base font-bold">Add Glyphink to Home</h2>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  aria-label="Close install guide"
                  className="min-w-[2rem] min-h-[2rem] rounded-lg hover:bg-[#f2f2ef] dark:hover:bg-[#1f1f1c] inline-flex items-center justify-center cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <ol className="text-sm text-[#5a5a54] dark:text-[#a1a19a] space-y-1.5 list-decimal list-inside">
                <li>Tap the Share button in Safari.</li>
                <li>Select Add to Home Screen.</li>
                <li>Tap Add to launch offline anytime.</li>
              </ol>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="w-full min-h-[2.5rem] rounded-xl bg-[#111110] dark:bg-[#f4f4f0] text-white dark:text-[#111110] text-sm font-medium cursor-pointer"
              >
                Got it
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
}
