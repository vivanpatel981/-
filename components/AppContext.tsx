'use client';

import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import type { ToastMessage } from './Toast';
import { computeVisualViewportMetrics, isTextEditableTarget } from '@/lib/mobile-viewport';

interface AppContextValue {
  theme: 'light' | 'dark';
  toggleTheme: () => void;
  toast: ToastMessage | null;
  showToast: (text: string, tone?: ToastMessage['tone']) => void;
  isOnline: boolean;
  storeVersion: number;
  notifyStoreChanged: () => void;
}

const AppContext = createContext<AppContextValue | null>(null);

const THEME_STORAGE_KEY = 'tf_theme';

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [theme, setTheme] = useState<'light' | 'dark'>('light');
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const [isOnline, setIsOnline] = useState(true);
  const [storeVersion, setStoreVersion] = useState(0);

  const showToast = useCallback((text: string, tone: ToastMessage['tone'] = 'success') => {
    const id = Date.now() + Math.floor(Math.random() * 1000);
    setToast({ id, text, tone });
    setTimeout(() => {
      setToast((curr) => (curr && curr.id === id ? null : curr));
    }, 2400);
  }, []);

  const notifyStoreChanged = useCallback(() => {
    setStoreVersion((v) => v + 1);
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const savedTheme = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (savedTheme === 'dark' || savedTheme === 'light') {
      queueMicrotask(() => setTheme(savedTheme));
      document.documentElement.classList.toggle('dark', savedTheme === 'dark');
    } else if (window.matchMedia?.('(prefers-color-scheme: dark)').matches) {
      queueMicrotask(() => setTheme('dark'));
      document.documentElement.classList.add('dark');
    }
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    queueMicrotask(() => setIsOnline(navigator.onLine));
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    const handleStorage = (e: StorageEvent) => {
      if (e.key === 'tf_history' || e.key === 'tf_gallery_store') {
        notifyStoreChanged();
      }
    };
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    window.addEventListener('storage', handleStorage);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('storage', handleStorage);
    };
  }, [notifyStoreChanged]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const root = document.documentElement;
    let rafId = 0;

    const syncViewportVars = () => {
      rafId = 0;
      const vv = window.visualViewport;
      const metrics = computeVisualViewportMetrics({
        innerHeight: window.innerHeight,
        visualHeight: vv ? vv.height : window.innerHeight,
        visualOffsetTop: vv ? vv.offsetTop : 0,
        isInputFocused: isTextEditableTarget(document.activeElement),
      });
      root.style.setProperty('--vvh', `${metrics.viewportHeightPx}px`);
      root.style.setProperty('--vv-offset-top', `${metrics.offsetTopPx}px`);
      root.style.setProperty('--keyboard-inset', `${metrics.keyboardInsetPx}px`);
      root.dataset.keyboardOpen = metrics.keyboardOpen ? 'true' : 'false';
    };

    const scheduleSync = () => {
      if (rafId) cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(syncViewportVars);
    };

    syncViewportVars();
    const vv = window.visualViewport;
    vv?.addEventListener('resize', scheduleSync);
    vv?.addEventListener('scroll', scheduleSync);
    window.addEventListener('resize', scheduleSync);
    window.addEventListener('focusin', scheduleSync);
    window.addEventListener('focusout', scheduleSync);

    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      vv?.removeEventListener('resize', scheduleSync);
      vv?.removeEventListener('scroll', scheduleSync);
      window.removeEventListener('resize', scheduleSync);
      window.removeEventListener('focusin', scheduleSync);
      window.removeEventListener('focusout', scheduleSync);
    };
  }, []);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => {
      const next = prev === 'dark' ? 'light' : 'dark';
      if (typeof document !== 'undefined') {
        document.documentElement.classList.toggle('dark', next === 'dark');
      }
      if (typeof window !== 'undefined') {
        try {
          window.localStorage.setItem(THEME_STORAGE_KEY, next);
        } catch {
          // ignore storage errors
        }
      }
      return next;
    });
  }, []);

  return (
    <AppContext.Provider
      value={{
        theme,
        toggleTheme,
        toast,
        showToast,
        isOnline,
        storeVersion,
        notifyStoreChanged,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
