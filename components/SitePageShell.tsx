'use client';

import React from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { Moon, Sun, ArrowLeft } from 'lucide-react';
import { AppProvider, useApp } from './AppContext';
import { Toast } from './Toast';
import { PwaRegister } from './PwaManager';

function SitePageChrome({
  activeRoute,
  children,
}: {
  activeRoute: 'feedback' | 'privacy' | 'terms' | 'about';
  children: React.ReactNode;
}) {
  const { theme, toggleTheme, toast } = useApp();

  const navLinks: ReadonlyArray<{
    id: 'feedback' | 'privacy' | 'terms' | 'about';
    label: string;
    href: string;
  }> = [
    { id: 'feedback', label: 'Feedback', href: '/feedback' },
    { id: 'privacy', label: 'Privacy Policy', href: '/privacy' },
    { id: 'terms', label: 'Terms', href: '/terms' },
    { id: 'about', label: 'About', href: '/about' },
  ];

  return (
    <div className="min-h-dvh flex flex-col bg-[#fafafa] dark:bg-[#0e0e0d] text-[#111110] dark:text-[#f4f4f0]">
      <PwaRegister />

      <header className="sticky top-0 z-30 border-b border-[#e4e4df] dark:border-[#2c2c27] bg-white dark:bg-[#161614]">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 h-14 sm:h-16 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 sm:gap-5 min-w-0">
            <Link
              href="/"
              className="inline-flex items-center gap-2 font-display text-lg sm:text-xl font-bold tracking-tight whitespace-nowrap shrink-0"
            >
              <Image
                src="/pwa-192x192.png"
                alt="Glyphink"
                width={28}
                height={28}
                referrerPolicy="no-referrer"
                className="w-7 h-7 rounded-lg shrink-0"
              />
              <span>Glyphink</span>
            </Link>

            <nav aria-label="Website navigation" className="hidden md:flex items-center gap-1">
              {navLinks.map((item) => {
                const isActive = activeRoute === item.id;
                return (
                  <Link
                    key={item.id}
                    href={item.href}
                    aria-current={isActive ? 'page' : undefined}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                      isActive
                        ? 'bg-[#eff6ff] dark:bg-[#172033] text-[#1d4ed8] dark:text-[#60a5fa]'
                        : 'text-[#5a5a54] dark:text-[#a1a19a] hover:bg-[#f2f2ef] dark:hover:bg-[#1f1f1c] hover:text-[#111110] dark:hover:text-[#f4f4f0]'
                    }`}
                  >
                    {item.label}
                  </Link>
                );
              })}
            </nav>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <Link
              href="/"
              className="min-h-[2.25rem] px-3 rounded-xl bg-[#1d4ed8] hover:bg-[#1e40af] text-white text-xs font-medium inline-flex items-center gap-1.5 transition-colors"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Open App</span>
            </Link>
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
              className="min-w-[2.25rem] min-h-[2.25rem] rounded-lg flex items-center justify-center text-[#5a5a54] dark:text-[#a1a19a] hover:bg-[#f2f2ef] dark:hover:bg-[#1f1f1c] cursor-pointer"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 w-full max-w-5xl mx-auto px-4 sm:px-6 py-6 sm:py-10">
        {children}
      </main>

      <footer className="border-t border-[#e4e4df] dark:border-[#2c2c27] bg-white dark:bg-[#161614]">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 py-4 flex flex-wrap items-center justify-between gap-3 text-xs text-[#5a5a54] dark:text-[#a1a19a]">
          <span>Glyphink</span>
          <nav aria-label="Footer navigation" className="flex flex-wrap items-center gap-4">
            <Link href="/" className="hover:text-[#111110] dark:hover:text-[#f4f4f0]">
              Web App
            </Link>
            {navLinks.map((item) => (
              <Link
                key={item.id}
                href={item.href}
                className="hover:text-[#111110] dark:hover:text-[#f4f4f0]"
              >
                {item.label}
              </Link>
            ))}
          </nav>
        </div>
      </footer>

      <Toast toast={toast} />
    </div>
  );
}

export function SitePageShell({
  activeRoute,
  children,
}: {
  activeRoute: 'feedback' | 'privacy' | 'terms' | 'about';
  children: React.ReactNode;
}) {
  return (
    <AppProvider>
      <SitePageChrome activeRoute={activeRoute}>{children}</SitePageChrome>
    </AppProvider>
  );
}
