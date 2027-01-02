import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';

export default function NotFound() {
  return (
    <main className="min-h-dvh flex items-center justify-center p-6 bg-[#fafafa] dark:bg-[#0e0e0d] text-[#111110] dark:text-[#f4f4f0]">
      <div className="max-w-md w-full border border-[#e4e4df] dark:border-[#2c2c27] bg-white dark:bg-[#161614] rounded-2xl p-6 text-center space-y-4">
        <p className="text-xs font-medium text-[#1d4ed8] dark:text-[#60a5fa]">404</p>
        <h1 className="font-display text-2xl font-bold tracking-tight">Page not found</h1>
        <p className="text-sm text-[#5a5a54] dark:text-[#a1a19a]">
          That page isn&apos;t part of Glyphink. Head back to the studio to create styles, symbols, and backgrounds.
        </p>
        <Link
          href="/"
          className="inline-flex items-center justify-center gap-2 min-h-[2.625rem] px-4 rounded-xl bg-[#1d4ed8] hover:bg-[#1e40af] text-white text-sm font-medium transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to Glyphink</span>
        </Link>
      </div>
    </main>
  );
}
