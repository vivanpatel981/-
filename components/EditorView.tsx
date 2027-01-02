'use client';

import React, { useCallback, useMemo, useRef, useState } from 'react';
import {
  Bold,
  ClipboardPaste,
  Copy,
  Italic,
  RemoveFormatting,
  Search,
  Shapes,
  Smile,
  Strikethrough,
  Trash2,
  Type,
  Underline,
  Undo2,
  X,
} from 'lucide-react';
import {
  BUILTIN_FONT_STYLES,
  applyFontStyle,
  toPlainUnicodeText,
  type FontCategory,
  type FontStyleDefinition,
} from '@/lib/font-transforms';
import {
  BUILTIN_SYMBOLS,
  EMOJI_CATEGORIES,
  EMOJI_LIBRARY,
  SYMBOL_CATEGORIES,
  type EmojiCategory,
  type SymbolCategory,
  type SymbolItem,
} from '@/lib/symbols-data';
import {
  applyFontStyleToSelection,
  applyQuickFormatToSelection,
  countWords,
  insertSnippetAtSelection,
  type QuickFormatAction,
} from '@/lib/editor-utils';
import { useApp } from './AppContext';
import { GlyphTextPreview } from './GlyphTextPreview';

type PickerMenu = 'fonts' | 'symbols' | 'emoji' | null;

const DEFAULT_PARAGRAPH =
  'Write or paste your paragraph here.\n\nHighlight any word—like design or Glyphink—and tap Bold, Italic, Strike, Underline, or a Font style to format only that selection. Use Symbols or Emoji to insert accents right at your cursor.';

const FONT_PICKER_CATEGORIES: FontCategory[] = [
  'All',
  'Popular',
  'Aesthetic',
  'Cute',
  'Gaming',
  'Glitch',
  'Saved & Custom',
];

export function EditorView({
  text,
  onTextChange,
  communityFonts,
  communitySymbols,
}: {
  text: string;
  onTextChange: (next: string) => void;
  communityFonts: FontStyleDefinition[];
  communitySymbols: SymbolItem[];
}) {
  const { showToast } = useApp();
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const selectionRef = useRef<{ start: number; end: number }>({ start: 0, end: 0 });

  const [paragraph, setParagraph] = useState<string>(() =>
    text.trim() ? text : DEFAULT_PARAGRAPH
  );
  const [undoStack, setUndoStack] = useState<string[]>([]);
  const [selectionRange, setSelectionRange] = useState<{ start: number; end: number }>({
    start: 0,
    end: 0,
  });

  const [activeMenu, setActiveMenu] = useState<PickerMenu>(null);
  const [menuSearch, setMenuSearch] = useState<string>('');
  const [fontMenuCategory, setFontMenuCategory] = useState<FontCategory>('All');
  const [symbolMenuCategory, setSymbolMenuCategory] = useState<SymbolCategory>('All');
  const [emojiMenuCategory, setEmojiMenuCategory] = useState<EmojiCategory>('All');

  const syncSelection = useCallback(() => {
    const el = textareaRef.current;
    if (!el) return;
    const start = el.selectionStart ?? 0;
    const end = el.selectionEnd ?? 0;
    selectionRef.current = { start, end };
    setSelectionRange({ start, end });
  }, []);

  const restoreSelection = useCallback((start: number, end: number) => {
    selectionRef.current = { start, end };
    setSelectionRange({ start, end });
    requestAnimationFrame(() => {
      const el = textareaRef.current;
      if (!el) return;
      el.focus();
      try {
        el.setSelectionRange(start, end);
      } catch {
        // ignore if element is not focusable
      }
    });
  }, []);

  const commitText = useCallback(
    (nextText: string, nextStart: number, nextEnd: number, recordUndo = true) => {
      if (recordUndo && nextText !== paragraph) {
        setUndoStack((prev) => [...prev.slice(-29), paragraph]);
      }
      setParagraph(nextText);
      onTextChange(nextText);
      restoreSelection(nextStart, nextEnd);
    },
    [paragraph, onTextChange, restoreSelection]
  );

  const handleTextareaChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    const next = e.target.value;
    const start = e.target.selectionStart ?? next.length;
    const end = e.target.selectionEnd ?? next.length;
    if (next !== paragraph) {
      setUndoStack((prev) => [...prev.slice(-29), paragraph]);
    }
    setParagraph(next);
    onTextChange(next);
    selectionRef.current = { start, end };
    setSelectionRange({ start, end });
  };

  const handleUndo = () => {
    if (undoStack.length === 0) {
      showToast('Nothing to undo', 'error');
      return;
    }
    const previous = undoStack[undoStack.length - 1];
    setUndoStack((prev) => prev.slice(0, -1));
    setParagraph(previous);
    onTextChange(previous);
    restoreSelection(previous.length, previous.length);
    showToast('Reverted last change');
  };

  const handleClear = () => {
    if (!paragraph) return;
    commitText('', 0, 0);
    showToast('Cleared editor (tap Undo to restore)');
  };

  const handleCopyParagraph = async () => {
    if (!paragraph) {
      showToast('Nothing to copy', 'error');
      return;
    }
    try {
      await navigator.clipboard.writeText(paragraph);
      showToast('Copied paragraph!');
    } catch {
      showToast('Clipboard access blocked', 'error');
    }
  };

  const handlePaste = async () => {
    try {
      const clip = await navigator.clipboard.readText();
      if (!clip) {
        showToast('Clipboard is empty', 'error');
        return;
      }
      const { start, end } = selectionRef.current;
      const res = insertSnippetAtSelection(paragraph, start, end, clip);
      commitText(res.nextText, res.selectionStart, res.selectionEnd);
      showToast('Pasted at cursor');
    } catch {
      showToast('Clipboard paste blocked in browser', 'error');
    }
  };

  const handleQuickFormat = (action: QuickFormatAction) => {
    const el = textareaRef.current;
    const start = el && document.activeElement === el ? el.selectionStart : selectionRef.current.start;
    const end = el && document.activeElement === el ? el.selectionEnd : selectionRef.current.end;

    if (start === end) {
      showToast('Highlight any word or phrase first', 'error');
      restoreSelection(start, end);
      return;
    }

    const res = applyQuickFormatToSelection(paragraph, start, end, action);
    commitText(res.nextText, res.selectionStart, res.selectionEnd);
  };

  const handleApplyFontMenu = (style: FontStyleDefinition) => {
    const el = textareaRef.current;
    const start = el && document.activeElement === el ? el.selectionStart : selectionRef.current.start;
    const end = el && document.activeElement === el ? el.selectionEnd : selectionRef.current.end;

    if (start === end) {
      showToast('Highlight text in the editor first to apply a font', 'error');
      restoreSelection(start, end);
      return;
    }

    const res = applyFontStyleToSelection(paragraph, start, end, style);
    commitText(res.nextText, res.selectionStart, res.selectionEnd);
    showToast(`Applied ${style.name} to selection`);
  };

  const handleInsertSnippet = (snippet: string, label: string) => {
    const el = textareaRef.current;
    const start = el && document.activeElement === el ? el.selectionStart : selectionRef.current.start;
    const end = el && document.activeElement === el ? el.selectionEnd : selectionRef.current.end;

    const res = insertSnippetAtSelection(paragraph, start, end, snippet);
    commitText(res.nextText, res.selectionStart, res.selectionEnd);
    showToast(`Inserted ${label}`);
  };

  const toggleMenu = (menu: Exclude<PickerMenu, null>) => {
    setMenuSearch('');
    setActiveMenu((prev) => (prev === menu ? null : menu));
  };

  const allFonts = useMemo(() => [...communityFonts, ...BUILTIN_FONT_STYLES], [communityFonts]);
  const allSymbols = useMemo(() => [...communitySymbols, ...BUILTIN_SYMBOLS], [communitySymbols]);

  const selectedPreviewSample = useMemo(() => {
    const { start, end } = selectionRange;
    if (end > start) {
      const slice = toPlainUnicodeText(paragraph.slice(start, end)).trim();
      if (slice) return slice.slice(0, 24);
    }
    return 'Glyphink';
  }, [paragraph, selectionRange]);

  const filteredFonts = useMemo(() => {
    const q = menuSearch.trim().toLowerCase();
    return allFonts.filter((f) => {
      const matchCat = fontMenuCategory === 'All' || f.category === fontMenuCategory;
      const matchQuery =
        !q ||
        f.name.toLowerCase().includes(q) ||
        f.tags.toLowerCase().includes(q) ||
        f.category.toLowerCase().includes(q);
      return matchCat && matchQuery;
    });
  }, [allFonts, fontMenuCategory, menuSearch]);

  const filteredSymbols = useMemo(() => {
    const q = menuSearch.trim().toLowerCase();
    return allSymbols.filter((s) => {
      const matchCat = symbolMenuCategory === 'All' || s.category === symbolMenuCategory;
      const matchQuery =
        !q ||
        s.label.toLowerCase().includes(q) ||
        s.keywords.toLowerCase().includes(q) ||
        s.value.includes(q);
      return matchCat && matchQuery;
    });
  }, [allSymbols, symbolMenuCategory, menuSearch]);

  const filteredEmojis = useMemo(() => {
    const q = menuSearch.trim().toLowerCase();
    return EMOJI_LIBRARY.filter((em) => {
      const matchCat = emojiMenuCategory === 'All' || em.category === emojiMenuCategory;
      const matchQuery =
        !q ||
        em.name.toLowerCase().includes(q) ||
        em.keywords.toLowerCase().includes(q) ||
        em.char.includes(q);
      return matchCat && matchQuery;
    });
  }, [emojiMenuCategory, menuSearch]);

  const selectedLength = Math.max(0, selectionRange.end - selectionRange.start);
  const wordCount = useMemo(() => countWords(paragraph), [paragraph]);

  return (
    <div data-testid="edit-workspace" className="space-y-3 sm:space-y-4">
      <div className="flex items-center justify-between gap-2">
        <h1 className="font-display text-2xl md:text-3xl font-bold tracking-tight">
          Edit
        </h1>
        <div className="text-[11px] sm:text-xs font-mono text-[#5a5a54] dark:text-[#a1a19a] flex items-center gap-2.5">
          <span>{wordCount} words</span>
          <span>{paragraph.length} chars</span>
        </div>
      </div>

      <div className="rounded-2xl border border-[#e4e4df] dark:border-[#2c2c27] bg-white dark:bg-[#161614] overflow-hidden">
        {/* Top Action Bar */}
        <div className="px-3 py-2 border-b border-[#e4e4df] dark:border-[#2c2c27] bg-[#fafafa] dark:bg-[#0e0e0d] flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => void handleCopyParagraph()}
              className="h-8 px-2.5 sm:px-3 rounded-lg bg-[#1d4ed8] hover:bg-[#1e40af] text-white text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
            >
              <Copy className="w-3.5 h-3.5" />
              <span>Copy Text</span>
            </button>

            <button
              type="button"
              onClick={handleUndo}
              disabled={undoStack.length === 0}
              aria-label="Undo"
              className="h-8 px-2.5 rounded-lg border border-[#e4e4df] dark:border-[#2c2c27] bg-white dark:bg-[#161614] hover:bg-[#f2f2ef] dark:hover:bg-[#1f1f1c] disabled:opacity-45 text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer disabled:cursor-not-allowed"
            >
              <Undo2 className="w-3.5 h-3.5" />
              <span>Undo</span>
            </button>

            <button
              type="button"
              onClick={handleClear}
              disabled={!paragraph}
              aria-label="Clear"
              className="h-8 px-2.5 rounded-lg border border-[#e4e4df] dark:border-[#2c2c27] bg-white dark:bg-[#161614] hover:bg-[#fef2f2] dark:hover:bg-[#2a1515] hover:text-[#dc2626] disabled:opacity-45 text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer disabled:cursor-not-allowed"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Clear</span>
            </button>

            <button
              type="button"
              onClick={() => void handlePaste()}
              aria-label="Paste"
              title="Paste from clipboard"
              className="h-8 px-2.5 rounded-lg border border-[#e4e4df] dark:border-[#2c2c27] bg-white dark:bg-[#161614] hover:bg-[#f2f2ef] dark:hover:bg-[#1f1f1c] text-xs font-medium inline-flex items-center gap-1 whitespace-nowrap cursor-pointer"
            >
              <ClipboardPaste className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Paste</span>
            </button>
          </div>

          <span className="text-[11px] font-medium text-[#5a5a54] dark:text-[#a1a19a]">
            {selectedLength > 0
              ? `${selectedLength} selected`
              : 'Highlight text to style'}
          </span>
        </div>

        {/* Selective Formatting Toolbar + Compact Internally Scrollable Menus */}
        <div className="px-3 py-2 border-b border-[#e4e4df] dark:border-[#2c2c27] space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div
              role="toolbar"
              aria-label="Text formatting"
              className="flex flex-wrap items-center gap-1"
            >
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => handleQuickFormat('bold')}
                aria-label="Bold"
                title="Bold Unicode (selected text)"
                className="min-w-[34px] h-8 px-2 rounded-lg border border-[#e4e4df] dark:border-[#2c2c27] bg-[#fafafa] dark:bg-[#0e0e0d] hover:bg-[#111110] hover:text-white dark:hover:bg-[#f4f4f0] dark:hover:text-[#111110] text-xs font-bold inline-flex items-center justify-center gap-1 cursor-pointer transition-colors"
              >
                <Bold className="w-3.5 h-3.5" />
                <span className="sr-only sm:not-sr-only">B</span>
              </button>

              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => handleQuickFormat('italic')}
                aria-label="Italic"
                title="Italic Unicode (selected text)"
                className="min-w-[34px] h-8 px-2 rounded-lg border border-[#e4e4df] dark:border-[#2c2c27] bg-[#fafafa] dark:bg-[#0e0e0d] hover:bg-[#111110] hover:text-white dark:hover:bg-[#f4f4f0] dark:hover:text-[#111110] text-xs font-semibold inline-flex items-center justify-center gap-1 cursor-pointer transition-colors"
              >
                <Italic className="w-3.5 h-3.5" />
                <span className="sr-only sm:not-sr-only">I</span>
              </button>

              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => handleQuickFormat('strikethrough')}
                aria-label="Strikethrough"
                title="Strikethrough Unicode (selected text)"
                className="min-w-[34px] h-8 px-2 rounded-lg border border-[#e4e4df] dark:border-[#2c2c27] bg-[#fafafa] dark:bg-[#0e0e0d] hover:bg-[#111110] hover:text-white dark:hover:bg-[#f4f4f0] dark:hover:text-[#111110] text-xs font-semibold inline-flex items-center justify-center gap-1 cursor-pointer transition-colors"
              >
                <Strikethrough className="w-3.5 h-3.5" />
                <span className="sr-only sm:not-sr-only">S</span>
              </button>

              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => handleQuickFormat('underline')}
                aria-label="Underline"
                title="Underline Unicode (selected text)"
                className="min-w-[34px] h-8 px-2 rounded-lg border border-[#e4e4df] dark:border-[#2c2c27] bg-[#fafafa] dark:bg-[#0e0e0d] hover:bg-[#111110] hover:text-white dark:hover:bg-[#f4f4f0] dark:hover:text-[#111110] text-xs font-semibold inline-flex items-center justify-center gap-1 cursor-pointer transition-colors"
              >
                <Underline className="w-3.5 h-3.5" />
                <span className="sr-only sm:not-sr-only">U</span>
              </button>

              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => handleQuickFormat('doubleUnderline')}
                aria-label="Double Underline"
                title="Double Underline"
                className="h-8 px-2 rounded-lg border border-[#e4e4df] dark:border-[#2c2c27] bg-[#fafafa] dark:bg-[#0e0e0d] hover:bg-[#f2f2ef] dark:hover:bg-[#1f1f1c] text-[11px] font-semibold inline-flex items-center justify-center cursor-pointer"
              >
                U‗
              </button>

              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => handleQuickFormat('wavyUnderline')}
                aria-label="Wavy Underline"
                title="Wavy Underline"
                className="h-8 px-2 rounded-lg border border-[#e4e4df] dark:border-[#2c2c27] bg-[#fafafa] dark:bg-[#0e0e0d] hover:bg-[#f2f2ef] dark:hover:bg-[#1f1f1c] text-[11px] font-semibold inline-flex items-center justify-center cursor-pointer"
              >
                Ṵ
              </button>

              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => handleQuickFormat('overline')}
                aria-label="Overline"
                title="Overline"
                className="h-8 px-2 rounded-lg border border-[#e4e4df] dark:border-[#2c2c27] bg-[#fafafa] dark:bg-[#0e0e0d] hover:bg-[#f2f2ef] dark:hover:bg-[#1f1f1c] text-[11px] font-semibold inline-flex items-center justify-center cursor-pointer"
              >
                O̅
              </button>

              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => handleQuickFormat('slashThrough')}
                aria-label="Slash Through"
                title="Slash Through"
                className="h-8 px-2 rounded-lg border border-[#e4e4df] dark:border-[#2c2c27] bg-[#fafafa] dark:bg-[#0e0e0d] hover:bg-[#f2f2ef] dark:hover:bg-[#1f1f1c] text-[11px] font-semibold inline-flex items-center justify-center cursor-pointer"
              >
                S̸
              </button>

              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => handleQuickFormat('clear')}
                aria-label="Reset Formatting"
                title="Reset selected text back to plain ASCII"
                className="h-8 px-2 rounded-lg border border-[#e4e4df] dark:border-[#2c2c27] bg-[#fafafa] dark:bg-[#0e0e0d] hover:bg-[#fef2f2] dark:hover:bg-[#2a1515] hover:text-[#dc2626] text-[11px] font-medium inline-flex items-center justify-center gap-1 cursor-pointer"
              >
                <RemoveFormatting className="w-3.5 h-3.5" />
                <span className="hidden md:inline">Reset</span>
              </button>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => toggleMenu('fonts')}
                aria-expanded={activeMenu === 'fonts'}
                className={`h-8 px-2.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors ${
                  activeMenu === 'fonts'
                    ? 'bg-[#1d4ed8] text-white border-[#1d4ed8]'
                    : 'bg-[#fafafa] dark:bg-[#0e0e0d] border-[#e4e4df] dark:border-[#2c2c27] hover:bg-[#f2f2ef] dark:hover:bg-[#1f1f1c]'
                }`}
              >
                <Type className="w-3.5 h-3.5" />
                <span>Fonts</span>
              </button>

              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => toggleMenu('symbols')}
                aria-expanded={activeMenu === 'symbols'}
                className={`h-8 px-2.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors ${
                  activeMenu === 'symbols'
                    ? 'bg-[#1d4ed8] text-white border-[#1d4ed8]'
                    : 'bg-[#fafafa] dark:bg-[#0e0e0d] border-[#e4e4df] dark:border-[#2c2c27] hover:bg-[#f2f2ef] dark:hover:bg-[#1f1f1c]'
                }`}
              >
                <Shapes className="w-3.5 h-3.5" />
                <span>Symbols</span>
              </button>

              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => toggleMenu('emoji')}
                aria-expanded={activeMenu === 'emoji'}
                className={`h-8 px-2.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors ${
                  activeMenu === 'emoji'
                    ? 'bg-[#1d4ed8] text-white border-[#1d4ed8]'
                    : 'bg-[#fafafa] dark:bg-[#0e0e0d] border-[#e4e4df] dark:border-[#2c2c27] hover:bg-[#f2f2ef] dark:hover:bg-[#1f1f1c]'
                }`}
              >
                <Smile className="w-3.5 h-3.5" />
                <span>Emoji</span>
              </button>
            </div>
          </div>

          {activeMenu !== null && (
            <div
              data-testid={`editor-menu-${activeMenu}`}
              className="rounded-xl border border-[#e4e4df] dark:border-[#2c2c27] bg-[#fafafa] dark:bg-[#0e0e0d] p-2.5 space-y-2"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="relative flex-1 min-w-[160px]">
                  <Search className="w-3.5 h-3.5 text-[#8a8a80] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={menuSearch}
                    onChange={(e) => setMenuSearch(e.target.value)}
                    placeholder={
                      activeMenu === 'fonts'
                        ? 'Search fonts...'
                        : activeMenu === 'symbols'
                          ? 'Search symbols...'
                          : 'Search emojis...'
                    }
                    className="w-full h-8 pl-8 pr-3 rounded-lg border border-[#e4e4df] dark:border-[#2c2c27] bg-white dark:bg-[#161614] text-xs focus:outline-none focus:ring-2 focus:ring-[#1d4ed8]"
                  />
                </div>

                <span className="text-[11px] text-[#5a5a54] dark:text-[#a1a19a]">
                  {activeMenu === 'fonts'
                    ? 'Applies to highlighted text'
                    : 'Inserts at cursor'}
                </span>

                <button
                  type="button"
                  onClick={() => setActiveMenu(null)}
                  aria-label="Close picker menu"
                  className="w-7 h-7 rounded-lg border border-[#e4e4df] dark:border-[#2c2c27] bg-white dark:bg-[#161614] flex items-center justify-center text-[#5a5a54] dark:text-[#a1a19a] hover:text-[#111110] dark:hover:text-[#f4f4f0] cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="flex items-center gap-1 overflow-x-auto pb-0.5">
                {activeMenu === 'fonts' &&
                  FONT_PICKER_CATEGORIES.map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => setFontMenuCategory(cat)}
                      className={`h-7 px-2.5 rounded-md border text-[11px] font-medium whitespace-nowrap cursor-pointer ${
                        fontMenuCategory === cat
                          ? 'bg-[#111110] dark:bg-[#f4f4f0] text-white dark:text-[#111110] border-[#111110]'
                          : 'bg-white dark:bg-[#161614] border-[#e4e4df] dark:border-[#2c2c27] text-[#5a5a54] dark:text-[#a1a19a]'
                      }`}
                    >
                      {cat}
                    </button>
                  ))}

                {activeMenu === 'symbols' &&
                  SYMBOL_CATEGORIES.map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => setSymbolMenuCategory(cat)}
                      className={`h-7 px-2.5 rounded-md border text-[11px] font-medium whitespace-nowrap cursor-pointer ${
                        symbolMenuCategory === cat
                          ? 'bg-[#111110] dark:bg-[#f4f4f0] text-white dark:text-[#111110] border-[#111110]'
                          : 'bg-white dark:bg-[#161614] border-[#e4e4df] dark:border-[#2c2c27] text-[#5a5a54] dark:text-[#a1a19a]'
                      }`}
                    >
                      {cat}
                    </button>
                  ))}

                {activeMenu === 'emoji' &&
                  EMOJI_CATEGORIES.map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => setEmojiMenuCategory(cat)}
                      className={`h-7 px-2.5 rounded-md border text-[11px] font-medium whitespace-nowrap cursor-pointer ${
                        emojiMenuCategory === cat
                          ? 'bg-[#111110] dark:bg-[#f4f4f0] text-white dark:text-[#111110] border-[#111110]'
                          : 'bg-white dark:bg-[#161614] border-[#e4e4df] dark:border-[#2c2c27] text-[#5a5a54] dark:text-[#a1a19a]'
                      }`}
                    >
                      {cat}
                    </button>
                  ))}
              </div>

              {activeMenu === 'fonts' && (
                <div className="max-h-48 sm:max-h-56 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-1.5 pr-0.5">
                  {filteredFonts.map((font) => {
                    const preview = applyFontStyle(selectedPreviewSample, font);
                    return (
                      <button
                        key={font.id}
                        type="button"
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => handleApplyFontMenu(font)}
                        className="text-left p-2 rounded-lg border border-[#e4e4df] dark:border-[#2c2c27] bg-white dark:bg-[#161614] hover:border-[#1d4ed8] transition-colors cursor-pointer min-w-0"
                      >
                        <div className="text-[11px] font-semibold text-[#5a5a54] dark:text-[#a1a19a] truncate">
                          {font.name}
                        </div>
                        <div className="text-sm text-[#111110] dark:text-[#f4f4f0] leading-relaxed py-0.5 overflow-x-hidden whitespace-nowrap text-ellipsis">
                          <GlyphTextPreview text={preview} />
                        </div>
                      </button>
                    );
                  })}
                  {filteredFonts.length === 0 && (
                    <div className="col-span-full py-6 text-center text-xs text-[#5a5a54] dark:text-[#a1a19a]">
                      No matching font styles found.
                    </div>
                  )}
                </div>
              )}

              {activeMenu === 'symbols' && (
                <div className="max-h-48 sm:max-h-56 overflow-y-auto grid grid-cols-5 sm:grid-cols-8 md:grid-cols-10 gap-1.5 pr-0.5">
                  {filteredSymbols.map((sym) => (
                    <button
                      key={sym.id}
                      type="button"
                      title={sym.label}
                      aria-label={`Insert ${sym.label}`}
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => handleInsertSnippet(sym.value, sym.label)}
                      className="h-9 px-1.5 rounded-lg border border-[#e4e4df] dark:border-[#2c2c27] bg-white dark:bg-[#161614] hover:border-[#1d4ed8] hover:bg-[#eff6ff] dark:hover:bg-[#172033] text-sm flex items-center justify-center truncate cursor-pointer"
                    >
                      <span className="truncate">{sym.value}</span>
                    </button>
                  ))}
                  {filteredSymbols.length === 0 && (
                    <div className="col-span-full py-6 text-center text-xs text-[#5a5a54] dark:text-[#a1a19a]">
                      No matching symbols found.
                    </div>
                  )}
                </div>
              )}

              {activeMenu === 'emoji' && (
                <div className="max-h-48 sm:max-h-56 overflow-y-auto grid grid-cols-7 sm:grid-cols-10 md:grid-cols-12 gap-1 pr-0.5">
                  {filteredEmojis.map((em, idx) => (
                    <button
                      key={`${em.char}-${idx}`}
                      type="button"
                      title={em.name}
                      aria-label={`Insert ${em.name}`}
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => handleInsertSnippet(em.char, em.name)}
                      className="h-9 rounded-lg border border-[#e4e4df] dark:border-[#2c2c27] bg-white dark:bg-[#161614] hover:border-[#1d4ed8] hover:bg-[#eff6ff] dark:hover:bg-[#172033] text-base flex items-center justify-center cursor-pointer"
                    >
                      {em.char}
                    </button>
                  ))}
                  {filteredEmojis.length === 0 && (
                    <div className="col-span-full py-6 text-center text-xs text-[#5a5a54] dark:text-[#a1a19a]">
                      No matching emojis found.
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>

        <div className="p-3 sm:p-4">
          <label htmlFor="paragraph-editor-input" className="sr-only">
            Paragraph Editor
          </label>
          <textarea
            id="paragraph-editor-input"
            ref={textareaRef}
            value={paragraph}
            onChange={handleTextareaChange}
            onSelect={syncSelection}
            onKeyUp={syncSelection}
            onMouseUp={syncSelection}
            onTouchEnd={syncSelection}
            onBlur={syncSelection}
            rows={10}
            placeholder="Write or paste a paragraph here, then highlight any word to format only that part..."
            className="font-glyph-preview w-full min-h-[220px] sm:min-h-[280px] p-3.5 rounded-xl border border-[#e4e4df] dark:border-[#2c2c27] bg-[#fafafa] dark:bg-[#0e0e0d] text-sm sm:text-base leading-relaxed resize-y focus:outline-none focus:ring-2 focus:ring-[#1d4ed8]"
          />
        </div>
      </div>
    </div>
  );
}
