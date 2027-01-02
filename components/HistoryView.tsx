'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  RotateCcw,
  Trash2,
  Copy,
  FileJson,
  Upload,
  Search,
  X,
} from 'lucide-react';
import {
  clearTfGallery,
  clearTfHistory,
  deleteTfGalleryItem,
  deleteTfHistoryItem,
  downloadRecordsJson,
  getGallery,
  importRecordsFromJson,
  loadTfHistory,
  TF_GALLERY_MAX_ITEMS,
  TF_GALLERY_KEY,
  TF_HISTORY_KEY,
  type TextForgeRecord,
} from '@/lib/local-store';
import { useApp } from './AppContext';
import { GlyphSvgPreview } from './GlyphSvgPreview';
import { GlyphTextPreview } from './GlyphTextPreview';

type StoreTab = 'history' | 'gallery';
export type KindFilter = 'all' | 'font' | 'symbol' | 'emoji';

const FILTER_LABELS: Record<KindFilter, string> = {
  all: 'All',
  font: 'Fonts',
  symbol: 'Symbols',
  emoji: 'Emoji',
};

const FILTER_OPTIONS: ReadonlyArray<{ id: KindFilter; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'font', label: 'Fonts' },
  { id: 'symbol', label: 'Symbols' },
  { id: 'emoji', label: 'Emoji' },
];

function isTextRecord(rec: TextForgeRecord): boolean {
  return rec.preset.kind !== 'image' && rec.preset.kind !== 'background';
}

export function HistoryView({
  activeTab = 'gallery',
  onReapply,
}: {
  activeTab?: StoreTab;
  onReapply: (record: TextForgeRecord) => void;
}) {
  const { showToast, storeVersion, notifyStoreChanged } = useApp();
  const importInputRef = useRef<HTMLInputElement | null>(null);
  const [filter, setFilter] = useState<KindFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [confirmClear, setConfirmClear] = useState(false);
  const [galleryItems, setGalleryItems] = useState<TextForgeRecord[]>([]);

  const historyItems = useMemo(() => {
    void storeVersion;
    return loadTfHistory().filter(isTextRecord);
  }, [storeVersion]);

  useEffect(() => {
    let active = true;
    void getGallery().then((items) => {
      if (!active) return;
      const textOnly = items.filter(isTextRecord);
      setGalleryItems(textOnly);
    });
    return () => {
      active = false;
    };
  }, [storeVersion, activeTab]);

  const currentItems = activeTab === 'history' ? historyItems : galleryItems;
  const activeStoreKey =
    activeTab === 'history' ? TF_HISTORY_KEY : TF_GALLERY_KEY;

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return currentItems.filter((item) => {
      if (filter !== 'all' && item.preset.kind !== filter) return false;
      if (!q) return true;
      return `${item.text} ${item.font} ${item.theme} ${item.symbols.join(' ')} ${item.canvas_keywords.join(' ')} ${item.preset.title}`
        .toLowerCase()
        .includes(q);
    });
  }, [currentItems, filter, searchQuery]);

  const handleCopy = async (value: string, label = 'Copied!') => {
    try {
      await navigator.clipboard.writeText(value);
      showToast(label);
    } catch {
      showToast('Copy failed', 'error');
    }
  };

  const handleDelete = (id: string) => {
    if (activeTab === 'history') {
      deleteTfHistoryItem(id);
    } else {
      deleteTfGalleryItem(id);
    }
    notifyStoreChanged();
    showToast(
      activeTab === 'history' ? 'Removed from My History' : 'Removed from Site Gallery',
      'info'
    );
  };

  const handleClear = () => {
    if (activeTab === 'history') {
      clearTfHistory();
      showToast('Cleared history', 'info');
    } else {
      clearTfGallery();
      showToast('Cleared Site Gallery', 'info');
    }
    setConfirmClear(false);
    notifyStoreChanged();
  };

  const handleExportJson = () => {
    downloadRecordsJson(currentItems, activeStoreKey);
    showToast(`Exported ${currentItems.length} saved items`);
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const raw = await file.text();
      const result = importRecordsFromJson(raw, activeStoreKey);
      notifyStoreChanged();
      showToast(
        `Imported ${result.importedCount} ${result.importedCount === 1 ? 'item' : 'items'}${
          result.skippedCount > 0 ? ` (${result.skippedCount} skipped)` : ''
        }`
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not import backup file', 'error');
    }
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div>
        <h1 className="font-display text-2xl md:text-3xl font-bold tracking-tight">
          {activeTab === 'history' ? 'My History' : 'Library'}
        </h1>
        <p className="text-xs text-[#5a5a54] dark:text-[#a1a19a] mt-0.5 font-mono-num">
          {activeTab === 'history'
            ? `${filter !== 'all' ? `${filtered.length} of ` : ''}${historyItems.length} saved`
            : `${filter !== 'all' ? `${filtered.length} of ` : ''}${galleryItems.length} / ${TF_GALLERY_MAX_ITEMS}`}
          {filter !== 'all' ? ` · ${FILTER_LABELS[filter]}` : ''}
        </p>
      </div>

      {/* Inline filter row */}
      <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Library filters">
        {FILTER_OPTIONS.map((opt) => {
          const active = filter === opt.id;
          return (
            <button
              key={opt.id}
              type="button"
              aria-pressed={active}
              onClick={() => setFilter(opt.id)}
              className={`min-h-[2.125rem] px-3 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap cursor-pointer ${
                active
                  ? 'bg-[#111110] dark:bg-[#f4f4f0] text-white dark:text-[#111110] border-[#111110] dark:border-[#f4f4f0]'
                  : 'bg-white dark:bg-[#161614] text-[#5a5a54] dark:text-[#a1a19a] border-[#e4e4df] dark:border-[#2c2c27] hover:text-[#111110] dark:hover:text-[#f4f4f0]'
              }`}
            >
              {opt.label}
            </button>
          );
        })}
      </div>

      {/* Search + Backup + Clear */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative flex-1 min-w-[12.5rem]">
          <Search className="w-4 h-4 text-[#5a5a54] dark:text-[#a1a19a] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <label htmlFor="store-search" className="sr-only">
            Search saved items
          </label>
          <input
            id="store-search"
            type="search"
            autoComplete="off"
            autoCorrect="off"
            autoCapitalize="none"
            spellCheck={false}
            enterKeyHint="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={`Search ${activeTab === 'history' ? 'My History' : 'Library'}...`}
            className="w-full h-10 pl-9 pr-8 rounded-xl border border-[#e4e4df] dark:border-[#2c2c27] bg-white dark:bg-[#161614] text-sm focus:outline-none focus:ring-2 focus:ring-[#1d4ed8]"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label="Clear search"
              className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-[#5a5a54] cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        <input
          ref={importInputRef}
          type="file"
          accept=".json,application/json"
          onChange={(e) => void handleImportFile(e)}
          className="hidden"
          aria-label="Import Glyphink backup"
        />

        <button
          type="button"
          onClick={() => importInputRef.current?.click()}
          className="min-h-[2.5rem] px-3.5 rounded-xl border border-[#e4e4df] dark:border-[#2c2c27] bg-white dark:bg-[#161614] hover:bg-[#f2f2ef] dark:hover:bg-[#1f1f1c] text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
        >
          <Upload className="w-4 h-4 shrink-0 text-[#1d4ed8] dark:text-[#3b82f6]" />
          <span>Import Backup</span>
        </button>

        <button
          type="button"
          onClick={handleExportJson}
          disabled={currentItems.length === 0}
          className="min-h-[2.5rem] px-3.5 rounded-xl border border-[#e4e4df] dark:border-[#2c2c27] bg-white dark:bg-[#161614] hover:bg-[#f2f2ef] dark:hover:bg-[#1f1f1c] disabled:opacity-50 text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
        >
          <FileJson className="w-4 h-4 shrink-0 text-[#1d4ed8] dark:text-[#3b82f6]" />
          <span>Export Backup</span>
        </button>

        {currentItems.length > 0 && !confirmClear && (
          <button
            type="button"
            onClick={() => setConfirmClear(true)}
            className="min-h-[2.5rem] px-3.5 rounded-xl border border-[#e4e4df] dark:border-[#2c2c27] bg-white dark:bg-[#161614] text-xs font-medium text-[#b91c1c] dark:text-[#f87171] hover:bg-[#fef2f2] dark:hover:bg-[#2a1212] whitespace-nowrap cursor-pointer"
          >
            {activeTab === 'history' ? 'Clear History' : 'Clear Gallery'}
          </button>
        )}

        {confirmClear && (
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={handleClear}
              className="min-h-[2.5rem] px-3 rounded-xl bg-[#b91c1c] text-white text-xs font-medium whitespace-nowrap cursor-pointer"
            >
              Confirm Clear
            </button>
            <button
              type="button"
              onClick={() => setConfirmClear(false)}
              className="min-h-[2.5rem] px-2.5 rounded-xl border border-[#e4e4df] dark:border-[#2c2c27] text-xs font-medium cursor-pointer"
            >
              Cancel
            </button>
          </div>
        )}
      </div>

      {/* Empty State */}
      {filtered.length === 0 ? (
        <div className="border border-[#e4e4df] dark:border-[#2c2c27] bg-white dark:bg-[#161614] rounded-2xl p-10 text-center text-sm text-[#5a5a54] dark:text-[#a1a19a]">
          {currentItems.length === 0
            ? activeTab === 'history'
              ? 'No items in My History yet. Copied fonts, symbols, and emoji save automatically on this browser.'
              : `No saved items in Library yet. Your latest ${TF_GALLERY_MAX_ITEMS} unique fonts, symbols, and emoji on this device appear here automatically.`
            : 'No saved items match your current filter.'}
        </div>
      ) : (
        <div
          className={
            activeTab === 'gallery'
              ? 'grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5'
              : 'space-y-3'
          }
        >
          {filtered.map((record) => (
            <article
              key={record.id}
              className="border border-[#e4e4df] dark:border-[#2c2c27] bg-white dark:bg-[#161614] rounded-2xl p-4 flex flex-col justify-between gap-3"
            >
              <div className="space-y-2.5 min-w-0">
                <div className="rounded-xl bg-[#fafafa] dark:bg-[#0e0e0d] border border-[#e4e4df] dark:border-[#2c2c27] px-3.5 py-2.5 text-base md:text-lg break-words flex items-center gap-2.5">
                  {record.preset.svgAsset && (
                    <GlyphSvgPreview
                      svgAsset={record.preset.svgAsset}
                      label={record.preset.title || record.theme}
                      className="w-8 h-8 shrink-0 text-[#111110] dark:text-[#f4f4f0]"
                    />
                  )}
                  <GlyphTextPreview text={record.text} className="min-w-0 break-words" />
                </div>

                <div className="space-y-1 min-w-0">
                  <div className="flex items-center justify-between gap-2 text-xs text-[#5a5a54] dark:text-[#a1a19a]">
                    <span className="font-semibold text-[#111110] dark:text-[#f4f4f0] capitalize truncate">
                      {record.preset.kind} · {record.theme || record.font}
                    </span>
                    <span className="font-mono-num shrink-0">
                      {new Date(record.timestamp).toLocaleDateString(undefined, {
                        month: 'short',
                        day: 'numeric',
                      })}
                    </span>
                  </div>

                  <div className="text-[0.6875rem] text-[#5a5a54] dark:text-[#a1a19a] flex flex-wrap items-center gap-x-2 gap-y-0.5">
                    <span>Font: {record.font}</span>
                    {record.symbols.length > 0 && (
                      <span>Symbols: {record.symbols.slice(0, 4).join(' ')}</span>
                    )}
                  </div>

                  {record.canvas_keywords.length > 0 && (
                    <div className="font-mono text-[0.6875rem] text-[#5a5a54] dark:text-[#a1a19a] truncate">
                      {record.canvas_keywords.join(' · ')}
                    </div>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-1.5 pt-1">
                <button
                  type="button"
                  onClick={() => onReapply(record)}
                  className="min-h-[2.25rem] px-3 rounded-lg bg-[#1d4ed8] hover:bg-[#1e40af] text-white text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Re-apply</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleCopy(record.text || record.symbols.join(' '))}
                  className="min-h-[2.25rem] px-3 rounded-lg bg-[#f2f2ef] dark:bg-[#1f1f1c] text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Copy className="w-3.5 h-3.5" />
                  <span>Copy</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleDelete(record.id)}
                  aria-label={`Delete ${record.preset.title || record.text}`}
                  className="min-w-[2.25rem] min-h-[2.25rem] rounded-lg border border-[#e4e4df] dark:border-[#2c2c27] text-[#b91c1c] dark:text-[#f87171] inline-flex items-center justify-center cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
