'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BookmarkPlus,
  Check,
  Copy,
  Eraser,
  PenTool,
  Plus,
  Trash2,
  Undo2,
} from 'lucide-react';
import {
  applyFontStyle,
  BUILTIN_FONT_STYLES,
  type FontStyleDefinition,
} from '@/lib/font-transforms';
import { extractGlyphFromStrokes } from '@/lib/glyph-extractor';
import type { ScanTargetKind } from '@/lib/camerax-settings';
import { saveToLocalStore } from '@/lib/local-store';
import { cacheFontRecord } from '@/lib/offline-db';
import type { DrawStroke } from '@/lib/studio-utils';
import type { SymbolItem } from '@/lib/symbols-data';
import { useApp } from './AppContext';
import { GlyphSvgPreview } from './GlyphSvgPreview';
import type { PendingKitItem } from './KitPickerPopover';

const STROKE_SIZES = [
  { id: 'thin', label: 'Thin', size: 16 },
  { id: 'med', label: 'Med', size: 30 },
  { id: 'bold', label: 'Bold', size: 46 },
] as const;

const FONT_BASE_CHOICES: ReadonlyArray<{ id: string; label: string }> = [
  { id: 'sansBold', label: 'Bold Sans' },
  { id: 'bold', label: 'Bold Serif' },
  { id: 'boldScript', label: 'Bold Cursive' },
  { id: 'boldGothic', label: 'Bold Gothic' },
  { id: 'italic', label: 'Italic' },
  { id: 'monospace', label: 'Monospace' },
  { id: 'doubleStruck', label: 'Double-Struck' },
  { id: 'vaporwave', label: 'Vaporwave' },
];

export function DrawPadPanel({
  sampleText,
  onCustomFontCreated,
  onCustomSymbolCreated,
  onOpenKitPicker,
}: {
  sampleText: string;
  onCustomFontCreated: (font: FontStyleDefinition) => void;
  onCustomSymbolCreated: (symbol: SymbolItem) => void;
  onOpenKitPicker: (item: PendingKitItem) => void;
}) {
  const { showToast, notifyStoreChanged } = useApp();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const activeStrokeRef = useRef<DrawStroke | null>(null);
  const isDrawingRef = useRef(false);

  // Normalized strokes in 0..1000 logical space so resizing never clips drawings
  const [strokes, setStrokes] = useState<DrawStroke[]>([]);
  const [liveStroke, setLiveStroke] = useState<DrawStroke | null>(null);
  const [penSize, setPenSize] = useState<number>(30);
  const [isEraser, setIsEraser] = useState(false);

  const [targetKind, setTargetKind] = useState<ScanTargetKind>('symbol');
  const [itemName, setItemName] = useState('');
  const [assignedGlyph, setAssignedGlyph] = useState('✦');
  const [chosenBaseId, setChosenBaseId] = useState<string>('sansBold');
  const [copied, setCopied] = useState(false);

  const allStrokes = useMemo(
    () => (liveStroke ? [...strokes, liveStroke] : strokes),
    [strokes, liveStroke]
  );

  const extraction = useMemo(
    () => extractGlyphFromStrokes(strokes, 64),
    [strokes]
  );

  // Sync suggested match when user completes a new drawing
  useEffect(() => {
    if (extraction.empty) return;
    queueMicrotask(() => {
      if (extraction.candidates[0]) {
        setAssignedGlyph(extraction.candidates[0].value);
      }
      setChosenBaseId(extraction.suggestedFont.baseStyleId);
    });
  }, [extraction]);

  const redrawCanvas = useCallback(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;
    const rect = container.getBoundingClientRect();
    const w = Math.max(100, Math.floor(rect.width));
    const h = Math.max(100, Math.floor(rect.height));
    const dpr = typeof window !== 'undefined' ? Math.min(2, window.devicePixelRatio || 1) : 1;

    if (canvas.width !== Math.floor(w * dpr) || canvas.height !== Math.floor(h * dpr)) {
      canvas.width = Math.floor(w * dpr);
      canvas.height = Math.floor(h * dpr);
    }

    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);

    const isDark =
      typeof document !== 'undefined' && document.documentElement.classList.contains('dark');
    const inkColor = isDark ? '#f4f4f0' : '#111110';
    const scaleX = w / 1000;
    const scaleY = h / 1000;
    const strokeScale = Math.min(scaleX, scaleY);

    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    for (const stroke of allStrokes) {
      if (stroke.points.length === 0) continue;
      ctx.save();
      ctx.globalCompositeOperation = stroke.eraser ? 'destination-out' : 'source-over';
      ctx.strokeStyle = inkColor;
      ctx.fillStyle = inkColor;
      const pxSize = Math.max(2, stroke.size * strokeScale);
      ctx.lineWidth = pxSize;

      const pts = stroke.points;
      if (pts.length === 1) {
        ctx.beginPath();
        ctx.arc(pts[0].x * scaleX, pts[0].y * scaleY, pxSize / 2, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
        continue;
      }

      ctx.beginPath();
      ctx.moveTo(pts[0].x * scaleX, pts[0].y * scaleY);
      for (let i = 1; i < pts.length - 1; i++) {
        const mx = ((pts[i].x + pts[i + 1].x) / 2) * scaleX;
        const my = ((pts[i].y + pts[i + 1].y) / 2) * scaleY;
        ctx.quadraticCurveTo(pts[i].x * scaleX, pts[i].y * scaleY, mx, my);
      }
      const last = pts[pts.length - 1];
      ctx.lineTo(last.x * scaleX, last.y * scaleY);
      ctx.stroke();
      ctx.restore();
    }
  }, [allStrokes]);

  useEffect(() => {
    redrawCanvas();
  }, [redrawCanvas]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => redrawCanvas());
    ro.observe(el);
    return () => ro.disconnect();
  }, [redrawCanvas]);

  const toLogicalPoint = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = Math.max(0, Math.min(1000, ((e.clientX - rect.left) / Math.max(1, rect.width)) * 1000));
    const y = Math.max(0, Math.min(1000, ((e.clientY - rect.top) / Math.max(1, rect.height)) * 1000));
    return { x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10 };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    isDrawingRef.current = true;
    const pt = toLogicalPoint(e);
    const created: DrawStroke = {
      color: '#111110',
      size: isEraser ? penSize * 1.4 : penSize,
      eraser: isEraser,
      points: [pt],
    };
    activeStrokeRef.current = created;
    setLiveStroke(created);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawingRef.current || !activeStrokeRef.current) return;
    const pt = toLogicalPoint(e);
    const pts = activeStrokeRef.current.points;
    const last = pts[pts.length - 1];
    if (last && Math.hypot(pt.x - last.x, pt.y - last.y) < 4) return;
    const updated: DrawStroke = {
      ...activeStrokeRef.current,
      points: [...pts, pt],
    };
    activeStrokeRef.current = updated;
    setLiveStroke(updated);
  };

  const commitActiveStroke = () => {
    if (!isDrawingRef.current) return;
    isDrawingRef.current = false;
    const finished = activeStrokeRef.current;
    activeStrokeRef.current = null;
    setLiveStroke(null);
    if (finished && finished.points.length > 0) {
      setStrokes((prev) => [...prev, finished]);
    }
  };

  const handleUndo = () => {
    setStrokes((prev) => prev.slice(0, -1));
  };

  const handleClear = () => {
    setStrokes([]);
    setLiveStroke(null);
  };

  const glyphValue = assignedGlyph.trim() || extraction.candidates[0]?.value || '✦';
  const baseFontName =
    FONT_BASE_CHOICES.find((b) => b.id === chosenBaseId)?.label || 'Bold Sans';

  const previewText = sampleText.trim() || 'Glyphink';
  const fontPreviewText = useMemo(
    () =>
      applyFontStyle(previewText, {
        baseStyleId: chosenBaseId,
        prefix: glyphValue ? `${glyphValue} ` : '',
        suffix: glyphValue ? ` ${glyphValue}` : '',
        separator: '',
        combiner: '',
      }),
    [previewText, chosenBaseId, glyphValue]
  );

  const handleCopy = async () => {
    const value = targetKind === 'symbol' ? glyphValue : fontPreviewText;
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      showToast(`Copied ${targetKind === 'symbol' ? 'symbol' : 'font text'}!`);
      setTimeout(() => setCopied(false), 1200);
    } catch {
      showToast('Clipboard blocked', 'error');
    }
  };

  const handleSave = async () => {
    if (extraction.empty) {
      showToast('Draw a glyph or letter first', 'error');
      return;
    }

    const id = `draw_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;

    if (targetKind === 'symbol') {
      const label = itemName.trim() || extraction.suggestedLabel || 'Drawn Symbol';
      const newSymbol: SymbolItem = {
        id,
        contentHash: id,
        value: glyphValue,
        label,
        category: 'Saved & Custom',
        keywords: `draw custom ${label.toLowerCase()}`,
        isCommunity: true,
        source: 'custom',
        svgAsset: extraction.svgAsset,
      };

      saveToLocalStore({
        id,
        text: glyphValue,
        font: 'Drawn Glyph',
        symbols: [glyphValue],
        theme: 'Draw Pad',
        canvas_keywords: ['draw', 'symbol', label.toLowerCase()],
        preset: {
          kind: 'symbol',
          title: label,
          text: glyphValue,
          font: 'Drawn Glyph',
          symbols: [glyphValue],
          theme: 'Draw Pad',
          canvas_keywords: ['draw', 'symbol', label.toLowerCase()],
          svgAsset: extraction.svgAsset,
          source: 'draw',
        },
      });

      onCustomSymbolCreated(newSymbol);
      notifyStoreChanged();
      setItemName('');
      showToast(`Saved symbol "${label}" to Style & Library`);
      return;
    }

    // Save strictly as reusable Unicode Font Style (zero image saved)
    const fontName = itemName.trim() || `Drawn ${baseFontName}`;
    const matchedBase =
      BUILTIN_FONT_STYLES.find((s) => s.baseStyleId === chosenBaseId) ||
      BUILTIN_FONT_STYLES[0];
    const newFont: FontStyleDefinition = {
      id,
      contentHash: id,
      name: fontName,
      category: 'Saved & Custom',
      tags: `draw custom ${fontName.toLowerCase()} ${chosenBaseId}`,
      baseStyleId: chosenBaseId || matchedBase.baseStyleId,
      prefix: `${glyphValue} `,
      suffix: ` ${glyphValue}`,
      separator: '',
      combiner: '',
      isCommunity: true,
      source: 'custom',
    };

    saveToLocalStore({
      id,
      text: fontPreviewText,
      font: fontName,
      symbols: [glyphValue],
      theme: 'Draw Pad Font',
      canvas_keywords: ['draw', 'font', fontName.toLowerCase()],
      preset: {
        kind: 'font',
        title: fontName,
        text: previewText,
        font: fontName,
        symbols: [glyphValue],
        theme: 'Draw Pad Font',
        canvas_keywords: ['draw', 'font', fontName.toLowerCase()],
        svgAsset: extraction.svgAsset,
        fontSpec: {
          name: fontName,
          category: 'Saved & Custom',
          baseStyleId: newFont.baseStyleId,
          prefix: newFont.prefix,
          suffix: newFont.suffix,
          separator: '',
          combiner: '',
        },
        source: 'draw',
      },
    });

    try {
      await cacheFontRecord({
        id,
        kind: 'unicode-style',
        name: fontName,
        category: 'Saved & Custom',
        styleDef: newFont,
        savedAtMs: Date.now(),
      });
    } catch {
      // ignore IndexedDB errors
    }

    onCustomFontCreated(newFont);
    notifyStoreChanged();
    setItemName('');
    showToast(`Saved font "${fontName}" to Style & Library`);
  };

  return (
    <div
      data-testid="drawpad-panel"
      className="flex-1 min-h-0 flex flex-col gap-1.5 sm:gap-2 overflow-hidden"
    >
      {/* Row 1: Compact Draw Tool Controls */}
      <div className="shrink-0 flex items-center justify-between gap-1.5 px-0.5">
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setIsEraser(false)}
            aria-pressed={!isEraser}
            className={`h-7 px-2 rounded-lg border text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer ${
              !isEraser
                ? 'bg-[#111110] dark:bg-[#f4f4f0] text-white dark:text-[#111110] border-[#111110]'
                : 'bg-white dark:bg-[#161614] border-[#e4e4df] dark:border-[#2c2c27]'
            }`}
          >
            <PenTool className="w-3 h-3" />
            <span>Pen</span>
          </button>

          <button
            type="button"
            onClick={() => setIsEraser(true)}
            aria-pressed={isEraser}
            className={`h-7 px-2 rounded-lg border text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer ${
              isEraser
                ? 'bg-[#111110] dark:bg-[#f4f4f0] text-white dark:text-[#111110] border-[#111110]'
                : 'bg-white dark:bg-[#161614] border-[#e4e4df] dark:border-[#2c2c27]'
            }`}
          >
            <Eraser className="w-3 h-3" />
            <span className="hidden sm:inline">Erase</span>
          </button>

          <div className="flex items-center gap-0.5 ml-0.5" role="group" aria-label="Stroke size">
            {STROKE_SIZES.map((s) => (
              <button
                key={s.id}
                type="button"
                aria-pressed={penSize === s.size}
                onClick={() => {
                  setPenSize(s.size);
                  setIsEraser(false);
                }}
                className={`h-7 px-2 rounded-md border text-[10px] font-medium cursor-pointer ${
                  penSize === s.size
                    ? 'bg-[#1d4ed8] text-white border-[#1d4ed8]'
                    : 'bg-white dark:bg-[#161614] border-[#e4e4df] dark:border-[#2c2c27] text-[#5a5a54] dark:text-[#a1a19a]'
                }`}
              >
                {s.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={handleUndo}
            disabled={strokes.length === 0}
            aria-label="Undo stroke"
            className="h-7 px-2 rounded-lg border border-[#e4e4df] dark:border-[#2c2c27] bg-white dark:bg-[#161614] disabled:opacity-40 text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer"
          >
            <Undo2 className="w-3 h-3" />
            <span className="hidden sm:inline">Undo</span>
          </button>

          <button
            type="button"
            onClick={handleClear}
            disabled={strokes.length === 0}
            aria-label="Clear drawing"
            className="h-7 px-2 rounded-lg border border-[#e4e4df] dark:border-[#2c2c27] bg-white dark:bg-[#161614] disabled:opacity-40 text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer"
          >
            <Trash2 className="w-3 h-3" />
            <span>Clear</span>
          </button>
        </div>
      </div>

      {/* Row 2: Flexible Touch/Pointer Sketch Pad (zero-scroll fills remaining height) */}
      <div
        ref={containerRef}
        className="flex-1 min-h-[150px] relative rounded-2xl border border-[#e4e4df] dark:border-[#2c2c27] bg-white dark:bg-[#0e0e0d] overflow-hidden"
      >
        {/* Subtle centered glyph guide */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 flex items-center justify-center"
        >
          <div className="w-40 h-40 sm:w-52 sm:h-52 rounded-2xl border border-dashed border-[#d4d4ce] dark:border-[#2c2c27] relative">
            <div className="absolute inset-y-0 left-1/2 w-px bg-[#e4e4df]/60 dark:bg-[#2c2c27]/60" />
            <div className="absolute inset-x-0 top-1/2 h-px bg-[#e4e4df]/60 dark:bg-[#2c2c27]/60" />
          </div>
        </div>

        <canvas
          ref={canvasRef}
          aria-label="Draw Pad glyph surface"
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={commitActiveStroke}
          onPointerCancel={commitActiveStroke}
          className="w-full h-full block touch-none cursor-crosshair"
        />

        {/* Live Vector Preview Badge */}
        {!extraction.empty && (
          <div className="pointer-events-none absolute top-2 right-2 w-10 h-10 rounded-xl border border-[#e4e4df] dark:border-[#2c2c27] bg-[#fafafa] dark:bg-[#161614] flex items-center justify-center">
            <GlyphSvgPreview svgAsset={extraction.svgAsset} className="w-7 h-7" />
          </div>
        )}
      </div>

      {/* Row 3: Save as Symbol or Font Dock */}
      <section
        aria-label="Draw Pad save options"
        className="shrink-0 rounded-2xl border border-[#e4e4df] dark:border-[#2c2c27] bg-white dark:bg-[#161614] p-2 sm:p-2.5 space-y-1.5"
      >
        {/* Line 1: Save As (Symbol vs Font) + Suggested Unicode Matches */}
        <div className="flex flex-wrap items-center justify-between gap-1.5">
          <div className="flex items-center gap-1" role="group" aria-label="Save target type">
            <button
              type="button"
              aria-pressed={targetKind === 'symbol'}
              onClick={() => setTargetKind('symbol')}
              className={`h-7 px-2.5 rounded-md border text-[11px] font-semibold cursor-pointer ${
                targetKind === 'symbol'
                  ? 'bg-[#1d4ed8] text-white border-[#1d4ed8]'
                  : 'bg-[#fafafa] dark:bg-[#0e0e0d] border-[#e4e4df] dark:border-[#2c2c27] text-[#5a5a54] dark:text-[#a1a19a]'
              }`}
            >
              Symbol
            </button>
            <button
              type="button"
              aria-pressed={targetKind === 'font'}
              onClick={() => setTargetKind('font')}
              className={`h-7 px-2.5 rounded-md border text-[11px] font-semibold cursor-pointer ${
                targetKind === 'font'
                  ? 'bg-[#1d4ed8] text-white border-[#1d4ed8]'
                  : 'bg-[#fafafa] dark:bg-[#0e0e0d] border-[#e4e4df] dark:border-[#2c2c27] text-[#5a5a54] dark:text-[#a1a19a]'
              }`}
            >
              Font
            </button>
          </div>

          <div className="flex items-center gap-1" role="group" aria-label="Matched Unicode glyphs">
            <span className="text-[10px] font-medium text-[#5a5a54] dark:text-[#a1a19a] mr-0.5 hidden sm:inline">
              Match:
            </span>
            {extraction.candidates.slice(0, 5).map((cand) => (
              <button
                key={cand.value}
                type="button"
                title={cand.label}
                aria-label={`Use symbol ${cand.label}`}
                aria-pressed={assignedGlyph === cand.value}
                onClick={() => setAssignedGlyph(cand.value)}
                className={`font-glyph-preview w-7 h-7 rounded-md border text-sm flex items-center justify-center cursor-pointer ${
                  assignedGlyph === cand.value
                    ? 'bg-[#111110] dark:bg-[#f4f4f0] text-white dark:text-[#111110] border-[#111110]'
                    : 'bg-[#fafafa] dark:bg-[#0e0e0d] border-[#e4e4df] dark:border-[#2c2c27]'
                }`}
              >
                {cand.value}
              </button>
            ))}
          </div>
        </div>

        {/* Line 2: Name + Glyph/Style + Save/Kit/Copy */}
        <div className="flex items-center gap-1.5">
          <input
            type="text"
            autoComplete="off"
            value={itemName}
            maxLength={40}
            onChange={(e) => setItemName(e.target.value)}
            placeholder={targetKind === 'symbol' ? 'Symbol name...' : 'Font style name...'}
            aria-label={targetKind === 'symbol' ? 'Symbol name' : 'Font style name'}
            className="flex-1 min-w-0 h-8 px-2.5 rounded-lg border border-[#e4e4df] dark:border-[#2c2c27] bg-[#fafafa] dark:bg-[#0e0e0d] text-xs focus:outline-none focus:ring-2 focus:ring-[#1d4ed8]"
          />

          {targetKind === 'symbol' ? (
            <input
              type="text"
              autoComplete="off"
              value={assignedGlyph}
              maxLength={8}
              onChange={(e) => setAssignedGlyph(e.target.value)}
              aria-label="Assigned copyable glyph"
              title="Copyable glyph character"
              className="font-glyph-preview w-12 h-8 px-1.5 rounded-lg border border-[#e4e4df] dark:border-[#2c2c27] bg-[#fafafa] dark:bg-[#0e0e0d] text-center text-sm focus:outline-none focus:ring-2 focus:ring-[#1d4ed8]"
            />
          ) : (
            <select
              value={chosenBaseId}
              onChange={(e) => setChosenBaseId(e.target.value)}
              aria-label="Font base style"
              className="w-28 sm:w-32 h-8 px-1.5 rounded-lg border border-[#e4e4df] dark:border-[#2c2c27] bg-[#fafafa] dark:bg-[#0e0e0d] text-[11px] focus:outline-none focus:ring-2 focus:ring-[#1d4ed8]"
            >
              {FONT_BASE_CHOICES.map((opt) => (
                <option key={opt.id} value={opt.id}>
                  {opt.label}
                </option>
              ))}
            </select>
          )}

          <button
            type="button"
            onClick={() => void handleSave()}
            className="h-8 px-2.5 sm:px-3 rounded-lg bg-[#1d4ed8] hover:bg-[#1e40af] text-white text-[11px] font-medium inline-flex items-center gap-1 shrink-0 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{targetKind === 'symbol' ? 'Save Symbol' : 'Save Font'}</span>
          </button>

          <button
            type="button"
            onClick={() =>
              onOpenKitPicker({
                kind: targetKind,
                label:
                  itemName.trim() ||
                  (targetKind === 'symbol' ? extraction.suggestedLabel : `Drawn ${baseFontName}`),
                value: targetKind === 'symbol' ? glyphValue : fontPreviewText,
              })
            }
            aria-label="Add to Kit"
            title="Add to Kit"
            className="w-8 h-8 rounded-lg border border-[#e4e4df] dark:border-[#2c2c27] inline-flex items-center justify-center shrink-0 cursor-pointer"
          >
            <BookmarkPlus className="w-3.5 h-3.5 text-[#1d4ed8] dark:text-[#60a5fa]" />
          </button>

          <button
            type="button"
            onClick={() => void handleCopy()}
            aria-label="Copy glyph"
            title="Copy"
            className="w-8 h-8 rounded-lg border border-[#e4e4df] dark:border-[#2c2c27] inline-flex items-center justify-center shrink-0 cursor-pointer"
          >
            {copied ? <Check className="w-3.5 h-3.5 text-[#15803d]" /> : <Copy className="w-3.5 h-3.5" />}
          </button>
        </div>
      </section>
    </div>
  );
}
