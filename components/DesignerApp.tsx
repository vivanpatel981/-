'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { useApp } from './AppContext';
import { Toast } from './Toast';
import {
  AppShell,
  type CombinedSymbolCategory,
  type NavSection,
  type SidebarStyleSubTab,
} from './AppShell';
import { FontView, type FontSubTab } from './FontView';
import { StudioView } from './StudioView';
import { EditorView } from './EditorView';
import { HistoryView } from './HistoryView';
import { KitsView } from './KitsView';
import { FeedbackView } from './FeedbackView';
import { LegalDocumentView } from './LegalDocumentView';
import type { FontCategory, FontStyleDefinition } from '@/lib/font-transforms';
import type { EmojiCategory, SymbolItem } from '@/lib/symbols-data';
import type { LegalSectionId } from '@/lib/site-policies';
import { getCachedFonts } from '@/lib/offline-db';
import { ensureStarterKits } from '@/lib/kits-store';
import { getGallery, type TextForgeRecord } from '@/lib/local-store';

export function DesignerApp() {
  const { toast, storeVersion } = useApp();
  const [activeNav, setActiveNav] = useState<NavSection>('style');
  const [fontSubTab, setFontSubTab] = useState<FontSubTab>('font');
  const [fontCategory, setFontCategory] = useState<FontCategory>('All');
  const [symbolCategory, setSymbolCategory] = useState<CombinedSymbolCategory>('All');
  const [emojiCategory, setEmojiCategory] = useState<EmojiCategory>('All');
  const [legalSection, setLegalSection] = useState<LegalSectionId>('privacy');
  const [createKitOpen, setCreateKitOpen] = useState(false);

  const [sharedText, setSharedText] = useState<string>('');

  const [communityFonts, setCommunityFonts] = useState<FontStyleDefinition[]>([]);
  const [communitySymbols, setCommunitySymbols] = useState<SymbolItem[]>([]);

  // Seed default starter template kits & hydrate saved styles/symbols offline
  useEffect(() => {
    let active = true;
    ensureStarterKits();

    void getGallery()
      .then((gallery) => {
        if (!active) return;
        const localFonts: FontStyleDefinition[] = [];
        const localSymbols: SymbolItem[] = [];

        for (const rec of gallery) {
          if (rec.preset.kind === 'font' && rec.preset.fontSpec) {
            localFonts.push({
              id: rec.id,
              contentHash: rec.id,
              name: rec.preset.fontSpec.name,
              category: 'Saved & Custom',
              baseStyleId: rec.preset.fontSpec.baseStyleId,
              prefix: rec.preset.fontSpec.prefix,
              suffix: rec.preset.fontSpec.suffix,
              separator: rec.preset.fontSpec.separator,
              combiner: rec.preset.fontSpec.combiner,
              tags: rec.canvas_keywords.join(' '),
              isCommunity: true,
            });
          } else if (rec.preset.kind === 'symbol' && rec.symbols.length > 0) {
            localSymbols.push({
              id: rec.id,
              contentHash: rec.id,
              label: rec.preset.title || rec.theme,
              value: rec.symbols.join(' · '),
              category: 'Saved & Custom',
              keywords: `${rec.theme} ${rec.canvas_keywords.join(' ')}`.toLowerCase(),
              isCommunity: true,
              svgAsset: rec.preset.svgAsset,
            });
          }
        }

        if (localFonts.length > 0) setCommunityFonts(localFonts);
        if (localSymbols.length > 0) setCommunitySymbols(localSymbols);
      })
      .catch(() => {});

    void getCachedFonts('unicode-style')
      .then((cachedFonts) => {
        if (!active) return;
        const defs = cachedFonts
          .map((c) => c.styleDef)
          .filter((f): f is FontStyleDefinition => Boolean(f));
        if (defs.length > 0) {
          setCommunityFonts((prev) => {
            const seen = new Set(prev.map((f) => f.contentHash || f.id));
            return [...prev, ...defs.filter((d) => !seen.has(d.contentHash || d.id))];
          });
        }
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, [storeVersion]);

  const handleCommunityFontAdded = useCallback((font: FontStyleDefinition) => {
    setCommunityFonts((prev) => {
      const id = font.contentHash || font.id;
      return [font, ...prev.filter((item) => (item.contentHash || item.id) !== id)];
    });
  }, []);

  const handleReapplyRecord = useCallback(
    (record: TextForgeRecord) => {
      const preset = record.preset;
      if (preset.kind === 'symbol' || preset.kind === 'emoji') {
        const snippet = record.symbols.join(' · ') || record.text;
        setSharedText((prev) => (prev ? `${prev} ${snippet}` : snippet));
        setFontSubTab('symbols');
        setActiveNav('style');
        return;
      }

      if (preset.fontSpec) {
        handleCommunityFontAdded({
          id: record.id,
          contentHash: record.id,
          name: preset.fontSpec.name,
          category: 'Saved & Custom',
          baseStyleId: preset.fontSpec.baseStyleId,
          prefix: preset.fontSpec.prefix,
          suffix: preset.fontSpec.suffix,
          separator: preset.fontSpec.separator,
          combiner: preset.fontSpec.combiner,
          tags: record.canvas_keywords.join(' '),
          isCommunity: true,
        });
      }
      setSharedText(preset.text || record.text);
      setFontSubTab('font');
      setActiveNav('style');
    },
    [handleCommunityFontAdded]
  );

  const handleSelectStyleSubTab = useCallback((sub: SidebarStyleSubTab) => {
    setActiveNav('style');
    setFontSubTab(sub);
  }, []);

  const handleSelectFontCategory = useCallback((cat: FontCategory) => {
    setFontCategory(cat);
    setFontSubTab('font');
    setActiveNav('style');
  }, []);

  const handleSelectSymbolCategory = useCallback((cat: CombinedSymbolCategory) => {
    setSymbolCategory(cat);
    if (cat !== 'Emoji') setEmojiCategory('All');
    setFontSubTab('symbols');
    setActiveNav('style');
  }, []);

  const handleSelectEmojiCategory = useCallback((cat: EmojiCategory) => {
    setEmojiCategory(cat);
    setSymbolCategory('Emoji');
    setFontSubTab('symbols');
    setActiveNav('style');
  }, []);

  const handleNavigate = useCallback((section: NavSection) => {
    if (section === 'kits') {
      setCreateKitOpen(false);
    }
    setActiveNav(section);
  }, []);

  const handleCreateKitFromSidebar = useCallback(() => {
    setActiveNav('kits');
    setCreateKitOpen(true);
  }, []);

  const handleOpenLegal = useCallback((section: LegalSectionId) => {
    setLegalSection(section);
    setActiveNav('legal');
  }, []);

  return (
    <>
      <AppShell
        active={activeNav}
        activeStyleSubTab={fontSubTab}
        activeFontCategory={fontCategory}
        activeSymbolCategory={symbolCategory}
        activeEmojiCategory={emojiCategory}
        activeLegalSection={legalSection}
        onNavigate={handleNavigate}
        onSelectStyleSubTab={handleSelectStyleSubTab}
        onSelectFontCategory={handleSelectFontCategory}
        onSelectSymbolCategory={handleSelectSymbolCategory}
        onSelectEmojiCategory={handleSelectEmojiCategory}
        onCreateKit={handleCreateKitFromSidebar}
        onOpenLegal={handleOpenLegal}
      >
        <AnimatePresence mode="wait">
          <motion.div
            key={`${activeNav}-${
              activeNav === 'style'
                ? fontSubTab
                : activeNav === 'legal'
                  ? legalSection
                  : 'view'
            }`}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
          >
            {activeNav === 'style' && (
              <FontView
                text={sharedText}
                onTextChange={setSharedText}
                subTab={fontSubTab}
                category={fontCategory}
                symbolCategory={symbolCategory}
                emojiCategory={emojiCategory}
                communityFonts={communityFonts}
                communitySymbols={communitySymbols}
              />
            )}

            {activeNav === 'studio' && (
              <StudioView
                text={sharedText}
                onCustomFontCreated={handleCommunityFontAdded}
              />
            )}

            {activeNav === 'edit' && (
              <EditorView
                text={sharedText}
                onTextChange={setSharedText}
                communityFonts={communityFonts}
                communitySymbols={communitySymbols}
              />
            )}

            {activeNav === 'kits' && (
              <KitsView
                createOpen={createKitOpen}
                onCreateOpenChange={setCreateKitOpen}
                onBrowseStyle={(sub) => {
                  setFontSubTab(sub);
                  setActiveNav('style');
                }}
              />
            )}

            {activeNav === 'library' && (
              <HistoryView onReapply={handleReapplyRecord} />
            )}

            {activeNav === 'feedback' && (
              <FeedbackView
                mode="app"
                onBackToApp={() => setActiveNav('style')}
                onOpenLegal={handleOpenLegal}
              />
            )}

            {activeNav === 'legal' && (
              <LegalDocumentView
                section={legalSection}
                mode="app"
                onSelectSection={setLegalSection}
                onOpenFeedback={() => setActiveNav('feedback')}
                onBackToApp={() => setActiveNav('style')}
              />
            )}
          </motion.div>
        </AnimatePresence>
      </AppShell>
      <Toast toast={toast} />
    </>
  );
}
