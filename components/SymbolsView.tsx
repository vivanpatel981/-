'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  Search,
  X,
  Plus,
  Copy,
  Check,
  BookmarkPlus,
} from 'lucide-react';
import {
  BUILTIN_SYMBOLS,
  EMOJI_LIBRARY,
  SYMBOL_CATEGORIES,
  type EmojiCategory,
  type SymbolCategory,
  type SymbolItem,
} from '@/lib/symbols-data';
import { useApp } from './AppContext';
import { saveToGallery } from '@/lib/local-store';
import {
  getRecentSymbolsOffline,
  saveRecentSymbolOffline,
  type RecentSymbolRecord,
} from '@/lib/offline-db';
import { KitPickerPopover, type PendingKitItem } from './KitPickerPopover';
import { GlyphSvgPreview } from './GlyphSvgPreview';

const RECENT_EMOJI_KEY = 'designer_recent_emojis_v1';

export type CombinedSymbolCategory = SymbolCategory | 'Emoji';

export function SymbolsView({
  communitySymbols,
  activeCategory,
  activeEmojiCategory = 'All',
  onAppendToText,
}: {
  communitySymbols: SymbolItem[];
  activeCategory: CombinedSymbolCategory;
  activeEmojiCategory?: EmojiCategory;
  onAppendToText: (snippet: string) => void;
}) {
  const { showToast, notifyStoreChanged } = useApp();
  const [searchQuery, setSearchQuery] = useState('');
  const [addToTextMode, setAddToTextMode] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [recentEmojis, setRecentEmojis] = useState<string[]>([]);
  const [recentSymbols, setRecentSymbols] = useState<RecentSymbolRecord[]>([]);
  const [pendingKitItem, setPendingKitItem] = useState<PendingKitItem | null>(null);

  useEffect(() => {
    let active = true;
    void Promise.all([
      getRecentSymbolsOffline('symbol', 16),
      getRecentSymbolsOffline('emoji', 14),
    ]).then(([symRows, emojiRows]) => {
      if (!active) return;
      if (symRows.length > 0) setRecentSymbols(symRows);
      if (emojiRows.length > 0) {
        setRecentEmojis(emojiRows.map((e) => e.value));
        return;
      }
      if (typeof window !== 'undefined') {
        try {
          const raw = window.localStorage.getItem(RECENT_EMOJI_KEY);
          if (raw) {
            const parsed = JSON.parse(raw);
            if (Array.isArray(parsed)) setRecentEmojis(parsed.slice(0, 14));
          }
        } catch {
          // ignore
        }
      }
    });
    return () => {
      active = false;
    };
  }, []);

  const allSymbols = useMemo(
    () => [...communitySymbols, ...BUILTIN_SYMBOLS],
    [communitySymbols]
  );

  const isEmojiMode = activeCategory === 'Emoji';

  const filteredSymbols = useMemo(() => {
    if (isEmojiMode) return [];
    const q = searchQuery.trim().toLowerCase();
    return allSymbols.filter((item) => {
      if (activeCategory === 'Saved & Custom' && !item.isCommunity) return false;
      if (
        activeCategory !== 'All' &&
        activeCategory !== 'Saved & Custom' &&
        item.category !== activeCategory
      ) {
        return false;
      }
      if (!q) return true;
      return `${item.label} ${item.value} ${item.keywords}`.toLowerCase().includes(q);
    });
  }, [allSymbols, activeCategory, isEmojiMode, searchQuery]);

  const filteredEmojis = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return EMOJI_LIBRARY.filter((item) => {
      if (activeEmojiCategory !== 'All' && item.category !== activeEmojiCategory) return false;
      if (!q) return true;
      return `${item.name} ${item.char} ${item.keywords}`.toLowerCase().includes(q);
    });
  }, [activeEmojiCategory, searchQuery]);

  const handleSelectSymbol = async (item: SymbolItem) => {
    const rec: Omit<RecentSymbolRecord, 'usedAtMs'> = {
      key: `sym:${item.value}`,
      kind: 'symbol',
      value: item.value,
      label: item.label,
      category: item.category,
    };
    setRecentSymbols((prev) =>
      [{ ...rec, usedAtMs: 0 }, ...prev.filter((r) => r.key !== rec.key)].slice(0, 16)
    );
    void saveRecentSymbolOffline(rec);

    void saveToGallery({
      text: item.value,
      font: 'Unicode Symbols',
      symbols: [item.value],
      theme: item.category,
      canvas_keywords: item.keywords.split(/\s+/).filter(Boolean).slice(0, 5),
      preset: {
        kind: 'symbol',
        title: item.label,
        text: item.value,
        font: 'Unicode Symbols',
        symbols: [item.value],
        theme: item.category,
        canvas_keywords: item.keywords.split(/\s+/).filter(Boolean).slice(0, 5),
      },
    }).then(() => notifyStoreChanged());

    if (addToTextMode) {
      onAppendToText(item.value);
      showToast(`Added "${item.label}" to text`, 'info');
      return;
    }
    try {
      await navigator.clipboard.writeText(item.value);
      setCopiedKey(item.id);
      showToast('Copied & saved!');
      setTimeout(() => setCopiedKey((c) => (c === item.id ? null : c)), 1200);
    } catch {
      showToast('Saved to History (clipboard blocked)', 'info');
    }
  };

  const handleSelectEmoji = async (char: string, name: string) => {
    setRecentEmojis((prev) => {
      const next = [char, ...prev.filter((c) => c !== char)].slice(0, 14);
      if (typeof window !== 'undefined') {
        try {
          window.localStorage.setItem(RECENT_EMOJI_KEY, JSON.stringify(next));
        } catch {
          // ignore
        }
      }
      return next;
    });
    void saveRecentSymbolOffline({
      key: `emoji:${char}`,
      kind: 'emoji',
      value: char,
      label: name,
      category: 'Emoji',
    });

    void saveToGallery({
      text: char,
      font: 'Emoji',
      symbols: [char],
      theme: 'Emoji',
      canvas_keywords: [name.toLowerCase(), 'emoji'],
      preset: {
        kind: 'emoji',
        title: name,
        text: char,
        font: 'Emoji',
        symbols: [char],
        theme: 'Emoji',
        canvas_keywords: [name.toLowerCase(), 'emoji'],
      },
    }).then(() => notifyStoreChanged());

    if (addToTextMode) {
      onAppendToText(char);
      showToast(`Added ${name} to text`, 'info');
      return;
    }
    try {
      await navigator.clipboard.writeText(char);
      setCopiedKey(char);
      showToast('Copied & saved!');
      setTimeout(() => setCopiedKey((c) => (c === char ? null : c)), 1200);
    } catch {
      showToast('Saved to History (clipboard blocked)', 'info');
    }
  };

  return (
    <div className="space-y-4">
      {/* Toolbar Row: Search + Add to Text Mode */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="relative flex-1 min-w-[12.5rem]">
          <Search className="w-4 h-4 text-[#5a5a54] dark:text-[#a1a19a] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <label htmlFor="symbols-search" className="sr-only">
            Search symbols and emojis by keyword
          </label>
          <input
            id="symbols-search"
            type="search"
            autoComplete="off"
            autoCorrect="off"
            autoCapitalize="none"
            spellCheck={false}
            enterKeyHint="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search symbols, frames, kaomoji, or emoji..."
            className="w-full h-10 pl-9 pr-8 rounded-xl border border-[#e4e4df] dark:border-[#2c2c27] bg-white dark:bg-[#161614] text-sm focus:outline-none focus:ring-2 focus:ring-[#1d4ed8]"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label="Clear symbols search"
              className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-[#5a5a54] cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        <button
          type="button"
          onClick={() => setAddToTextMode((v) => !v)}
          aria-pressed={addToTextMode}
          className={`min-h-[2.5rem] px-3.5 rounded-xl border text-xs font-medium inline-flex items-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer ${
            addToTextMode
              ? 'bg-[#1d4ed8] text-white border-[#1d4ed8]'
              : 'bg-white dark:bg-[#161614] border-[#e4e4df] dark:border-[#2c2c27] text-[#111110] dark:text-[#f4f4f0]'
          }`}
        >
          {addToTextMode ? <Check className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
          <span>{addToTextMode ? 'Add to Text: On' : 'Add to Text mode'}</span>
        </button>
      </div>

      {!isEmojiMode ? (
        <div className="space-y-4">
          {recentSymbols.length > 0 && (
            <section className="border border-[#e4e4df] dark:border-[#2c2c27] bg-white dark:bg-[#161614] rounded-2xl p-3.5 space-y-2">
              <h2 className="text-xs font-medium text-[#5a5a54] dark:text-[#a1a19a]">
                Recently Used
              </h2>
              <div className="flex flex-wrap gap-1.5">
                {recentSymbols.map((rec) => (
                  <button
                    key={rec.key}
                    type="button"
                    onClick={() =>
                      void handleSelectSymbol({
                        id: rec.key,
                        label: rec.label,
                        value: rec.value,
                        category:
                          rec.category !== 'All' &&
                          SYMBOL_CATEGORIES.includes(rec.category as SymbolCategory)
                            ? (rec.category as SymbolItem['category'])
                            : 'Stars & Sparkles',
                        keywords: rec.label.toLowerCase(),
                      })
                    }
                    aria-label={`Copy ${rec.label}`}
                    className="font-glyph-preview min-h-[2.5rem] px-3 rounded-xl bg-[#fafafa] dark:bg-[#0e0e0d] border border-[#e4e4df] dark:border-[#2c2c27] hover:bg-[#f2f2ef] dark:hover:bg-[#1f1f1c] text-base flex items-center gap-1.5 cursor-pointer"
                  >
                    <span>{rec.value}</span>
                  </button>
                ))}
              </div>
            </section>
          )}

          {filteredSymbols.length === 0 ? (
            <div className="border border-[#e4e4df] dark:border-[#2c2c27] bg-white dark:bg-[#161614] rounded-2xl p-8 text-center text-sm text-[#5a5a54] dark:text-[#a1a19a]">
              No matching symbols found. Try another search.
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-2.5">
              {filteredSymbols.map((item) => {
                const isCopied = copiedKey === item.id;
                const isWide = item.value.length > 4;
                return (
                  <div
                    key={item.id}
                    className={`min-h-[5.125rem] p-2.5 rounded-xl border flex flex-col justify-between gap-1.5 transition-colors ${
                      isWide ? 'col-span-2' : ''
                    } ${
                      isCopied
                        ? 'bg-[#1d4ed8] text-white border-[#1d4ed8]'
                        : 'bg-white dark:bg-[#161614] border-[#e4e4df] dark:border-[#2c2c27]'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => void handleSelectSymbol(item)}
                      aria-label={`${addToTextMode ? 'Add' : 'Copy'} ${item.label}`}
                      className="text-left flex-1 flex flex-col justify-between gap-1 cursor-pointer min-w-0"
                    >
                      <div className="font-glyph-preview text-lg md:text-xl leading-snug break-all flex items-center gap-2">
                        {item.svgAsset && (
                          <GlyphSvgPreview
                            svgAsset={item.svgAsset}
                            label={item.label}
                            className="w-7 h-7 shrink-0"
                          />
                        )}
                        <span>{item.value}</span>
                      </div>
                      <span className="text-[0.6875rem] opacity-75 truncate block w-full">
                        {item.label}
                      </span>
                    </button>

                    <div className="flex items-center justify-between gap-1 pt-1 border-t border-black/5 dark:border-white/5">
                      <button
                        type="button"
                        onClick={() => void handleSelectSymbol(item)}
                        aria-label={`${addToTextMode ? 'Append' : 'Copy'} ${item.label}`}
                        className="min-h-[2rem] px-2 rounded-lg text-[0.6875rem] font-medium inline-flex items-center gap-1 hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
                      >
                        {isCopied ? (
                          <Check className="w-3 h-3 shrink-0" />
                        ) : addToTextMode ? (
                          <Plus className="w-3 h-3 shrink-0" />
                        ) : (
                          <Copy className="w-3 h-3 shrink-0" />
                        )}
                        <span>{isCopied ? 'Copied' : addToTextMode ? 'Add' : 'Copy'}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          setPendingKitItem({
                            kind: 'symbol',
                            label: item.label,
                            value: item.value,
                          })
                        }
                        title="Add to Kit"
                        aria-label={`Add ${item.label} to Kit`}
                        className={`min-w-[2rem] min-h-[2rem] rounded-lg inline-flex items-center justify-center cursor-pointer ${
                          isCopied
                            ? 'text-white hover:bg-white/15'
                            : 'text-[#1d4ed8] dark:text-[#60a5fa] hover:bg-[#eff6ff] dark:hover:bg-[#172033]'
                        }`}
                      >
                        <BookmarkPlus className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          {recentEmojis.length > 0 && (
            <section className="border border-[#e4e4df] dark:border-[#2c2c27] bg-white dark:bg-[#161614] rounded-2xl p-3.5 space-y-2">
              <h2 className="text-xs font-medium text-[#5a5a54] dark:text-[#a1a19a]">
                Recently Used
              </h2>
              <div className="flex flex-wrap gap-1.5">
                {recentEmojis.map((char) => (
                  <button
                    key={char}
                    type="button"
                    onClick={() => void handleSelectEmoji(char, 'Recent emoji')}
                    aria-label={`Copy emoji ${char}`}
                    className="min-w-[2.75rem] min-h-[2.75rem] rounded-xl bg-[#fafafa] dark:bg-[#0e0e0d] border border-[#e4e4df] dark:border-[#2c2c27] hover:bg-[#f2f2ef] dark:hover:bg-[#1f1f1c] text-2xl flex items-center justify-center cursor-pointer"
                  >
                    {char}
                  </button>
                ))}
              </div>
            </section>
          )}

          {filteredEmojis.length === 0 ? (
            <div className="border border-[#e4e4df] dark:border-[#2c2c27] bg-white dark:bg-[#161614] rounded-2xl p-8 text-center text-sm text-[#5a5a54] dark:text-[#a1a19a]">
              No matching emojis found.
            </div>
          ) : (
            <div className="grid grid-cols-3 sm:grid-cols-6 md:grid-cols-8 lg:grid-cols-10 gap-2">
              {filteredEmojis.map((item) => {
                const isCopied = copiedKey === item.char;
                return (
                  <div
                    key={`${item.category}-${item.name}`}
                    className={`rounded-xl border p-1.5 flex items-center justify-between gap-1 transition-colors ${
                      isCopied
                        ? 'bg-[#1d4ed8] text-white border-[#1d4ed8]'
                        : 'bg-white dark:bg-[#161614] border-[#e4e4df] dark:border-[#2c2c27]'
                    }`}
                  >
                    <button
                      type="button"
                      title={item.name}
                      aria-label={`${addToTextMode ? 'Add' : 'Copy'} ${item.name}`}
                      onClick={() => void handleSelectEmoji(item.char, item.name)}
                      className="flex-1 min-h-[2.5rem] text-2xl flex items-center justify-center cursor-pointer"
                    >
                      {item.char}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setPendingKitItem({
                          kind: 'symbol',
                          label: item.name,
                          value: item.char,
                        })
                      }
                      title={`Add ${item.name} to Kit`}
                      aria-label={`Add ${item.name} to Kit`}
                      className={`min-w-[1.75rem] min-h-[2.25rem] rounded-lg inline-flex items-center justify-center cursor-pointer ${
                        isCopied
                          ? 'text-white hover:bg-white/15'
                          : 'text-[#5a5a54] dark:text-[#a1a19a] hover:text-[#1d4ed8] dark:hover:text-[#60a5fa]'
                      }`}
                    >
                      <BookmarkPlus className="w-3.5 h-3.5" />
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      <KitPickerPopover
        item={pendingKitItem}
        onClose={() => setPendingKitItem(null)}
      />
    </div>
  );
}
