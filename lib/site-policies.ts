export type LegalSectionId = 'privacy' | 'terms' | 'about';

export interface PolicyItem {
  id: string;
  title: string;
  body: string[];
}

export interface PolicyDocument {
  id: LegalSectionId;
  title: string;
  subtitle: string;
  lastUpdated: string;
  highlights: string[];
  sections: PolicyItem[];
}

export const POLICY_LAST_UPDATED = 'January 2027';

export const POLICY_DOCUMENTS: Record<LegalSectionId, PolicyDocument> = {
  privacy: {
    id: 'privacy',
    title: 'Privacy Policy',
    subtitle:
      'Glyphink is built offline-first. What you type, style, and save stays on your device.',
    lastUpdated: POLICY_LAST_UPDATED,
    highlights: [
      'No account or sign-up required',
      'Typed text stays in your browser memory',
      'Saved Kits, Library, and History are stored locally',
      'Clipboard access runs only when you tap Copy or Paste',
    ],
    sections: [
      {
        id: 'local-data',
        title: '1. Data Stored Locally on Your Device',
        body: [
          'Glyphink stores your Saved Library, Copy History, Custom Studio Styles, Kits, theme preference (light or dark), and sent Feedback log inside your browser’s localStorage and IndexedDB.',
          'Because this storage lives strictly inside your own browser, clearing your browser site data or using the clear buttons inside Library or Feedback permanently removes those records.',
        ],
      },
      {
        id: 'typed-text',
        title: '2. Typed Text & Clipboard Access',
        body: [
          'All Unicode font transformations, symbol previews, and custom Studio mixes run directly inside your browser without uploading what you type to a remote server.',
          'Glyphink reads from or writes to your system clipboard only when you explicitly press a Copy or Paste button.',
        ],
      },
      {
        id: 'feedback-data',
        title: '3. Information Shared Through Feedback',
        body: [
          'If you submit the Feedback form, we process the category, rating, message, and any email address you optionally enter solely to review product issues or feature requests.',
          'Device viewport dimensions (such as screen size and Web vs PWA mode) are attached only when the "Include viewport & browser info" toggle is enabled by you before sending.',
        ],
      },
      {
        id: 'offline-pwa',
        title: '4. Offline App Cache & Cookies',
        body: [
          'When installed or opened in a supported browser, Glyphink’s service worker caches static app icons and bundled Unicode font files locally so previews remain crisp and fast even offline.',
          'Glyphink does not require tracking cookies or cross-site advertising profiles to operate.',
        ],
      },
      {
        id: 'children-changes',
        title: '5. Policy Updates & Your Controls',
        body: [
          'You can delete saved items from Library or clear your saved Feedback history at any time without contacting anyone.',
          'If Glyphink’s privacy practices change alongside new features, the updated summary and effective date will appear on this page.',
        ],
      },
    ],
  },
  terms: {
    id: 'terms',
    title: 'Terms of Use',
    subtitle:
      'Simple guidelines for using Glyphink Unicode styles, symbols, kits, and web app features.',
    lastUpdated: POLICY_LAST_UPDATED,
    highlights: [
      'Free for personal, bio, gaming, and creative text',
      'Built on standard public Unicode character blocks',
      'Display depends on each receiving device and platform',
      'Provided as an offline-capable tool without warranty',
    ],
    sections: [
      {
        id: 'unicode-output',
        title: '1. Unicode Output & Compatibility',
        body: [
          'Glyphink maps plain text to standard Unicode characters, combining marks, symbols, and emojis. How a copied string renders on third-party platforms (social apps, games, messaging apps) depends on the recipient’s operating system and font support.',
          'Bundled local fallback fonts inside Glyphink help display rare mathematical and symbol blocks inside the app preview.',
        ],
      },
      {
        id: 'acceptable-use',
        title: '2. Acceptable Use',
        body: [
          'You are welcome to copy, remix, and save custom styles, symbol combinations, and Kits for bios, posts, nicknames, notes, and design workflows.',
          'Please follow the community guidelines, username policies, and local laws of any third-party service where you paste generated text, and do not abuse the feedback endpoint with automated spam.',
        ],
      },
      {
        id: 'availability',
        title: '3. Service Availability & Disclaimer',
        body: [
          'Glyphink is offered on an "as-is" and "as-available" basis. While we aim to keep local storage reliable, you can export your Saved Library as JSON from the Library tab at any time for backup.',
          'We are not responsible for data lost due to browser cache clearing, private/incognito sessions, or third-party app restrictions on specific Unicode characters.',
        ],
      },
      {
        id: 'modifications',
        title: '4. Changes to Features or Terms',
        body: [
          'Fonts, symbols, Studio presets, and these Terms of Use may be refined over time. Continued use of the Glyphink web app or website after an update indicates acceptance of the revised terms.',
        ],
      },
    ],
  },
  about: {
    id: 'about',
    title: 'About Glyphink',
    subtitle:
      'An instant, offline-first Unicode font, symbol, and text kit studio built for both desktop and mobile.',
    lastUpdated: POLICY_LAST_UPDATED,
    highlights: [
      'Works instantly offline as a web app and installable PWA',
      'Bundled local math & symbol fonts for sharp previews',
      'Custom Studio mixer for prefixes, suffixes, and combiners',
      'Organized Kits and JSON-exportable Saved Library',
    ],
    sections: [
      {
        id: 'what-it-does',
        title: 'What Glyphink Does',
        body: [
          'Glyphink turns everyday text into distinctive Unicode font styles, clean symbol combinations, and reusable text Kits in one tap—without sign-ups, clutter, or delays.',
          'Use Style to browse fonts and symbols with live multi-language previews, Studio to assemble your own custom mix, Kits to organize bio or gaming templates, and Library to revisit or back up everything you save.',
        ],
      },
      {
        id: 'tips',
        title: 'Quick Compatibility Tips',
        body: [
          'If a stylized word looks slightly different in another app, try pairing standard serif, bold sans, italic, small caps, or clean symbol dividers—these carry broad cross-platform support across iOS, Android, Windows, and macOS.',
          'Want a missing font variant or symbol set? Use the Feedback page to send a request directly.',
        ],
      },
    ],
  },
};
