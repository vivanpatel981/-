import test from 'node:test';
import assert from 'node:assert/strict';
import { computeVisualViewportMetrics, isTextEditableTarget } from './mobile-viewport';

test('computeVisualViewportMetrics returns zero keyboard inset when viewport matches innerHeight', () => {
  const m = computeVisualViewportMetrics({
    innerHeight: 844,
    visualHeight: 844,
    visualOffsetTop: 0,
    isInputFocused: false,
  });
  assert.deepEqual(m, {
    viewportHeightPx: 844,
    offsetTopPx: 0,
    keyboardInsetPx: 0,
    keyboardOpen: false,
  });
});

test('computeVisualViewportMetrics detects open mobile keyboard and computes inset & offset', () => {
  const m = computeVisualViewportMetrics({
    innerHeight: 844,
    visualHeight: 510,
    visualOffsetTop: 14,
    isInputFocused: true,
  });
  assert.deepEqual(m, {
    viewportHeightPx: 510,
    offsetTopPx: 14,
    keyboardInsetPx: 320,
    keyboardOpen: true,
  });
});

test('computeVisualViewportMetrics clamps negative offsets safely', () => {
  const m = computeVisualViewportMetrics({
    innerHeight: 800,
    visualHeight: 820,
    visualOffsetTop: -10,
    isInputFocused: false,
  });
  assert.deepEqual(m, {
    viewportHeightPx: 800,
    offsetTopPx: 0,
    keyboardInsetPx: 0,
    keyboardOpen: false,
  });
});

test('isTextEditableTarget identifies search inputs, text inputs, and textareas cleanly', () => {
  assert.equal(isTextEditableTarget({ tagName: 'INPUT', type: 'search' }), true);
  assert.equal(isTextEditableTarget({ tagName: 'INPUT', type: 'text' }), true);
  assert.equal(isTextEditableTarget({ tagName: 'TEXTAREA' }), true);
  assert.equal(isTextEditableTarget({ tagName: 'INPUT', type: 'checkbox' }), false);
  assert.equal(isTextEditableTarget({ tagName: 'BUTTON' }), false);
  assert.equal(isTextEditableTarget(null), false);
});
