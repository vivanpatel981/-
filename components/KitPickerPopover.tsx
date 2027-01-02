'use client';

import React, { useEffect, useState } from 'react';
import { BookmarkPlus, Check, Plus, X, Pin } from 'lucide-react';
import {
  addItemToKit,
  createKit,
  loadKits,
  type GlyphinkKit,
  type KitItemKind,
  type KitFontStyleMeta,
} from '@/lib/kits-store';
import { useApp } from './AppContext';
import { GlyphTextPreview } from './GlyphTextPreview';

export interface PendingKitItem {
  kind: KitItemKind;
  label: string;
  value: string;
  fontStyleId?: string;
  fontFamily?: string;
  styleMeta?: KitFontStyleMeta;
}

export function KitPickerPopover({
  item,
  onClose,
}: {
  item: PendingKitItem | null;
  onClose: () => void;
}) {
  const { showToast, notifyStoreChanged } = useApp();
  const [kits, setKits] = useState<GlyphinkKit[]>([]);
  const [newKitName, setNewKitName] = useState('');

  useEffect(() => {
    if (!item) return;
    queueMicrotask(() => {
      setKits(loadKits());
      setNewKitName('');
    });
  }, [item]);

  useEffect(() => {
    if (!item) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [item, onClose]);

  if (!item) return null;

  const handleAddToExisting = (kit: GlyphinkKit) => {
    addItemToKit(kit.id, {
      kind: item.kind,
      label: item.label,
      value: item.value,
      fontStyleId: item.fontStyleId,
      fontFamily: item.fontFamily,
      styleMeta: item.styleMeta,
    });
    notifyStoreChanged();
    showToast(`Added "${item.label}" to ${kit.name}`);
    onClose();
  };

  const handleCreateAndAdd = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = newKitName.trim() || 'Daily Kit';
    const { kit } = createKit({
      name: clean,
      items: [
        {
          kind: item.kind,
          label: item.label,
          value: item.value,
          fontStyleId: item.fontStyleId,
          fontFamily: item.fontFamily,
          styleMeta: item.styleMeta,
        },
      ],
    });
    notifyStoreChanged();
    showToast(`Created "${kit.name}" & added item`);
    onClose();
  };

  return (
    <div className="fixed top-[var(--vv-offset-top,0px)] left-0 right-0 h-[var(--vvh,100dvh)] z-50 flex items-end sm:items-center justify-center p-0 sm:p-4">
      <button
        type="button"
        aria-label="Close kit picker"
        onClick={onClose}
        className="fixed top-[var(--vv-offset-top,0px)] left-0 right-0 h-[var(--vvh,100dvh)] bg-black/45 cursor-pointer"
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Add item to Kit"
        className="relative z-10 w-full sm:max-w-md rounded-t-2xl sm:rounded-2xl border border-[#e4e4df] dark:border-[#2c2c27] bg-white dark:bg-[#161614] p-4 sm:p-5 space-y-4"
      >
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <h2 className="font-display text-base font-bold flex items-center gap-1.5">
              <BookmarkPlus className="w-4 h-4 text-[#1d4ed8] dark:text-[#60a5fa] shrink-0" />
              <span>Save to Kit</span>
            </h2>
            <p className="text-xs text-[#5a5a54] dark:text-[#a1a19a] truncate mt-0.5">
              {item.label}: <GlyphTextPreview text={item.value} />
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Save to Kit"
            className="min-w-[2.25rem] min-h-[2.25rem] rounded-lg flex items-center justify-center text-[#5a5a54] hover:bg-[#f2f2ef] dark:hover:bg-[#1f1f1c] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {kits.length > 0 && (
          <div className="space-y-1.5">
            <span className="block text-xs font-medium text-[#5a5a54] dark:text-[#a1a19a]">
              Tap an existing Kit
            </span>
            <div className="max-h-48 overflow-y-auto space-y-1.5 pr-0.5">
              {kits.map((kit) => (
                <button
                  key={kit.id}
                  type="button"
                  onClick={() => handleAddToExisting(kit)}
                  className="w-full min-h-[2.75rem] px-3 rounded-xl border border-[#e4e4df] dark:border-[#2c2c27] bg-[#fafafa] dark:bg-[#0e0e0d] hover:border-[#1d4ed8] flex items-center justify-between gap-2 text-left cursor-pointer transition-colors"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    {kit.pinned && (
                      <Pin className="w-3.5 h-3.5 text-[#1d4ed8] dark:text-[#60a5fa] shrink-0" />
                    )}
                    <span className="text-sm font-medium truncate">{kit.name}</span>
                  </div>
                  <span className="text-xs text-[#5a5a54] dark:text-[#a1a19a] font-mono-num shrink-0 inline-flex items-center gap-1">
                    {kit.items.length}
                    <Check className="w-3.5 h-3.5 text-[#1d4ed8] dark:text-[#60a5fa]" />
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}

        <form onSubmit={handleCreateAndAdd} className="space-y-2 pt-2 border-t border-[#e4e4df] dark:border-[#2c2c27]">
          <label
            htmlFor="quick-new-kit-name"
            className="block text-xs font-medium text-[#5a5a54] dark:text-[#a1a19a]"
          >
            Or create a new Kit
          </label>
          <div className="flex gap-2">
            <input
              id="quick-new-kit-name"
              type="text"
              value={newKitName}
              maxLength={64}
              onChange={(e) => setNewKitName(e.target.value)}
              placeholder="e.g. Daily Bio, Reel Titles..."
              className="flex-1 min-w-0 h-11 px-3 rounded-xl border border-[#e4e4df] dark:border-[#2c2c27] bg-[#fafafa] dark:bg-[#0e0e0d] text-sm focus:outline-none focus:ring-2 focus:ring-[#1d4ed8]"
            />
            <button
              type="submit"
              className="min-h-[2.75rem] px-4 rounded-xl bg-[#1d4ed8] hover:bg-[#1e40af] text-white text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
            >
              <Plus className="w-4 h-4 shrink-0" />
              <span>Create &amp; Add</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
