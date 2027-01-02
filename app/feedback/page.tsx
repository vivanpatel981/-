import type { Metadata } from 'next';
import { SitePageShell } from '@/components/SitePageShell';
import { FeedbackView } from '@/components/FeedbackView';
import { ErrorBoundary } from '@/components/ErrorBoundary';

export const metadata: Metadata = {
  title: 'Feedback — Glyphink',
  description:
    'Send bug reports, feature suggestions, and Unicode font or symbol requests anonymously for Glyphink.',
  openGraph: {
    title: 'Feedback — Glyphink',
    description:
      'Send bug reports, feature suggestions, and Unicode font or symbol requests anonymously for Glyphink.',
    type: 'website',
  },
};

export default function FeedbackPage() {
  return (
    <ErrorBoundary>
      <SitePageShell activeRoute="feedback">
        <FeedbackView mode="page" />
      </SitePageShell>
    </ErrorBoundary>
  );
}
