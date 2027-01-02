import type { Metadata } from 'next';
import { SitePageShell } from '@/components/SitePageShell';
import { LegalDocumentView } from '@/components/LegalDocumentView';

export const metadata: Metadata = {
  title: 'Privacy Policy — Glyphink',
  description:
    'Read how Glyphink keeps typed text, saved fonts, symbols, kits, and feedback private and local-first.',
  openGraph: {
    title: 'Privacy Policy — Glyphink',
    description:
      'Read how Glyphink keeps typed text, saved fonts, symbols, kits, and feedback private and local-first.',
    type: 'website',
  },
};

export default function PrivacyPolicyPage() {
  return (
    <SitePageShell activeRoute="privacy">
      <LegalDocumentView section="privacy" mode="page" />
    </SitePageShell>
  );
}
