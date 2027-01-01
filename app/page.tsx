import React from 'react';
import { ErrorBoundary } from '@/components/ErrorBoundary';
import { AppProvider } from '@/components/AppContext';
import { DesignerApp } from '@/components/DesignerApp';

export default function HomePage() {
  return (
    <ErrorBoundary>
      <AppProvider>
        <DesignerApp />
      </AppProvider>
    </ErrorBoundary>
  );
}
