'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BookmarkPlus,
  Camera,
  CameraOff,
  Check,
  Contrast,
  Copy,
  PenTool,
  Plus,
  RefreshCw,
  RotateCcw,
  ScanLine,
} from 'lucide-react';
import {
  applyFontStyle,
  BUILTIN_FONT_STYLES,
  type FontStyleDefinition,
} from '@/lib/font-transforms';
import {
  buildVideoStreamConstraints,
  clampContrastThreshold,
  DEFAULT_CAMERAX_SETTINGS,
  loadCameraXSettings,
  saveCameraXSettings,
  type CameraXSettings,
} from '@/lib/camerax-settings';
import {
  extractGlyphFromBitmap,
  type ExtractedGlyphResult,
} from '@/lib/glyph-extractor';
import { saveToLocalStore } from '@/lib/local-store';
import { cacheFontRecord } from '@/lib/offline-db';
import type { SymbolItem } from '@/lib/symbols-data';
import { useApp } from './AppContext';
import { GlyphSvgPreview } from './GlyphSvgPreview';
import type { PendingKitItem } from './KitPickerPopover';

type CameraStatus = 'idle' | 'starting' | 'live' | 'unavailable';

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

export function CameraXView({
  text,
  onCustomFontCreated,
  onCustomSymbolCreated,
  onOpenKitPicker,
  onSwitchToDrawPad,
}: {
  text: string;
  onCustomFontCreated: (font: FontStyleDefinition) => void;
  onCustomSymbolCreated: (symbol: SymbolItem) => void;
  onOpenKitPicker: (item: PendingKitItem) => void;
  onSwitchToDrawPad: () => void;
}) {
  const { showToast, notifyStoreChanged } = useApp();
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const [settings, setSettings] = useState<CameraXSettings>(DEFAULT_CAMERAX_SETTINGS);
  const [status, setStatus] = useState<CameraStatus>('idle');
  const [statusNote, setStatusNote] = useState<string>(
    'Point at a font or symbol to extract & save'
  );
  const [scannedGlyph, setScannedGlyph] = useState<ExtractedGlyphResult | null>(null);
  const [itemName, setItemName] = useState('');
  const [assignedGlyph, setAssignedGlyph] = useState('✦');
  const [chosenBaseId, setChosenBaseId] = useState('sansBold');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    queueMicrotask(() => setSettings(loadCameraXSettings()));
  }, []);

  const updateSettings = useCallback((patch: Partial<CameraXSettings>) => {
    setSettings((prev) => {
      const next: CameraXSettings = {
        ...prev,
        ...patch,
        contrastThreshold: clampContrastThreshold(
          patch.contrastThreshold ?? prev.contrastThreshold
        ),
      };
      saveCameraXSettings(next);
      return next;
    });
  }, []);

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        track.stop();
      }
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setStatus('idle');
    setStatusNote('Lens paused · Tap Start Lens to scan');
  }, []);

  const startCamera = useCallback(
    async (facing = settings.facing) => {
      if (
        typeof navigator === 'undefined' ||
        !navigator.mediaDevices ||
        !navigator.mediaDevices.getUserMedia
      ) {
        setStatus('unavailable');
        setStatusNote('Camera unavailable on this device · Use Draw Pad instead');
        return;
      }

      if (streamRef.current) {
        for (const track of streamRef.current.getTracks()) track.stop();
        streamRef.current = null;
      }

      setStatus('starting');
      setStatusNote('Starting scanner lens...');
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: buildVideoStreamConstraints(facing),
        });
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => {});
        }
        setStatus('live');
        setStatusNote('Align letter or symbol inside box and tap Scan');
      } catch (err) {
        setStatus('unavailable');
        const msg = err instanceof Error ? err.message : '';
        if (/denied|permission/i.test(msg)) {
          setStatusNote('Camera permission blocked · Allow camera or use Draw Pad');
        } else {
          setStatusNote('No camera hardware detected · Use Draw Pad instead');
        }
      }
    },
    [settings.facing]
  );

  useEffect(() => {
    return () => {
      if (streamRef.current) {
        for (const track of streamRef.current.getTracks()) {
          track.stop();
        }
        streamRef.current = null;
      }
    };
  }, []);

  const handleFlipLens = () => {
    const nextFacing = settings.facing === 'environment' ? 'user' : 'environment';
    updateSettings({ facing: nextFacing });
    if (status === 'live') {
      void startCamera(nextFacing);
    }
  };

  /**
   * Transient internal sampling inside the square reticle: reads pixel intensities,
   * extracts pure vector SVG glyph & symbol/font matches, and immediately discards
   * the raster frame (zero images stored or exported).
   */
  const handleScanFrame = () => {
    const video = videoRef.current;
    if (status !== 'live' || !video || video.videoWidth === 0 || video.videoHeight === 0) {
      showToast('Start Lens first to scan a symbol or font', 'info');
      return;
    }

    const side = Math.min(video.videoWidth, video.videoHeight) * 0.56;
    const sx = Math.max(0, (video.videoWidth - side) / 2);
    const sy = Math.max(0, (video.videoHeight - side) / 2);

    const scratch = document.createElement('canvas');
    scratch.width = 96;
    scratch.height = 96;
    const ctx = scratch.getContext('2d');
    if (!ctx) return;

    ctx.drawImage(video, sx, sy, side, side, 0, 0, 96, 96);
    const imgData = ctx.getImageData(0, 0, 96, 96);

    const extracted = extractGlyphFromBitmap(imgData.data, 96, 96, {
      threshold: settings.contrastThreshold,
      invert: settings.invertInk,
    });

    if (extracted.empty) {
      showToast('No clear ink detected inside frame · Adjust contrast', 'error');
      return;
    }

    setScannedGlyph(extracted);
    if (extracted.candidates[0]) {
      setAssignedGlyph(extracted.candidates[0].value);
    }
    setChosenBaseId(extracted.suggestedFont.baseStyleId);
    showToast('Glyph vector extracted! Ready to save');
  };

  const glyphValue = assignedGlyph.trim() || scannedGlyph?.candidates[0]?.value || '✦';
  const baseFontName =
    FONT_BASE_CHOICES.find((b) => b.id === chosenBaseId)?.label || 'Bold Sans';
  const samplePreviewInput = text.trim() || 'Glyphink';

  const fontPreviewText = useMemo(
    () =>
      applyFontStyle(samplePreviewInput, {
        baseStyleId: chosenBaseId,
        prefix: glyphValue ? `${glyphValue} ` : '',
        suffix: glyphValue ? ` ${glyphValue}` : '',
        separator: '',
        combiner: '',
      }),
    [samplePreviewInput, chosenBaseId, glyphValue]
  );

  const handleCopy = async () => {
    const val = settings.targetKind === 'symbol' ? glyphValue : fontPreviewText;
    try {
      await navigator.clipboard.writeText(val);
      setCopied(true);
      showToast('Copied!');
      setTimeout(() => setCopied(false), 1200);
    } catch {
      showToast('Clipboard blocked', 'error');
    }
  };

  const handleSaveExtracted = async () => {
    if (!scannedGlyph || scannedGlyph.empty) {
      showToast('Tap Scan inside CameraX first to extract a symbol or font', 'info');
      return;
    }

    const id = `camx_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;

    if (settings.targetKind === 'symbol') {
      const label = itemName.trim() || scannedGlyph.suggestedLabel || 'Scanned Symbol';
      const newSymbol: SymbolItem = {
        id,
        contentHash: id,
        value: glyphValue,
        label,
        category: 'Saved & Custom',
        keywords: `camerax scan ${label.toLowerCase()}`,
        isCommunity: true,
        source: 'custom',
        svgAsset: scannedGlyph.svgAsset,
      };

      saveToLocalStore({
        id,
        text: glyphValue,
        font: 'CameraX Glyph',
        symbols: [glyphValue],
        theme: 'CameraX Scan',
        canvas_keywords: ['camerax', 'symbol', label.toLowerCase()],
        preset: {
          kind: 'symbol',
          title: label,
          text: glyphValue,
          font: 'CameraX Glyph',
          symbols: [glyphValue],
          theme: 'CameraX Scan',
          canvas_keywords: ['camerax', 'symbol', label.toLowerCase()],
          svgAsset: scannedGlyph.svgAsset,
          source: 'upload',
        },
      });

      onCustomSymbolCreated(newSymbol);
      notifyStoreChanged();
      setItemName('');
      showToast(`Saved symbol "${label}" to Style & Library`);
      return;
    }

    const fontName = itemName.trim() || `Scanned ${baseFontName}`;
    const matchedBase =
      BUILTIN_FONT_STYLES.find((s) => s.baseStyleId === chosenBaseId) ||
      BUILTIN_FONT_STYLES[0];
    const newFont: FontStyleDefinition = {
      id,
      contentHash: id,
      name: fontName,
      category: 'Saved & Custom',
      tags: `camerax scan ${fontName.toLowerCase()} ${chosenBaseId}`,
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
      theme: 'CameraX Font',
      canvas_keywords: ['camerax', 'font', fontName.toLowerCase()],
      preset: {
        kind: 'font',
        title: fontName,
        text: samplePreviewInput,
        font: fontName,
        symbols: [glyphValue],
        theme: 'CameraX Font',
        canvas_keywords: ['camerax', 'font', fontName.toLowerCase()],
        svgAsset: scannedGlyph.svgAsset,
        fontSpec: {
          name: fontName,
          category: 'Saved & Custom',
          baseStyleId: newFont.baseStyleId,
          prefix: newFont.prefix,
          suffix: newFont.suffix,
          separator: '',
          combiner: '',
        },
        source: 'upload',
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

  const candidates = scannedGlyph?.candidates ?? [
    { value: '✦', label: 'Sparkle', score: 90 },
    { value: '★', label: 'Star', score: 85 },
    { value: '♡', label: 'Heart', score: 80 },
    { value: '→', label: 'Arrow', score: 75 },
    { value: '◈', label: 'Diamond', score: 70 },
  ];

  return (
    <div
      data-testid="camerax-workspace"
      className="flex-1 min-h-0 flex flex-col gap-1.5 sm:gap-2 overflow-hidden"
    >
      {/* Row 1: Minimal Lens Controls (no photography bloat) */}
      <div className="shrink-0 flex items-center justify-end gap-1 px-0.5">

        <div className="flex items-center gap-1 shrink-0">
          {status === 'live' ? (
            <button
              type="button"
              onClick={stopCamera}
              className="h-7 px-2 rounded-lg border border-[#fecaca] dark:border-[#7f1d1d] bg-[#fef2f2] dark:bg-[#2a1212] text-[#b91c1c] dark:text-[#fca5a5] text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer"
            >
              <CameraOff className="w-3.5 h-3.5" />
              <span>Stop</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => void startCamera()}
              className="h-7 px-2.5 rounded-lg bg-[#1d4ed8] hover:bg-[#1e40af] text-white text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer"
            >
              <Camera className="w-3.5 h-3.5" />
              <span>Start Lens</span>
            </button>
          )}

          <button
            type="button"
            onClick={handleFlipLens}
            aria-label={`Switch lens (${settings.facing === 'user' ? 'Front' : 'Rear'})`}
            title={`Switch lens (${settings.facing === 'user' ? 'Front' : 'Rear'})`}
            className="h-7 px-2 rounded-lg border border-[#e4e4df] dark:border-[#2c2c27] bg-white dark:bg-[#161614] text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer"
          >
            <RefreshCw className="w-3 h-3" />
            <span>{settings.facing === 'user' ? 'Front' : 'Rear'}</span>
          </button>

          <button
            type="button"
            onClick={() => updateSettings({ invertInk: !settings.invertInk })}
            aria-pressed={settings.invertInk}
            title="Invert light/dark ink"
            className={`h-7 px-2 rounded-lg border text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer ${
              settings.invertInk
                ? 'bg-[#111110] dark:bg-[#f4f4f0] text-white dark:text-[#111110] border-[#111110]'
                : 'border-[#e4e4df] dark:border-[#2c2c27] bg-white dark:bg-[#161614]'
            }`}
          >
            <Contrast className="w-3 h-3" />
            <span>Invert</span>
          </button>
        </div>
      </div>

      {/* Row 2: Focused Glyph Scan Viewfinder */}
      <div className="flex-1 min-h-[150px] relative rounded-2xl border border-[#e4e4df] dark:border-[#2c2c27] bg-[#111110] overflow-hidden flex items-center justify-center">
        <video
          ref={videoRef}
          autoPlay
          playsInline
          muted
          className={`w-full h-full object-cover ${
            status === 'live' ? 'opacity-100' : 'opacity-0'
          }`}
        />

        {/* Focused Glyph Scan Frame Reticle */}
        {status === 'live' && !scannedGlyph && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 flex items-center justify-center"
          >
            <div className="w-40 h-40 sm:w-52 sm:h-52 rounded-2xl border-2 border-white/85" />
          </div>
        )}

        {/* Extracted Vector Glyph Overlay (replaces photo preview — pure vector only) */}
        {scannedGlyph && !scannedGlyph.empty && (
          <div className="absolute inset-0 bg-[#fafafa] dark:bg-[#0e0e0d] flex flex-col items-center justify-center gap-2 p-3">
            <div className="w-24 h-24 sm:w-28 sm:h-28 rounded-2xl border border-[#e4e4df] dark:border-[#2c2c27] bg-white dark:bg-[#161614] flex items-center justify-center">
              <GlyphSvgPreview
                svgAsset={scannedGlyph.svgAsset}
                label="Extracted glyph"
                className="w-16 h-16 sm:w-20 sm:h-20 text-[#111110] dark:text-[#f4f4f0]"
              />
            </div>
            <button
              type="button"
              onClick={() => setScannedGlyph(null)}
              className="h-7 px-2.5 rounded-lg border border-[#e4e4df] dark:border-[#2c2c27] bg-white dark:bg-[#161614] text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Rescan</span>
            </button>
          </div>
        )}

        {/* Idle / Camera Unavailable Prompt */}
        {status !== 'live' && !scannedGlyph && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 px-4 text-center">
            <div className="w-10 h-10 rounded-xl bg-[#262622] border border-[#3a3a34] flex items-center justify-center text-[#f4f4f0]">
              <Camera className="w-5 h-5" />
            </div>
            <p className="text-xs text-[#d4d4ce] max-w-[240px] leading-snug">{statusNote}</p>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => void startCamera()}
                className="h-8 px-3 rounded-lg bg-[#1d4ed8] hover:bg-[#1e40af] text-white text-xs font-medium cursor-pointer"
              >
                {status === 'unavailable' ? 'Retry Lens' : 'Start Lens'}
              </button>
              <button
                type="button"
                onClick={onSwitchToDrawPad}
                className="h-8 px-3 rounded-lg border border-[#3a3a34] bg-[#1f1f1c] text-[#f4f4f0] text-xs font-medium inline-flex items-center gap-1 cursor-pointer"
              >
                <PenTool className="w-3.5 h-3.5" />
                <span>Draw Pad</span>
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Row 3: Compact Scan & Save Dock (Symbol or Font only — zero images saved) */}
      <section
        aria-label="CameraX glyph extraction controls"
        className="shrink-0 rounded-2xl border border-[#e4e4df] dark:border-[#2c2c27] bg-white dark:bg-[#161614] p-2 sm:p-2.5 space-y-1.5"
      >
        {/* Line 1: Ink Contrast + Scan Frame Action */}
        <div className="flex items-center gap-2">
          <label className="flex-1 min-w-0 flex items-center gap-1.5 px-2 h-8 rounded-lg border border-[#e4e4df] dark:border-[#2c2c27] bg-[#fafafa] dark:bg-[#0e0e0d]">
            <span className="text-[10px] font-semibold text-[#5a5a54] dark:text-[#a1a19a] whitespace-nowrap">
              Ink Contrast
            </span>
            <input
              type="range"
              min={70}
              max={220}
              step={5}
              value={settings.contrastThreshold}
              aria-label="Ink extraction contrast"
              onChange={(e) =>
                updateSettings({ contrastThreshold: parseInt(e.target.value, 10) })
              }
              className="flex-1 min-w-0 accent-[#1d4ed8] cursor-pointer"
            />
            <span className="text-[10px] font-mono-num w-6 text-right">
              {settings.contrastThreshold}
            </span>
          </label>

          <button
            type="button"
            onClick={handleScanFrame}
            className="h-8 px-3 rounded-lg bg-[#111110] dark:bg-[#f4f4f0] text-white dark:text-[#111110] text-[11px] font-semibold inline-flex items-center gap-1 shrink-0 cursor-pointer"
          >
            <ScanLine className="w-3.5 h-3.5" />
            <span>Scan Glyph</span>
          </button>
        </div>

        {/* Line 2: Save As Symbol vs Font + Candidate Glyphs */}
        <div className="flex flex-wrap items-center justify-between gap-1.5">
          <div className="flex items-center gap-1" role="group" aria-label="Save extracted as">
            <button
              type="button"
              aria-pressed={settings.targetKind === 'symbol'}
              onClick={() => updateSettings({ targetKind: 'symbol' })}
              className={`h-7 px-2.5 rounded-md border text-[11px] font-semibold cursor-pointer ${
                settings.targetKind === 'symbol'
                  ? 'bg-[#1d4ed8] text-white border-[#1d4ed8]'
                  : 'bg-[#fafafa] dark:bg-[#0e0e0d] border-[#e4e4df] dark:border-[#2c2c27] text-[#5a5a54] dark:text-[#a1a19a]'
              }`}
            >
              Symbol
            </button>
            <button
              type="button"
              aria-pressed={settings.targetKind === 'font'}
              onClick={() => updateSettings({ targetKind: 'font' })}
              className={`h-7 px-2.5 rounded-md border text-[11px] font-semibold cursor-pointer ${
                settings.targetKind === 'font'
                  ? 'bg-[#1d4ed8] text-white border-[#1d4ed8]'
                  : 'bg-[#fafafa] dark:bg-[#0e0e0d] border-[#e4e4df] dark:border-[#2c2c27] text-[#5a5a54] dark:text-[#a1a19a]'
              }`}
            >
              Font
            </button>
          </div>

          <div className="flex items-center gap-1">
            {candidates.slice(0, 5).map((cand) => (
              <button
                key={cand.value}
                type="button"
                title={cand.label}
                aria-label={`Assign ${cand.label}`}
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

        {/* Line 3: Name + Match/Style + Save Symbol/Font + Kit + Copy */}
        <div className="flex items-center gap-1.5">
          <input
            type="text"
            autoComplete="off"
            value={itemName}
            maxLength={40}
            onChange={(e) => setItemName(e.target.value)}
            placeholder={settings.targetKind === 'symbol' ? 'Symbol name...' : 'Font style name...'}
            aria-label={settings.targetKind === 'symbol' ? 'Scanned symbol name' : 'Scanned font name'}
            className="flex-1 min-w-0 h-8 px-2.5 rounded-lg border border-[#e4e4df] dark:border-[#2c2c27] bg-[#fafafa] dark:bg-[#0e0e0d] text-xs focus:outline-none focus:ring-2 focus:ring-[#1d4ed8]"
          />

          {settings.targetKind === 'symbol' ? (
            <input
              type="text"
              autoComplete="off"
              value={assignedGlyph}
              maxLength={8}
              onChange={(e) => setAssignedGlyph(e.target.value)}
              aria-label="Assigned glyph"
              className="font-glyph-preview w-12 h-8 px-1.5 rounded-lg border border-[#e4e4df] dark:border-[#2c2c27] bg-[#fafafa] dark:bg-[#0e0e0d] text-center text-sm focus:outline-none focus:ring-2 focus:ring-[#1d4ed8]"
            />
          ) : (
            <select
              value={chosenBaseId}
              onChange={(e) => setChosenBaseId(e.target.value)}
              aria-label="Scanned font base style"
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
            onClick={() => void handleSaveExtracted()}
            className="h-8 px-2.5 sm:px-3 rounded-lg bg-[#1d4ed8] hover:bg-[#1e40af] text-white text-[11px] font-medium inline-flex items-center gap-1 shrink-0 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{settings.targetKind === 'symbol' ? 'Save Symbol' : 'Save Font'}</span>
          </button>

          <button
            type="button"
            onClick={() =>
              onOpenKitPicker({
                kind: settings.targetKind,
                label:
                  itemName.trim() ||
                  (settings.targetKind === 'symbol'
                    ? scannedGlyph?.suggestedLabel || 'Scanned Symbol'
                    : `Scanned ${baseFontName}`),
                value: settings.targetKind === 'symbol' ? glyphValue : fontPreviewText,
              })
            }
            aria-label="Add scanned item to Kit"
            title="Add to Kit"
            className="w-8 h-8 rounded-lg border border-[#e4e4df] dark:border-[#2c2c27] inline-flex items-center justify-center shrink-0 cursor-pointer"
          >
            <BookmarkPlus className="w-3.5 h-3.5 text-[#1d4ed8] dark:text-[#60a5fa]" />
          </button>

          <button
            type="button"
            onClick={() => void handleCopy()}
            aria-label="Copy"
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
