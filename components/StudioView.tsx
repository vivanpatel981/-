'use client';

import React, { useMemo, useState } from 'react';
import { Copy, Plus, Search } from 'lucide-react';
import {
  applyFontStyle,
  type FontStyleDefinition,
} from '@/lib/font-transforms';
import {
  PREFIX_CATEGORIES,
  PREFIX_PRESETS,
  type PrefixCategory,
  type PrefixPreset,
} from '@/lib/editor-utils';
import { saveToLocalStore } from '@/lib/local-store';
import { cacheFontRecord } from '@/lib/offline-db';
import { useApp } from './AppContext';
import { GlyphTextPreview } from './GlyphTextPreview';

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

export function StudioView({
  text,
  onCustomFontCreated,
}: {
  text: string;
  onCustomFontCreated: (font: FontStyleDefinition) => void;
}) {
  const { showToast, notifyStoreChanged } = useApp();

  const [customName, setCustomName] = useState<string>('');
  const [customBaseId, setCustomBaseId] = useState<string>('boldScript');
  const [customSep, setCustomSep] = useState<string>('');
  const [customCombiner, setCustomCombiner] = useState<string>('');
  const [makerPrefix, setMakerPrefix] = useState<string>('✦ ');
  const [makerSuffix, setMakerSuffix] = useState<string>(' ✦');

  const [prefixCategory, setPrefixCategory] = useState<PrefixCategory>('All');
  const [prefixQuery, setPrefixQuery] = useState<string>('');
  const [matchSuffixOnPick, setMatchSuffixOnPick] = useState<boolean>(true);
  const [selectedPrefixId, setSelectedPrefixId] = useState<string>('sparkle-pair');

  const sampleInput = text.trim() ? text : 'Glyphink Studio';

  const filteredPrefixPresets = useMemo(() => {
    const q = prefixQuery.trim().toLowerCase();
    return PREFIX_PRESETS.filter((preset) => {
      const catMatch = prefixCategory === 'All' || preset.category === prefixCategory;
      const queryMatch =
        !q ||
        preset.label.toLowerCase().includes(q) ||
        preset.tags.toLowerCase().includes(q) ||
        preset.prefix.includes(q);
      return catMatch && queryMatch;
    });
  }, [prefixCategory, prefixQuery]);

  const handlePickPrefixPreset = (preset: PrefixPreset) => {
    setSelectedPrefixId(preset.id);
    setMakerPrefix(preset.prefix);
    if (matchSuffixOnPick) {
      setMakerSuffix(preset.suffix);
    }
  };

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
    <div data-testid="studio-workspace" className="space-y-4 sm:space-y-5">
      <div>
        <h1 className="font-display text-2xl md:text-3xl font-bold tracking-tight">
          Studio
        </h1>
      </div>

      <form
        onSubmit={(e) => void handleSaveCustomStyle(e)}
        className="flex flex-col lg:grid lg:grid-cols-12 gap-3 sm:gap-4"
      >
        <div className="lg:col-span-7 rounded-2xl border border-[#e4e4df] dark:border-[#2c2c27] bg-white dark:bg-[#161614] p-3.5 sm:p-5 space-y-3.5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div className="space-y-1">
              <label htmlFor="custom-style-name" className="block text-xs font-semibold">
                Style Name
              </label>
              <input
                id="custom-style-name"
                type="text"
                value={customName}
                maxLength={48}
                onChange={(e) => setCustomName(e.target.value)}
                placeholder="Royal Gold..."
                className="w-full h-10 px-3 rounded-xl border border-[#e4e4df] dark:border-[#2c2c27] bg-[#fafafa] dark:bg-[#0e0e0d] text-sm focus:outline-none focus:ring-2 focus:ring-[#1d4ed8]"
              />
            </div>

            <div className="space-y-1">
              <label htmlFor="custom-base-alphabet" className="block text-xs font-semibold">
                Base Alphabet
              </label>
              <select
                id="custom-base-alphabet"
                value={customBaseId}
                onChange={(e) => setCustomBaseId(e.target.value)}
                className="w-full h-10 px-2.5 rounded-xl border border-[#e4e4df] dark:border-[#2c2c27] bg-[#fafafa] dark:bg-[#0e0e0d] text-sm focus:outline-none focus:ring-2 focus:ring-[#1d4ed8]"
              >
                {CUSTOM_BASE_OPTIONS.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Visual Prefix Style Chooser */}
          <div className="rounded-xl border border-[#e4e4df] dark:border-[#2c2c27] bg-[#fafafa] dark:bg-[#0e0e0d] p-3 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold">Choose Prefix Style</span>
              <label className="inline-flex items-center gap-1.5 text-[11px] text-[#5a5a54] dark:text-[#a1a19a] cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={matchSuffixOnPick}
                  onChange={(e) => setMatchSuffixOnPick(e.target.checked)}
                  className="accent-[#1d4ed8] rounded"
                />
                <span>Match suffix</span>
              </label>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center gap-2">
              <div className="relative flex-1">
                <Search className="w-3.5 h-3.5 text-[#8a8a80] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={prefixQuery}
                  onChange={(e) => setPrefixQuery(e.target.value)}
                  placeholder="Search prefixes (crown, bracket, clan, wave)..."
                  aria-label="Search prefix styles"
                  className="w-full h-8 pl-8 pr-2.5 rounded-lg border border-[#e4e4df] dark:border-[#2c2c27] bg-white dark:bg-[#161614] text-xs focus:outline-none focus:ring-2 focus:ring-[#1d4ed8]"
                />
              </div>
              <div className="flex items-center gap-1 overflow-x-auto pb-0.5">
                {PREFIX_CATEGORIES.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setPrefixCategory(cat)}
                    className={`h-7 px-2 rounded-md border text-[11px] font-medium whitespace-nowrap cursor-pointer ${
                      prefixCategory === cat
                        ? 'bg-[#111110] dark:bg-[#f4f4f0] text-white dark:text-[#111110] border-[#111110]'
                        : 'bg-white dark:bg-[#161614] border-[#e4e4df] dark:border-[#2c2c27] text-[#5a5a54] dark:text-[#a1a19a]'
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>
            </div>

            <div
              data-testid="prefix-preset-list"
              className="max-h-44 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 gap-1.5 pr-0.5"
            >
              {filteredPrefixPresets.map((preset) => {
                const isActive =
                  selectedPrefixId === preset.id ||
                  (makerPrefix === preset.prefix &&
                    (!matchSuffixOnPick || makerSuffix === preset.suffix));
                const liveSample = applyFontStyle('Glyphink', {
                  baseStyleId: customBaseId,
                  prefix: preset.prefix,
                  suffix: matchSuffixOnPick ? preset.suffix : makerSuffix,
                  separator: customSep,
                  combiner: customCombiner,
                });

                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => handlePickPrefixPreset(preset)}
                    aria-pressed={isActive}
                    className={`text-left p-2 rounded-lg border transition-colors cursor-pointer min-w-0 ${
                      isActive
                        ? 'border-[#1d4ed8] bg-[#eff6ff] dark:bg-[#172033]'
                        : 'border-[#e4e4df] dark:border-[#2c2c27] bg-white dark:bg-[#161614] hover:border-[#1d4ed8]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1.5">
                      <span className="text-[11px] font-semibold text-[#5a5a54] dark:text-[#a1a19a] truncate">
                        {preset.label}
                      </span>
                      <span className="text-[10px] font-mono text-[#8a8a80] shrink-0">
                        {preset.prefix.trim() || 'none'}
                      </span>
                    </div>
                    <div className="text-xs sm:text-sm text-[#111110] dark:text-[#f4f4f0] leading-relaxed py-0.5 overflow-x-hidden whitespace-nowrap text-ellipsis">
                      <GlyphTextPreview text={liveSample} />
                    </div>
                  </button>
                );
              })}
              {filteredPrefixPresets.length === 0 && (
                <div className="col-span-full py-4 text-center text-xs text-[#5a5a54] dark:text-[#a1a19a]">
                  No matching prefixes found.
                </div>
              )}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div className="space-y-1">
              <label htmlFor="maker-prefix" className="block text-xs font-semibold">
                Prefix
              </label>
              <input
                id="maker-prefix"
                type="text"
                value={makerPrefix}
                maxLength={24}
                onChange={(e) => {
                  setSelectedPrefixId('custom');
                  setMakerPrefix(e.target.value);
                }}
                placeholder="✦ "
                className="font-glyph-preview w-full h-10 px-3 rounded-xl border border-[#e4e4df] dark:border-[#2c2c27] bg-[#fafafa] dark:bg-[#0e0e0d] text-sm focus:outline-none focus:ring-2 focus:ring-[#1d4ed8]"
              />
            </div>

            <div className="space-y-1">
              <label htmlFor="maker-suffix" className="block text-xs font-semibold">
                Suffix
              </label>
              <input
                id="maker-suffix"
                type="text"
                value={makerSuffix}
                maxLength={24}
                onChange={(e) => {
                  setSelectedPrefixId('custom');
                  setMakerSuffix(e.target.value);
                }}
                placeholder=" ✦"
                className="font-glyph-preview w-full h-10 px-3 rounded-xl border border-[#e4e4df] dark:border-[#2c2c27] bg-[#fafafa] dark:bg-[#0e0e0d] text-sm focus:outline-none focus:ring-2 focus:ring-[#1d4ed8]"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <span className="block text-xs font-semibold">Spacing</span>
            <div className="flex flex-wrap gap-1.5">
              {SEPARATOR_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  aria-pressed={customSep === opt.value}
                  onClick={() => setCustomSep(opt.value)}
                  className={`h-8 px-3 rounded-lg border text-xs font-medium cursor-pointer ${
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

          <div className="space-y-1.5">
            <span className="block text-xs font-semibold">Accent</span>
            <div className="flex flex-wrap gap-1.5">
              {COMBINER_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  aria-pressed={customCombiner === opt.value}
                  onClick={() => setCustomCombiner(opt.value)}
                  className={`h-8 px-3 rounded-lg border text-xs font-medium cursor-pointer ${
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

        <div className="lg:col-span-5 rounded-2xl border border-[#e4e4df] dark:border-[#2c2c27] bg-white dark:bg-[#161614] p-3.5 sm:p-5 flex flex-col justify-between gap-3">
          <div className="text-xs font-medium text-[#5a5a54] dark:text-[#a1a19a]">
            Custom Style Preview
          </div>

          <div className="min-h-[120px] flex-1 rounded-xl border border-[#e4e4df] dark:border-[#2c2c27] bg-[#fafafa] dark:bg-[#0e0e0d] p-4 text-lg sm:text-xl break-words flex items-center">
            <GlyphTextPreview text={customMakerPreview} className="w-full" />
          </div>

          <div className="flex items-center gap-2">
            <button
              type="submit"
              className="flex-1 min-h-[42px] px-4 rounded-xl bg-[#1d4ed8] hover:bg-[#1e40af] text-white text-xs sm:text-sm font-medium inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Save Custom Style</span>
            </button>

            <button
              type="button"
              onClick={() => void handleCopyText(customMakerPreview, 'custom style')}
              className="min-h-[42px] px-4 rounded-xl border border-[#e4e4df] dark:border-[#2c2c27] hover:bg-[#f2f2ef] dark:hover:bg-[#1f1f1c] text-xs sm:text-sm font-medium inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
            >
              <Copy className="w-4 h-4" />
              <span>Copy</span>
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
