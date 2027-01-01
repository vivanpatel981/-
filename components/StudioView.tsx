'use client';

import React, { useMemo, useState } from 'react';
import {
  Camera,
  Copy,
  PenTool,
  Plus,
  Sparkles,
} from 'lucide-react';
import {
  applyFontStyle,
  type FontStyleDefinition,
} from '@/lib/font-transforms';
import { saveToLocalStore } from '@/lib/local-store';
import { cacheFontRecord } from '@/lib/offline-db';
import type { SymbolItem } from '@/lib/symbols-data';
import { useApp } from './AppContext';
import { CameraXView } from './CameraXView';
import { DrawPadPanel } from './DrawPadPanel';
import { KitPickerPopover, type PendingKitItem } from './KitPickerPopover';

type StudioMode = 'custom-style' | 'draw-pad' | 'camerax';

const COMBINER_OPTIONS: ReadonlyArray<{ id: string; label: string; value: string }> = [
  { id: 'none', label: 'None', value: '' },
  { id: 'underline', label: 'Underline', value: '\u0332' },
  { id: 'double', label: 'Double', value: '\u0333' },
  { id: 'strike', label: 'Strike', value: '\u0336' },
  { id: 'wavy', label: 'Wavy', value: '\u0330' },
];

const CUSTOM_BASE_OPTIONS: ReadonlyArray<{ id: string; label: string }> = [
  { id: 'plain', label: 'Normal' },
  { id: 'bold', label: 'Bold Serif' },
  { id: 'sansBold', label: 'Bold Sans' },
  { id: 'italic', label: 'Italic' },
  { id: 'sansItalic', label: 'Clean Italic' },
  { id: 'script', label: 'Cursive' },
  { id: 'boldScript', label: 'Bold Cursive' },
  { id: 'gothic', label: 'Gothic' },
  { id: 'boldGothic', label: 'Bold Gothic' },
  { id: 'doubleStruck', label: 'Double-Struck' },
  { id: 'monospace', label: 'Monospace' },
  { id: 'smallCaps', label: 'Small Caps' },
  { id: 'tinyCaps', label: 'Tiny Caps' },
  { id: 'vaporwave', label: 'Vaporwave' },
  { id: 'bubble', label: 'Bubble' },
  { id: 'squared', label: 'Square' },
  { id: 'parenthesized', label: 'Parenthesized' },
  { id: 'aestheticSoft', label: 'Soft Aesthetic' },
  { id: 'asianClan', label: 'Clan Katakana' },
  { id: 'elderRune', label: 'Elder Futhark' },
  { id: 'fancyCurl', label: 'Fancy Curl' },
  { id: 'runic', label: 'Mystic Runes' },
  { id: 'glitchLight', label: 'Glitch' },
];

const SEPARATOR_OPTIONS: ReadonlyArray<{ id: string; label: string; value: string }> = [
  { id: 'none', label: 'Tight', value: '' },
  { id: 'space', label: 'Spaced', value: ' ' },
  { id: 'dot', label: 'Dot ·', value: '·' },
  { id: 'dash', label: 'Dash -', value: '-' },
];

const STUDIO_TABS: ReadonlyArray<{
  id: StudioMode;
  label: string;
  Icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'custom-style', label: 'Custom', Icon: Sparkles },
  { id: 'draw-pad', label: 'Draw Pad', Icon: PenTool },
  { id: 'camerax', label: 'CameraX', Icon: Camera },
];

export function StudioView({
  text,
  onCustomFontCreated,
  onCustomSymbolCreated,
}: {
  text: string;
  onTextChange?: (next: string) => void;
  communityFonts?: FontStyleDefinition[];
  onCustomFontCreated: (font: FontStyleDefinition) => void;
  onCustomSymbolCreated: (symbol: SymbolItem) => void;
}) {
  const { showToast, notifyStoreChanged } = useApp();
  const [mode, setMode] = useState<StudioMode>('custom-style');
  const [pendingKitItem, setPendingKitItem] = useState<PendingKitItem | null>(null);

  // Custom Style Maker state
  const [customName, setCustomName] = useState<string>('');
  const [customBaseId, setCustomBaseId] = useState<string>('boldScript');
  const [customSep, setCustomSep] = useState<string>('');
  const [customCombiner, setCustomCombiner] = useState<string>('');
  const [makerPrefix, setMakerPrefix] = useState<string>('✦ ');
  const [makerSuffix, setMakerSuffix] = useState<string>(' ✦');

  const sampleInput = text.trim() ? text : 'Glyphink Studio';

  const customMakerPreview = useMemo(
    () =>
      applyFontStyle(sampleInput, {
        baseStyleId: customBaseId,
        prefix: makerPrefix,
        suffix: makerSuffix,
        separator: customSep,
        combiner: customCombiner,
      }),
    [sampleInput, customBaseId, makerPrefix, makerSuffix, customSep, customCombiner]
  );

  const handleCopyText = async (value: string, label: string) => {
    try {
      await navigator.clipboard.writeText(value);
      showToast(`Copied ${label}!`);
    } catch {
      showToast('Clipboard access blocked', 'error');
    }
  };

  const handleSaveCustomStyle = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName =
      customName.trim() ||
      `${CUSTOM_BASE_OPTIONS.find((b) => b.id === customBaseId)?.label || 'Custom'} Mix`;
    const newId = `custom_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const newFont: FontStyleDefinition = {
      id: newId,
      contentHash: newId,
      name: cleanName,
      category: 'Saved & Custom',
      tags: `custom ${cleanName.toLowerCase()} ${customBaseId}`,
      baseStyleId: customBaseId,
      prefix: makerPrefix,
      suffix: makerSuffix,
      separator: customSep,
      combiner: customCombiner,
      isCommunity: true,
      source: 'custom',
    };

    saveToLocalStore({
      id: newId,
      text: customMakerPreview,
      font: cleanName,
      symbols: [makerPrefix.trim(), makerSuffix.trim()].filter(Boolean),
      theme: 'Custom Font',
      canvas_keywords: ['custom', 'studio', cleanName.toLowerCase()],
      preset: {
        kind: 'font',
        title: cleanName,
        text: sampleInput,
        font: cleanName,
        symbols: [makerPrefix.trim(), makerSuffix.trim()].filter(Boolean),
        theme: 'Custom Font',
        canvas_keywords: ['custom', cleanName.toLowerCase()],
        fontSpec: {
          name: cleanName,
          category: 'Saved & Custom',
          baseStyleId: customBaseId,
          prefix: makerPrefix,
          suffix: makerSuffix,
          separator: customSep,
          combiner: customCombiner,
        },
        source: 'editor',
      },
    });

    try {
      await cacheFontRecord({
        id: newId,
        kind: 'unicode-style',
        name: cleanName,
        category: 'Saved & Custom',
        styleDef: newFont,
        savedAtMs: Date.now(),
      });
    } catch {
      // ignore IndexedDB errors
    }

    onCustomFontCreated(newFont);
    notifyStoreChanged();
    setCustomName('');
    showToast(`Saved "${cleanName}" to Style & Library`);
  };

  return (
    <div
      data-testid="studio-workspace"
      className="h-[calc(var(--vvh,100dvh)-64px)] md:h-[calc(100dvh-2.25rem)] flex flex-col gap-1.5 sm:gap-2 overflow-hidden"
    >
      {/* Compact Header + 3-Mode Switcher (fits 1-screen mobile without scroll) */}
      <div className="shrink-0 flex flex-col sm:flex-row sm:items-center justify-between gap-1.5">
        <div className="flex items-center justify-between gap-2 px-0.5">
          <h1 className="font-display text-base sm:text-xl font-bold tracking-tight whitespace-nowrap">
            Studio
          </h1>
        </div>

        <div
          className="grid grid-cols-3 sm:inline-flex gap-1 rounded-xl border border-[#e4e4df] dark:border-[#2c2c27] bg-white dark:bg-[#161614] p-1"
          role="tablist"
          aria-label="Studio tools"
        >
          {STUDIO_TABS.map(({ id, label, Icon }) => {
            const active = mode === id;
            return (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setMode(id)}
                className={`h-8 px-2 sm:px-3.5 rounded-lg text-xs font-medium inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors ${
                  active
                    ? 'bg-[#1d4ed8] text-white'
                    : 'text-[#5a5a54] dark:text-[#a1a19a] hover:text-[#111110] dark:hover:text-[#f4f4f0]'
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">{label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Mode 1: Custom Style Maker (Zero-scroll mobile layout) */}
      {mode === 'custom-style' && (
        <form
          onSubmit={(e) => void handleSaveCustomStyle(e)}
          className="flex-1 min-h-0 flex flex-col lg:grid lg:grid-cols-12 gap-1.5 sm:gap-3 overflow-hidden"
        >
          <div className="shrink-0 lg:col-span-7 rounded-2xl border border-[#e4e4df] dark:border-[#2c2c27] bg-white dark:bg-[#161614] p-2.5 sm:p-4 space-y-2.5">
            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-1">
                <label htmlFor="custom-style-name" className="block text-[11px] font-semibold">
                  Style Name
                </label>
                <input
                  id="custom-style-name"
                  type="text"
                  value={customName}
                  maxLength={48}
                  onChange={(e) => setCustomName(e.target.value)}
                  placeholder="Royal Gold..."
                  className="w-full h-9 px-2.5 rounded-lg border border-[#e4e4df] dark:border-[#2c2c27] bg-[#fafafa] dark:bg-[#0e0e0d] text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-[#1d4ed8]"
                />
              </div>

              <div className="space-y-1">
                <label htmlFor="custom-base-alphabet" className="block text-[11px] font-semibold">
                  Base Alphabet
                </label>
                <select
                  id="custom-base-alphabet"
                  value={customBaseId}
                  onChange={(e) => setCustomBaseId(e.target.value)}
                  className="w-full h-9 px-2 rounded-lg border border-[#e4e4df] dark:border-[#2c2c27] bg-[#fafafa] dark:bg-[#0e0e0d] text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-[#1d4ed8]"
                >
                  {CUSTOM_BASE_OPTIONS.map((opt) => (
                    <option key={opt.id} value={opt.id}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-1">
                <label htmlFor="maker-prefix" className="block text-[11px] font-semibold">
                  Prefix
                </label>
                <input
                  id="maker-prefix"
                  type="text"
                  value={makerPrefix}
                  maxLength={24}
                  onChange={(e) => setMakerPrefix(e.target.value)}
                  placeholder="✦ "
                  className="font-glyph-preview w-full h-9 px-2.5 rounded-lg border border-[#e4e4df] dark:border-[#2c2c27] bg-[#fafafa] dark:bg-[#0e0e0d] text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-[#1d4ed8]"
                />
              </div>

              <div className="space-y-1">
                <label htmlFor="maker-suffix" className="block text-[11px] font-semibold">
                  Suffix
                </label>
                <input
                  id="maker-suffix"
                  type="text"
                  value={makerSuffix}
                  maxLength={24}
                  onChange={(e) => setMakerSuffix(e.target.value)}
                  placeholder=" ✦"
                  className="font-glyph-preview w-full h-9 px-2.5 rounded-lg border border-[#e4e4df] dark:border-[#2c2c27] bg-[#fafafa] dark:bg-[#0e0e0d] text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-[#1d4ed8]"
                />
              </div>
            </div>

            <div className="space-y-1">
              <span className="block text-[11px] font-semibold">Spacing</span>
              <div className="flex flex-wrap gap-1">
                {SEPARATOR_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    aria-pressed={customSep === opt.value}
                    onClick={() => setCustomSep(opt.value)}
                    className={`h-7 sm:h-8 px-2.5 rounded-lg border text-[11px] font-medium cursor-pointer ${
                      customSep === opt.value
                        ? 'bg-[#111110] dark:bg-[#f4f4f0] text-white dark:text-[#111110] border-[#111110]'
                        : 'bg-[#fafafa] dark:bg-[#0e0e0d] border-[#e4e4df] dark:border-[#2c2c27]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1">
              <span className="block text-[11px] font-semibold">Accent</span>
              <div className="flex flex-wrap gap-1">
                {COMBINER_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    aria-pressed={customCombiner === opt.value}
                    onClick={() => setCustomCombiner(opt.value)}
                    className={`h-7 sm:h-8 px-2.5 rounded-lg border text-[11px] font-medium cursor-pointer ${
                      customCombiner === opt.value
                        ? 'bg-[#111110] dark:bg-[#f4f4f0] text-white dark:text-[#111110] border-[#111110]'
                        : 'bg-[#fafafa] dark:bg-[#0e0e0d] border-[#e4e4df] dark:border-[#2c2c27]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="flex-1 min-h-[110px] lg:col-span-5 rounded-2xl border border-[#e4e4df] dark:border-[#2c2c27] bg-white dark:bg-[#161614] p-2.5 sm:p-4 flex flex-col justify-between gap-2 overflow-hidden">
            <div className="shrink-0 text-[11px] text-[#5a5a54] dark:text-[#a1a19a]">
              Custom Style Preview
            </div>

            <div className="font-glyph-preview flex-1 min-h-0 overflow-y-auto rounded-xl border border-[#e4e4df] dark:border-[#2c2c27] bg-[#fafafa] dark:bg-[#0e0e0d] p-3 text-lg sm:text-xl break-words flex items-center">
              {customMakerPreview}
            </div>

            <div className="shrink-0 flex items-center gap-2">
              <button
                type="submit"
                className="flex-1 h-9 px-3 rounded-xl bg-[#1d4ed8] hover:bg-[#1e40af] text-white text-xs font-medium inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Save Custom Style</span>
              </button>

              <button
                type="button"
                onClick={() => void handleCopyText(customMakerPreview, 'custom style')}
                className="h-9 px-3 rounded-xl border border-[#e4e4df] dark:border-[#2c2c27] hover:bg-[#f2f2ef] dark:hover:bg-[#1f1f1c] text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
              >
                <Copy className="w-3.5 h-3.5" />
                <span>Copy</span>
              </button>
            </div>
          </div>
        </form>
      )}

      {/* Mode 2: Draw Pad (Sketch -> Save as Symbol or Font) */}
      {mode === 'draw-pad' && (
        <DrawPadPanel
          sampleText={sampleInput}
          onCustomFontCreated={onCustomFontCreated}
          onCustomSymbolCreated={onCustomSymbolCreated}
          onOpenKitPicker={setPendingKitItem}
        />
      )}

      {/* Mode 3: CameraX (Under Studio -> Scan & Save as Symbol or Font) */}
      {mode === 'camerax' && (
        <CameraXView
          text={text}
          onCustomFontCreated={onCustomFontCreated}
          onCustomSymbolCreated={onCustomSymbolCreated}
          onOpenKitPicker={setPendingKitItem}
          onSwitchToDrawPad={() => setMode('draw-pad')}
        />
      )}

      <KitPickerPopover
        item={pendingKitItem}
        onClose={() => setPendingKitItem(null)}
      />
    </div>
  );
}
