import type { Metadata } from 'next';
import { SitePageShell } from '@/components/SitePageShell';
import { AdminFeedbackView } from '@/components/AdminFeedbackView';
import { ErrorBoundary } from '@/components/ErrorBoundary';

export const metadata: Metadata = {
  title: 'Admin Feedback Vault — Glyphink',
  description: 'Private admin console for viewing and managing Glyphink feedback.',
  robots: {
    index: false,
    follow: false,
  },
};

export default function AdminFeedbackPage() {
  return (
    <ErrorBoundary>
      <SitePageShell activeRoute="feedback">
        <AdminFeedbackView />
      </SitePageShell>
    </ErrorBoundary>
  );
}
