import type { Metadata } from 'next';
import { SitePageShell } from '@/components/SitePageShell';
import { LegalDocumentView } from '@/components/LegalDocumentView';

export const metadata: Metadata = {
  title: 'Terms of Use — Glyphink',
  description:
    'Terms of Use and Unicode compatibility guidelines for the Glyphink web app and website.',
  openGraph: {
    title: 'Terms of Use — Glyphink',
    description:
      'Terms of Use and Unicode compatibility guidelines for the Glyphink web app and website.',
    type: 'website',
  },
};

export default function TermsPage() {
  return (
    <SitePageShell activeRoute="terms">
      <LegalDocumentView section="terms" mode="page" />
    </SitePageShell>
  );
}
