'use client';

import React, { useMemo, useState } from 'react';
import {
  Search,
  ClipboardPaste,
  X,
  Copy,
  Check,
  BookmarkPlus,
} from 'lucide-react';
import {
  BUILTIN_FONT_STYLES,
  applyFontStyle,
  detectScript,
  type FontCategory,
  type FontStyleDefinition,
} from '@/lib/font-transforms';
import type { EmojiCategory, SymbolItem } from '@/lib/symbols-data';
import { useApp } from './AppContext';
import { SymbolsView, type CombinedSymbolCategory } from './SymbolsView';
import { KitPickerPopover, type PendingKitItem } from './KitPickerPopover';
import { GlyphTextPreview } from './GlyphTextPreview';
import { saveToGallery } from '@/lib/local-store';

export type FontSubTab = 'font' | 'symbols';

export function FontView({
  text,
  onTextChange,
  subTab,
  category,
  symbolCategory = 'All',
  emojiCategory = 'All',
  communityFonts,
  communitySymbols,
}: {
  text: string;
  onTextChange: (val: string) => void;
  subTab: FontSubTab;
  category: FontCategory;
  symbolCategory?: CombinedSymbolCategory;
  emojiCategory?: EmojiCategory;
  communityFonts: FontStyleDefinition[];
  communitySymbols: SymbolItem[];
}) {
  const { showToast, notifyStoreChanged } = useApp();
  const [searchOpen, setSearchOpen] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [pendingKitItem, setPendingKitItem] = useState<PendingKitItem | null>(null);

  const detected = useMemo(() => detectScript(text), [text]);

  const allStyles = useMemo(() => {
    const merged: FontStyleDefinition[] = [...communityFonts, ...BUILTIN_FONT_STYLES];
    return merged;
  }, [communityFonts]);

  const filteredStyles = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allStyles.filter((style) => {
      if (category === 'Saved & Custom' && !style.isCommunity) return false;
      if (category !== 'All' && category !== 'Saved & Custom' && style.category !== category) {
        return false;
      }
      if (!q) return true;
      const hay = `${style.name} ${style.category} ${style.tags} ${detected.name}`.toLowerCase();
      return hay.includes(q);
    });
  }, [allStyles, category, searchQuery, detected.name]);

  const handlePaste = async () => {
    try {
      const clip = await navigator.clipboard.readText();
      if (clip) {
        onTextChange(clip.slice(0, 300));
        showToast('Pasted from clipboard', 'info');
      }
    } catch {
      showToast('Clipboard access blocked', 'error');
    }
  };

  const handleCopy = async (style: FontStyleDefinition, rendered: string) => {
    void saveToGallery({
      text: rendered,
      font: style.name,
      symbols: [style.prefix, style.suffix].filter(Boolean).map((s) => s.trim()).filter(Boolean),
      theme: style.category,
      canvas_keywords: [style.baseStyleId, detected.name.toLowerCase()],
      preset: {
        kind: 'font',
        title: style.name,
        text: text.trim() || 'Glyphink',
        font: style.name,
        symbols: [style.prefix, style.suffix].filter(Boolean).map((s) => s.trim()).filter(Boolean),
        theme: style.category,
        canvas_keywords: [style.baseStyleId, detected.name.toLowerCase()],
        fontSpec: {
          name: style.name,
          category: style.category,
          baseStyleId: style.baseStyleId,
          prefix: style.prefix,
          suffix: style.suffix,
          separator: style.separator,
          combiner: style.combiner,
        },
      },
    }).then(() => notifyStoreChanged());

    try {
      await navigator.clipboard.writeText(rendered);
      setCopiedId(style.id);
      showToast('Copied & saved!');
      setTimeout(() => setCopiedId((curr) => (curr === style.id ? null : curr)), 1500);
    } catch {
      showToast('Saved to History (clipboard blocked)', 'info');
    }
  };

  const previewInput = text.trim() || 'Glyphink';

  return (
    <div className="space-y-5">
      {/* Header + Search (in Font tab) */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl md:text-3xl font-bold tracking-tight">
            {subTab === 'symbols' ? 'Symbols' : 'Font'}
          </h1>
          {subTab === 'symbols' ? (
            symbolCategory !== 'All' && (
              <p className="text-xs text-[#5a5a54] dark:text-[#a1a19a] mt-0.5">
                {symbolCategory}
                {symbolCategory === 'Emoji' && emojiCategory !== 'All' ? ` · ${emojiCategory}` : ''}
              </p>
            )
          ) : (
            <p className="text-xs text-[#5a5a54] dark:text-[#a1a19a] mt-0.5 font-mono-num">
              {category !== 'All'
                ? `${filteredStyles.length} of ${allStyles.length} · ${category}`
                : `${allStyles.length} fonts`}
            </p>
          )}
        </div>

        {subTab === 'font' && (
          <div className="flex flex-wrap items-center gap-2">
            {searchOpen ? (
              <div className="relative flex-1 min-w-[11.25rem] sm:w-64">
                <Search className="w-4 h-4 text-[#5a5a54] dark:text-[#a1a19a] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <label htmlFor="font-search" className="sr-only">
                  Search fonts by name, script, or category
                </label>
                <input
                  id="font-search"
                  type="search"
                  autoComplete="off"
                  autoCorrect="off"
                  autoCapitalize="none"
                  spellCheck={false}
                  enterKeyHint="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search styles or script..."
                  className="w-full h-10 pl-9 pr-8 rounded-xl border border-[#e4e4df] dark:border-[#2c2c27] bg-white dark:bg-[#161614] text-sm focus:outline-none focus:ring-2 focus:ring-[#1d4ed8]"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    aria-label="Clear font search"
                    className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-[#5a5a54] hover:text-[#111110] dark:hover:text-[#f4f4f0] cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setSearchOpen(true)}
                aria-label="Open font search"
                className="min-w-[2.5rem] min-h-[2.5rem] rounded-xl border border-[#e4e4df] dark:border-[#2c2c27] bg-white dark:bg-[#161614] flex items-center justify-center cursor-pointer"
              >
                <Search className="w-4 h-4" />
              </button>
            )}
          </div>
        )}
      </div>

      {/* Live Input Box */}
      <div className="md:sticky md:top-4 z-20 border border-[#e4e4df] dark:border-[#2c2c27] bg-white dark:bg-[#161614] rounded-2xl p-3 space-y-2">
        <div className="flex items-center gap-2">
          <label htmlFor="live-font-input" className="sr-only">
            Type text in any language
          </label>
          <input
            id="live-font-input"
            type="text"
            autoComplete="off"
            dir={detected.isRtl ? 'rtl' : 'ltr'}
            value={text}
            maxLength={300}
            onChange={(e) => onTextChange(e.target.value)}
            placeholder="Type text here (English, हिन्दी, ਪੰਜਾਬੀ, اردو, العربية, 日本語...)"
            className="font-glyph-preview flex-1 min-w-0 h-11 px-3 rounded-xl bg-[#fafafa] dark:bg-[#0e0e0d] border border-[#e4e4df] dark:border-[#2c2c27] text-sm md:text-base focus:outline-none focus:ring-2 focus:ring-[#1d4ed8]"
          />
          <button
            type="button"
            onClick={() => void handlePaste()}
            aria-label="Paste text from clipboard"
            className="min-h-[2.75rem] px-3 rounded-xl border border-[#e4e4df] dark:border-[#2c2c27] bg-[#fafafa] dark:bg-[#0e0e0d] hover:bg-[#f2f2ef] dark:hover:bg-[#1f1f1c] text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
          >
            <ClipboardPaste className="w-4 h-4 shrink-0" />
            <span className="hidden sm:inline">Paste</span>
          </button>
          {text && (
            <button
              type="button"
              onClick={() => onTextChange('')}
              aria-label="Clear text input"
              className="min-w-[2.75rem] min-h-[2.75rem] rounded-xl border border-[#e4e4df] dark:border-[#2c2c27] bg-[#fafafa] dark:bg-[#0e0e0d] hover:bg-[#f2f2ef] dark:hover:bg-[#1f1f1c] flex items-center justify-center cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
        <div className="flex items-center justify-between text-[0.6875rem] text-[#5a5a54] dark:text-[#a1a19a] px-1">
          <span>
            Script: {detected.name}
            {detected.isRtl ? ' · RTL' : ''}
          </span>
          <span className="font-mono-num">{text.length} / 300</span>
        </div>
      </div>

      {subTab === 'font' ? (
        <div className="space-y-4">
          {detected.hasNonLatin && (
            <p className="text-xs text-[#5a5a54] dark:text-[#a1a19a]">
              Non-Latin script detected ({detected.name}): native characters are preserved cleanly with universal spacing, marks, and frames.
            </p>
          )}

          {/* Style List */}
          {filteredStyles.length === 0 ? (
            <div className="border border-[#e4e4df] dark:border-[#2c2c27] bg-white dark:bg-[#161614] rounded-2xl p-8 text-center text-sm text-[#5a5a54] dark:text-[#a1a19a]">
              No matching font styles found. Try another keyword.
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
              {filteredStyles.map((style) => {
                const rendered = applyFontStyle(previewInput, style);
                const isCopied = copiedId === style.id;
                return (
                  <div
                    key={style.id}
                    className="border rounded-2xl p-4 flex items-center justify-between gap-3 transition-colors border-[#e4e4df] dark:border-[#2c2c27] bg-white dark:bg-[#161614]"
                  >
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="text-xs text-[#5a5a54] dark:text-[#a1a19a] flex items-center gap-1.5 flex-wrap">
                        <span className="font-medium text-[#111110] dark:text-[#f4f4f0]">
                          {style.name}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{style.isCommunity ? 'Saved & Custom' : style.category}</span>
                        {style.isCommunity && style.usageCount ? (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono-num">{style.usageCount} uses</span>
                          </>
                        ) : null}
                      </div>
                      <div
                        dir={detected.isRtl ? 'rtl' : 'ltr'}
                        className="text-base md:text-lg break-words leading-snug"
                      >
                        <GlyphTextPreview text={rendered} />
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() =>
                          setPendingKitItem({
                            kind: 'font',
                            label: style.name,
                            value: rendered,
                            fontStyleId: style.id,
                            styleMeta: {
                              baseStyleId: style.baseStyleId,
                              prefix: style.prefix,
                              suffix: style.suffix,
                              separator: style.separator,
                              combiner: style.combiner,
                            },
                          })
                        }
                        title={`Add ${style.name} to Kit`}
                        aria-label={`Add ${style.name} to Kit`}
                        className="min-w-[2.5rem] min-h-[2.75rem] rounded-xl border border-[#e4e4df] dark:border-[#2c2c27] bg-[#fafafa] dark:bg-[#0e0e0d] hover:border-[#1d4ed8] text-[#1d4ed8] dark:text-[#60a5fa] inline-flex items-center justify-center cursor-pointer"
                      >
                        <BookmarkPlus className="w-4 h-4" />
                      </button>

                      <button
                        type="button"
                        onClick={() => void handleCopy(style, rendered)}
                        aria-label={`Copy ${style.name}`}
                        className={`min-h-[2.75rem] px-3.5 rounded-xl text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                          isCopied
                            ? 'bg-[#1d4ed8] text-white'
                            : 'bg-[#f2f2ef] dark:bg-[#1f1f1c] text-[#111110] dark:text-[#f4f4f0] hover:bg-[#111110] hover:text-white dark:hover:bg-[#f4f4f0] dark:hover:text-[#111110]'
                        }`}
                      >
                        {isCopied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                        <span>{isCopied ? 'Copied!' : 'Copy'}</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      ) : (
        <SymbolsView
          communitySymbols={communitySymbols}
          activeCategory={symbolCategory}
          activeEmojiCategory={emojiCategory}
          onAppendToText={(snippet) => {
            onTextChange(text ? `${text}${snippet}` : snippet);
          }}
        />
      )}

      <KitPickerPopover
        item={pendingKitItem}
        onClose={() => setPendingKitItem(null)}
      />
    </div>
  );
}
