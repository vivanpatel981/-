export interface VisualViewportSample {
  innerHeight: number;
  visualHeight: number;
  visualOffsetTop: number;
  isInputFocused: boolean;
}

export interface VisualViewportMetrics {
  viewportHeightPx: number;
  offsetTopPx: number;
  keyboardInsetPx: number;
  keyboardOpen: boolean;
}

/**
 * Pure calculation of mobile visual-viewport dimensions and soft-keyboard inset.
 * Handles both `interactive-widget=resizes-content` (layout viewport shrinks)
 * and `resizes-visual` / iOS Safari (layout viewport stays tall while visualViewport shrinks).
 */
export function computeVisualViewportMetrics(
  sample: VisualViewportSample
): VisualViewportMetrics {
  const innerHeight = Number.isFinite(sample.innerHeight) && sample.innerHeight > 0
    ? sample.innerHeight
    : 0;
  const visualHeight = Number.isFinite(sample.visualHeight) && sample.visualHeight > 0
    ? Math.min(sample.visualHeight, innerHeight || sample.visualHeight)
    : innerHeight;
  const offsetTopPx = Number.isFinite(sample.visualOffsetTop) && sample.visualOffsetTop > 0
    ? Math.round(sample.visualOffsetTop)
    : 0;

  const heightDelta = Math.max(0, innerHeight - visualHeight);
  const keyboardInsetPx = Math.max(0, Math.round(innerHeight - (visualHeight + offsetTopPx)));
  const keyboardOpen =
    heightDelta > 100 || (sample.isInputFocused && heightDelta > 60);

  return {
    viewportHeightPx: Math.round(visualHeight),
    offsetTopPx,
    keyboardInsetPx,
    keyboardOpen,
  };
}

/**
 * Returns true if the active DOM element opens a soft keyboard on mobile.
 */
export function isTextEditableTarget(target: EventTarget | null): boolean {
  if (!target || typeof target !== 'object') return false;
  const el = target as { tagName?: string; type?: string; isContentEditable?: boolean };
  if (el.isContentEditable) return true;
  const tag = (el.tagName || '').toUpperCase();
  if (tag === 'TEXTAREA') return true;
  if (tag !== 'INPUT') return false;
  const type = (el.type || 'text').toLowerCase();
  return ['text', 'search', 'email', 'url', 'tel', 'password', 'number'].includes(type);
}
