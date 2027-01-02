import type { Metadata } from 'next';
import { SitePageShell } from '@/components/SitePageShell';
import { LegalDocumentView } from '@/components/LegalDocumentView';

export const metadata: Metadata = {
  title: 'About — Glyphink',
  description:
    'Learn about Glyphink, the offline-first Unicode font, symbol, studio, and kit tool for web and mobile.',
  openGraph: {
    title: 'About — Glyphink',
    description:
      'Learn about Glyphink, the offline-first Unicode font, symbol, studio, and kit tool for web and mobile.',
    type: 'website',
  },
};

export default function AboutPage() {
  return (
    <SitePageShell activeRoute="about">
      <LegalDocumentView section="about" mode="page" />
    </SitePageShell>
  );
}
