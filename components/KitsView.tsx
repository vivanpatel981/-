'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  Bookmark,
  PlusSquare,
  Search,
  X,
  Copy,
  Pin,
  PinOff,
  Pencil,
  Trash2,
  ArrowUp,
  ArrowDown,
  Check,
  Plus,
} from 'lucide-react';
import {
  addItemToKit,
  createKit,
  deleteKit,
  ensureStarterKits,
  loadKits,
  moveKitItem,
  removeItemFromKit,
  renameKit,
  searchKits,
  STARTER_KIT_TEMPLATES,
  togglePinKit,
  GI_KITS_MAX_ITEMS,
  type KitItem,
  type KitItemKind,
} from '@/lib/kits-store';
import { useApp } from './AppContext';
import { GlyphTextPreview } from './GlyphTextPreview';

export type KitsFilter = 'all' | 'pinned' | 'font' | 'symbol' | 'text';

const KIT_FILTER_OPTIONS: ReadonlyArray<{ id: KitsFilter; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'pinned', label: 'Pinned' },
  { id: 'font', label: 'Fonts' },
  { id: 'symbol', label: 'Symbols' },
  { id: 'text', label: 'Text' },
];

export function KitsView({
  createOpen,
  onCreateOpenChange,
  onBrowseStyle,
}: {
  createOpen: boolean;
  onCreateOpenChange: (open: boolean) => void;
  onBrowseStyle: (sub: 'font' | 'symbols') => void;
}) {
  const { showToast, storeVersion, notifyStoreChanged } = useApp();
  const [filter, setFilter] = useState<KitsFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [copiedItemId, setCopiedItemId] = useState<string | null>(null);

  // Create Kit form state
  const [newKitName, setNewKitName] = useState('');
  const [newKitPinned, setNewKitPinned] = useState(false);
  const [starterLabel, setStarterLabel] = useState('');
  const [starterValue, setStarterValue] = useState('');
  const [starterKind, setStarterKind] = useState<KitItemKind>('text');

  // Inline rename / add item state in Kits
  const [editingKitId, setEditingKitId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');
  const [addingToKitId, setAddingToKitId] = useState<string | null>(null);
  const [inlineLabel, setInlineLabel] = useState('');
  const [inlineValue, setInlineValue] = useState('');
  const [inlineKind, setInlineKind] = useState<KitItemKind>('text');

  useEffect(() => {
    const before = loadKits().length;
    const after = ensureStarterKits().length;
    if (before === 0 && after > 0) {
      notifyStoreChanged();
    }
  }, [notifyStoreChanged]);

  const kits = useMemo(() => {
    void storeVersion;
    return loadKits();
  }, [storeVersion]);

  const filteredKits = useMemo(() => {
    const base = searchKits(kits, searchQuery);
    if (filter === 'all') return base;
    if (filter === 'pinned') return base.filter((k) => k.pinned);
    return base.filter((k) => k.items.some((item) => item.kind === filter));
  }, [kits, searchQuery, filter]);

  const handleCopyItem = async (item: KitItem) => {
    try {
      await navigator.clipboard.writeText(item.value);
      setCopiedItemId(item.id);
      showToast(`Copied "${item.label}"!`);
      setTimeout(() => setCopiedItemId((c) => (c === item.id ? null : c)), 1400);
    } catch {
      showToast('Clipboard access blocked', 'error');
    }
  };

  const handlePickStarterTemplate = (tplId: string) => {
    const tpl = STARTER_KIT_TEMPLATES.find((t) => t.id === tplId);
    if (!tpl) return;
    setNewKitName(tpl.name);
    setNewKitPinned(tpl.pinned);
    if (tpl.items[0]) {
      setStarterKind(tpl.items[0].kind);
      setStarterLabel(tpl.items[0].label);
      setStarterValue(tpl.items[0].value);
    }
  };

  const handleCreateKit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = newKitName.trim();
    if (!cleanName) {
      showToast('Enter a Kit name first.', 'error');
      return;
    }
    const initialItems =
      starterValue.trim().length > 0
        ? [
            {
              kind: starterKind,
              label: starterLabel.trim() || starterValue.trim().slice(0, 32),
              value: starterValue.trim(),
            },
          ]
        : [];
    const { kit } = createKit({
      name: cleanName,
      pinned: newKitPinned,
      items: initialItems,
    });
    notifyStoreChanged();
    setNewKitName('');
    setNewKitPinned(false);
    setStarterLabel('');
    setStarterValue('');
    setStarterKind('text');
    onCreateOpenChange(false);
    showToast(`Created Kit "${kit.name}"`);
  };

  const handleStartRename = (kitId: string, currentName: string) => {
    setEditingKitId(kitId);
    setRenameDraft(currentName);
  };

  const handleSaveRename = (kitId: string) => {
    if (!renameDraft.trim()) {
      setEditingKitId(null);
      return;
    }
    renameKit(kitId, renameDraft.trim());
    notifyStoreChanged();
    setEditingKitId(null);
    showToast('Kit renamed');
  };

  const handleAddInlineItem = (e: React.FormEvent, kitId: string) => {
    e.preventDefault();
    if (!inlineValue.trim()) return;
    addItemToKit(kitId, {
      kind: inlineKind,
      label: inlineLabel.trim() || inlineValue.trim().slice(0, 32),
      value: inlineValue.trim(),
    });
    notifyStoreChanged();
    setInlineLabel('');
    setInlineValue('');
    setAddingToKitId(null);
    showToast('Added item to Kit');
  };

  return (
    <div className="space-y-5">
      {/* Header + Search + New Kit Button */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl md:text-3xl font-bold tracking-tight">
            Kits
          </h1>
          <p className="text-xs text-[#5a5a54] dark:text-[#a1a19a] mt-0.5 font-mono-num">
            {filter !== 'all' ? `${filteredKits.length} of ` : ''}
            {kits.length} / {GI_KITS_MAX_ITEMS} kits
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="relative flex-1 sm:w-56">
            <Search className="w-4 h-4 text-[#5a5a54] dark:text-[#a1a19a] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <label htmlFor="kits-search" className="sr-only">
              Search kits and saved snippets
            </label>
            <input
              id="kits-search"
              type="search"
              autoComplete="off"
              autoCorrect="off"
              autoCapitalize="none"
              spellCheck={false}
              enterKeyHint="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search kits or items..."
              className="w-full h-10 pl-9 pr-8 rounded-xl border border-[#e4e4df] dark:border-[#2c2c27] bg-white dark:bg-[#161614] text-sm focus:outline-none focus:ring-2 focus:ring-[#1d4ed8]"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Clear kit search"
                className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-[#5a5a54] cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={() => onCreateOpenChange(!createOpen)}
            className="min-h-[2.5rem] px-3.5 rounded-xl bg-[#1d4ed8] hover:bg-[#1e40af] text-white text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer shrink-0"
          >
            <Plus className="w-4 h-4 shrink-0" />
            <span>New Kit</span>
          </button>
        </div>
      </div>

      {/* Inline filter row */}
      <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Kit filters">
        {KIT_FILTER_OPTIONS.map((opt) => {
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

      {/* Inline Create Kit Panel (toggled via sidebar hover + or New Kit button) */}
      {createOpen && (
        <form
          onSubmit={handleCreateKit}
          className="border border-[#1d4ed8] dark:border-[#3b82f6] bg-white dark:bg-[#161614] rounded-2xl p-4 sm:p-5 space-y-4 max-w-2xl"
        >
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold">Create New Kit</h2>
            <button
              type="button"
              onClick={() => onCreateOpenChange(false)}
              aria-label="Close create kit form"
              className="min-w-[2.125rem] min-h-[2.125rem] rounded-lg hover:bg-[#f2f2ef] dark:hover:bg-[#1f1f1c] inline-flex items-center justify-center cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-xs text-[#5a5a54] dark:text-[#a1a19a]">Templates:</span>
            {STARTER_KIT_TEMPLATES.map((tpl) => (
              <button
                key={tpl.id}
                type="button"
                onClick={() => handlePickStarterTemplate(tpl.id)}
                className="min-h-[1.875rem] px-2.5 rounded-lg border border-[#e4e4df] dark:border-[#2c2c27] bg-[#fafafa] dark:bg-[#0e0e0d] hover:border-[#1d4ed8] text-xs font-medium cursor-pointer"
              >
                {tpl.name}
              </button>
            ))}
          </div>

          <div className="space-y-2">
            <label htmlFor="create-kit-name" className="block text-xs font-semibold">
              Kit name
            </label>
            <input
              id="create-kit-name"
              type="text"
              autoFocus
              value={newKitName}
              maxLength={64}
              onChange={(e) => setNewKitName(e.target.value)}
              placeholder="e.g. Daily Bio, Reel Titles, Gaming Symbols..."
              className="w-full h-10 px-3 rounded-xl border border-[#e4e4df] dark:border-[#2c2c27] bg-[#fafafa] dark:bg-[#0e0e0d] text-sm focus:outline-none focus:ring-2 focus:ring-[#1d4ed8]"
            />
          </div>

          <div className="pt-2 border-t border-[#e4e4df] dark:border-[#2c2c27] space-y-2.5">
            <input
              type="text"
              value={starterLabel}
              maxLength={80}
              onChange={(e) => setStarterLabel(e.target.value)}
              placeholder="Starter item label (optional)"
              aria-label="Starter item label"
              className="w-full h-10 px-3 rounded-xl border border-[#e4e4df] dark:border-[#2c2c27] bg-[#fafafa] dark:bg-[#0e0e0d] text-sm focus:outline-none focus:ring-2 focus:ring-[#1d4ed8]"
            />

            <textarea
              value={starterValue}
              maxLength={1000}
              rows={2}
              onChange={(e) => setStarterValue(e.target.value)}
              placeholder="Starter styled text, symbols, or bio snippet (optional)..."
              aria-label="Starter item content"
              className="w-full p-3 rounded-xl border border-[#e4e4df] dark:border-[#2c2c27] bg-[#fafafa] dark:bg-[#0e0e0d] text-sm focus:outline-none focus:ring-2 focus:ring-[#1d4ed8]"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <button
              type="button"
              onClick={() => setNewKitPinned((v) => !v)}
              aria-pressed={newKitPinned}
              className={`min-h-[2.5rem] px-3.5 rounded-xl border text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer ${
                newKitPinned
                  ? 'bg-[#eff6ff] dark:bg-[#172033] text-[#1d4ed8] dark:text-[#60a5fa] border-[#1d4ed8]'
                  : 'bg-[#fafafa] dark:bg-[#0e0e0d] border-[#e4e4df] dark:border-[#2c2c27]'
              }`}
            >
              <Pin className="w-3.5 h-3.5 shrink-0" />
              <span>{newKitPinned ? 'Pinned to top' : 'Pin to top'}</span>
            </button>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => onCreateOpenChange(false)}
                className="min-h-[2.5rem] px-3.5 rounded-xl border border-[#e4e4df] dark:border-[#2c2c27] text-xs font-medium cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="min-h-[2.5rem] px-4 rounded-xl bg-[#1d4ed8] hover:bg-[#1e40af] text-white text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
              >
                <PlusSquare className="w-4 h-4 shrink-0" />
                <span>Create Kit</span>
              </button>
            </div>
          </div>
        </form>
      )}

      {filteredKits.length === 0 ? (
        <div className="border border-dashed border-[#c8c8c0] dark:border-[#3f3f38] bg-white dark:bg-[#161614] rounded-2xl p-8 text-center space-y-4">
          <div className="w-12 h-12 mx-auto rounded-xl bg-[#f2f2ef] dark:bg-[#1f1f1c] flex items-center justify-center">
            <Bookmark className="w-6 h-6 text-[#1d4ed8] dark:text-[#60a5fa]" />
          </div>
          <div className="space-y-1">
            <h2 className="font-display text-lg font-bold">
              {kits.length === 0 ? 'No saved Kits yet' : 'No matching Kits'}
            </h2>
            <p className="text-xs text-[#5a5a54] dark:text-[#a1a19a] max-w-sm mx-auto">
              {kits.length === 0
                ? 'Save daily fonts or symbols directly from Style using "Add to Kit", or create a Kit above.'
                : 'Try another search keyword or filter.'}
            </p>
          </div>
          {kits.length === 0 && (
            <div className="flex flex-wrap items-center justify-center gap-2">
              <button
                type="button"
                onClick={() => onBrowseStyle('font')}
                className="min-h-[2.75rem] px-4 rounded-xl bg-[#1d4ed8] hover:bg-[#1e40af] text-white text-xs font-medium cursor-pointer"
              >
                Browse Fonts
              </button>
              <button
                type="button"
                onClick={() => onBrowseStyle('symbols')}
                className="min-h-[2.75rem] px-4 rounded-xl border border-[#e4e4df] dark:border-[#2c2c27] bg-[#fafafa] dark:bg-[#0e0e0d] text-xs font-medium cursor-pointer"
              >
                Browse Symbols
              </button>
            </div>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
          {filteredKits.map((kit) => {
            const isRenaming = editingKitId === kit.id;
            const isAdding = addingToKitId === kit.id;
            return (
              <section
                key={kit.id}
                className={`border rounded-2xl p-4 space-y-3 bg-white dark:bg-[#161614] ${
                  kit.pinned
                    ? 'border-[#1d4ed8] dark:border-[#3b82f6]'
                    : 'border-[#e4e4df] dark:border-[#2c2c27]'
                }`}
              >
                {/* Kit Header */}
                <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#e4e4df] dark:border-[#2c2c27]">
                  {isRenaming ? (
                    <div className="flex items-center gap-1.5 flex-1 min-w-0">
                      <input
                        type="text"
                        value={renameDraft}
                        maxLength={64}
                        onChange={(e) => setRenameDraft(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') handleSaveRename(kit.id);
                          if (e.key === 'Escape') setEditingKitId(null);
                        }}
                        aria-label="Rename Kit"
                        className="flex-1 min-w-0 h-9 px-2.5 rounded-lg border border-[#1d4ed8] bg-[#fafafa] dark:bg-[#0e0e0d] text-sm focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => handleSaveRename(kit.id)}
                        className="min-w-[2.25rem] min-h-[2.25rem] rounded-lg bg-[#1d4ed8] text-white inline-flex items-center justify-center cursor-pointer"
                        aria-label="Save kit name"
                      >
                        <Check className="w-4 h-4" />
                      </button>
                    </div>
                  ) : (
                    <div className="flex items-center gap-2 min-w-0">
                      {kit.pinned && (
                        <Pin className="w-3.5 h-3.5 text-[#1d4ed8] dark:text-[#60a5fa] shrink-0" />
                      )}
                      <h2 className="font-display text-base font-bold truncate">{kit.name}</h2>
                      <span className="text-xs font-mono-num text-[#5a5a54] dark:text-[#a1a19a] shrink-0">
                        ({kit.items.length})
                      </span>
                    </div>
                  )}

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        setAddingToKitId((curr) => (curr === kit.id ? null : kit.id));
                        setInlineLabel('');
                        setInlineValue('');
                      }}
                      title="Add item to Kit"
                      aria-label={`Add item to ${kit.name}`}
                      className="min-w-[2.25rem] min-h-[2.25rem] rounded-lg border border-[#e4e4df] dark:border-[#2c2c27] hover:bg-[#f2f2ef] dark:hover:bg-[#1f1f1c] inline-flex items-center justify-center cursor-pointer"
                    >
                      <Plus className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        togglePinKit(kit.id);
                        notifyStoreChanged();
                        showToast(kit.pinned ? 'Unpinned Kit' : 'Pinned Kit to top', 'info');
                      }}
                      title={kit.pinned ? 'Unpin Kit' : 'Pin Kit'}
                      aria-label={kit.pinned ? `Unpin ${kit.name}` : `Pin ${kit.name}`}
                      aria-pressed={kit.pinned}
                      className={`min-w-[2.25rem] min-h-[2.25rem] rounded-lg border inline-flex items-center justify-center cursor-pointer ${
                        kit.pinned
                          ? 'bg-[#eff6ff] dark:bg-[#172033] border-[#1d4ed8] text-[#1d4ed8] dark:text-[#60a5fa]'
                          : 'border-[#e4e4df] dark:border-[#2c2c27] hover:bg-[#f2f2ef] dark:hover:bg-[#1f1f1c]'
                      }`}
                    >
                      {kit.pinned ? <PinOff className="w-3.5 h-3.5" /> : <Pin className="w-3.5 h-3.5" />}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleStartRename(kit.id, kit.name)}
                      title="Rename Kit"
                      aria-label={`Rename ${kit.name}`}
                      className="min-w-[2.25rem] min-h-[2.25rem] rounded-lg border border-[#e4e4df] dark:border-[#2c2c27] hover:bg-[#f2f2ef] dark:hover:bg-[#1f1f1c] inline-flex items-center justify-center cursor-pointer"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        deleteKit(kit.id);
                        notifyStoreChanged();
                        showToast(`Deleted "${kit.name}"`, 'info');
                      }}
                      title="Delete Kit"
                      aria-label={`Delete ${kit.name}`}
                      className="min-w-[2.25rem] min-h-[2.25rem] rounded-lg border border-[#e4e4df] dark:border-[#2c2c27] text-[#b91c1c] dark:text-[#f87171] hover:bg-[#fef2f2] dark:hover:bg-[#2a1212] inline-flex items-center justify-center cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {/* Inline Add Item Form */}
                {isAdding && (
                  <form
                    onSubmit={(e) => handleAddInlineItem(e, kit.id)}
                    className="p-3 rounded-xl bg-[#fafafa] dark:bg-[#0e0e0d] border border-[#e4e4df] dark:border-[#2c2c27] space-y-2"
                  >
                    <div className="flex gap-1.5">
                      {(['text', 'symbol', 'font'] as const).map((k) => (
                        <button
                          key={k}
                          type="button"
                          onClick={() => setInlineKind(k)}
                          className={`min-h-[2rem] px-2.5 rounded-lg border text-[0.6875rem] font-medium capitalize cursor-pointer ${
                            inlineKind === k
                              ? 'bg-[#111110] dark:bg-[#f4f4f0] text-white dark:text-[#111110] border-[#111110]'
                              : 'bg-white dark:bg-[#161614] border-[#e4e4df] dark:border-[#2c2c27]'
                          }`}
                        >
                          {k}
                        </button>
                      ))}
                    </div>
                    <input
                      type="text"
                      value={inlineLabel}
                      maxLength={80}
                      onChange={(e) => setInlineLabel(e.target.value)}
                      placeholder="Label (optional)"
                      className="w-full h-9 px-2.5 rounded-lg border border-[#e4e4df] dark:border-[#2c2c27] bg-white dark:bg-[#161614] text-xs focus:outline-none focus:ring-2 focus:ring-[#1d4ed8]"
                    />
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={inlineValue}
                        maxLength={500}
                        onChange={(e) => setInlineValue(e.target.value)}
                        placeholder="Text, Unicode style, or symbols..."
                        className="flex-1 min-w-0 h-9 px-2.5 rounded-lg border border-[#e4e4df] dark:border-[#2c2c27] bg-white dark:bg-[#161614] text-xs focus:outline-none focus:ring-2 focus:ring-[#1d4ed8]"
                      />
                      <button
                        type="submit"
                        disabled={!inlineValue.trim()}
                        className="min-h-[2.25rem] px-3 rounded-lg bg-[#1d4ed8] disabled:opacity-50 text-white text-xs font-medium cursor-pointer"
                      >
                        Add
                      </button>
                    </div>
                  </form>
                )}

                {/* Items List */}
                {kit.items.length === 0 ? (
                  <p className="text-xs text-[#5a5a54] dark:text-[#a1a19a] py-2">
                    Empty kit — add items above or tap &ldquo;Save to Kit&rdquo; on any Font or Symbol card.
                  </p>
                ) : (
                  <ul className="space-y-2">
                    {kit.items.map((item, idx) => {
                      const isCopied = copiedItemId === item.id;
                      return (
                        <li
                          key={item.id}
                          className="rounded-xl border border-[#e4e4df] dark:border-[#2c2c27] bg-[#fafafa] dark:bg-[#0e0e0d] p-3 space-y-2"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0 flex-1">
                              <div className="text-[0.6875rem] text-[#5a5a54] dark:text-[#a1a19a] capitalize">
                                {item.kind} · {item.label}
                              </div>
                              <div className="text-sm md:text-base break-words whitespace-pre-wrap mt-0.5">
                                <GlyphTextPreview text={item.value} />
                              </div>
                            </div>
                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                disabled={idx === 0}
                                onClick={() => {
                                  moveKitItem(kit.id, item.id, 'up');
                                  notifyStoreChanged();
                                }}
                                aria-label={`Move ${item.label} up`}
                                className="min-w-[2rem] min-h-[2rem] rounded-lg border border-[#e4e4df] dark:border-[#2c2c27] bg-white dark:bg-[#161614] disabled:opacity-30 inline-flex items-center justify-center cursor-pointer"
                              >
                                <ArrowUp className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                disabled={idx === kit.items.length - 1}
                                onClick={() => {
                                  moveKitItem(kit.id, item.id, 'down');
                                  notifyStoreChanged();
                                }}
                                aria-label={`Move ${item.label} down`}
                                className="min-w-[2rem] min-h-[2rem] rounded-lg border border-[#e4e4df] dark:border-[#2c2c27] bg-white dark:bg-[#161614] disabled:opacity-30 inline-flex items-center justify-center cursor-pointer"
                              >
                                <ArrowDown className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  removeItemFromKit(kit.id, item.id);
                                  notifyStoreChanged();
                                  showToast('Removed item', 'info');
                                }}
                                aria-label={`Remove ${item.label}`}
                                className="min-w-[2rem] min-h-[2rem] rounded-lg border border-[#e4e4df] dark:border-[#2c2c27] bg-white dark:bg-[#161614] text-[#b91c1c] dark:text-[#f87171] inline-flex items-center justify-center cursor-pointer"
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => void handleCopyItem(item)}
                              className={`min-h-[2.25rem] px-3 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                                isCopied
                                  ? 'bg-[#1d4ed8] text-white'
                                  : 'bg-[#111110] dark:bg-[#f4f4f0] text-white dark:text-[#111110]'
                              }`}
                            >
                              {isCopied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                              <span>{isCopied ? 'Copied!' : 'Copy'}</span>
                            </button>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}
