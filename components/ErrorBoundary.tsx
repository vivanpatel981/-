'use client';

import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  State
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: error?.message || 'An unexpected error occurred.',
    };
  }

  componentDidCatch(error: Error) {
    console.error('Glyphink ErrorBoundary:', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-dvh flex items-center justify-center p-6 bg-[#fafafa] dark:bg-[#0e0e0d] text-[#111110] dark:text-[#f4f4f0]">
          <div className="max-w-md w-full border border-[#e4e4df] dark:border-[#2c2c27] bg-white dark:bg-[#161614] rounded-2xl p-6 text-center space-y-4">
            <div className="w-12 h-12 mx-auto rounded-xl bg-[#f2f2ef] dark:bg-[#1f1f1c] flex items-center justify-center">
              <AlertTriangle className="w-6 h-6 text-[#b91c1c] dark:text-[#f87171]" />
            </div>
            <h1 className="font-display text-xl font-bold">Something went wrong</h1>
            <p className="text-sm text-[#5a5a54] dark:text-[#a1a19a] break-words">
              Glyphink ran into a display issue. Your saved styles on this device are safe — reload to continue.
            </p>
            <button
              type="button"
              onClick={() => {
                this.setState({ hasError: false, message: '' });
                if (typeof window !== 'undefined') window.location.reload();
              }}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#111110] dark:bg-[#f4f4f0] text-white dark:text-[#111110] text-sm font-medium cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              Reload Glyphink
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
