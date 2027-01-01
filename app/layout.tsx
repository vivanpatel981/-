import type { Metadata, Viewport } from 'next';
import './globals.css';

export const viewport: Viewport = {
  themeColor: '#1c2023',
  width: 'device-width',
  initialScale: 1,
  interactiveWidget: 'resizes-content',
};

export const metadata: Metadata = {
  title: 'Glyphink',
  description:
    'Instant offline-first Unicode font, symbol, emoji, text studio, and kit app with multi-language live previews.',
  appleWebApp: {
    capable: true,
    statusBarStyle: 'default',
    title: 'Glyphink',
  },
  manifest: '/manifest.webmanifest',
  icons: {
    icon: [
      { url: '/favicon.ico', sizes: '48x48' },
      { url: '/pwa-192x192.png', sizes: '192x192', type: 'image/png' },
      { url: '/pwa-512x512.png', sizes: '512x512', type: 'image/png' },
    ],
    shortcut: '/favicon.ico',
    apple: '/apple-touch-icon.png',
  },
  openGraph: {
    title: 'Glyphink',
    description:
      'Instant offline-first Unicode font, symbol, emoji, text studio, and kit app with multi-language live previews.',
    type: 'website',
    images: [{ url: '/og-image.png', width: 1200, height: 630, alt: 'Glyphink' }],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Glyphink',
    description:
      'Instant offline-first Unicode font, symbol, emoji, text studio, and kit app with multi-language live previews.',
    images: ['/og-image.png'],
  },
};

const MULTI_LANG_FONTS_URL =
  'https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:wght@600;700&family=DM+Sans:wght@400;500;600;700&family=IBM+Plex+Mono:wght@400;500&family=Noto+Sans:wght@400;500;600;700&family=Noto+Sans+Math&family=Noto+Sans+Symbols:wght@400;600;700&family=Noto+Sans+Symbols+2&family=Noto+Sans+Runic&family=Noto+Sans+Armenian:wght@400;600&family=Noto+Sans+Canadian+Aboriginal:wght@400;600&family=Noto+Sans+Cherokee:wght@400;600&family=Noto+Sans+Thai:wght@400;600&family=Noto+Sans+Arabic:wght@400;600;700&family=Noto+Sans+Bengali:wght@400;600;700&family=Noto+Sans+Devanagari:wght@400;600;700&family=Noto+Sans+Gurmukhi:wght@400;600;700&family=Noto+Sans+JP:wght@400;700&family=Noto+Sans+KR:wght@400;700&family=Noto+Sans+SC:wght@400;700&family=Noto+Sans+Tamil:wght@400;600;700&family=Noto+Sans+Telugu:wght@400;600;700&display=swap';

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link
          rel="preconnect"
          href="https://fonts.gstatic.com"
          crossOrigin="anonymous"
        />
        <link rel="stylesheet" href={MULTI_LANG_FONTS_URL} />
      </head>
      <body
        className="min-h-dvh bg-[#fafafa] text-[#111110] dark:bg-[#0e0e0d] dark:text-[#f4f4f0] antialiased selection:bg-[#1d4ed8] selection:text-white"
        suppressHydrationWarning
      >
        {children}
      </body>
    </html>
  );
}
