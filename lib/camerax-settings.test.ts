import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildVideoStreamConstraints,
  clampContrastThreshold,
  DEFAULT_CAMERAX_SETTINGS,
  loadCameraXSettings,
  saveCameraXSettings,
} from './camerax-settings';

test('clampContrastThreshold keeps threshold inside safe ink extraction range', () => {
  assert.equal(clampContrastThreshold(10), 70);
  assert.equal(clampContrastThreshold(145.6), 146);
  assert.equal(clampContrastThreshold(300), 220);
  assert.equal(clampContrastThreshold(Number.NaN), 140);
});

test('buildVideoStreamConstraints sets ideal square scan bounds and facing mode', () => {
  const rear = buildVideoStreamConstraints('environment');
  assert.deepEqual(rear.facingMode, { ideal: 'environment' });
  assert.deepEqual(rear.width, { ideal: 1280 });
  assert.deepEqual(rear.height, { ideal: 1280 });
});

test('loadCameraXSettings recovers safely from corrupt JSON and persists scan preferences', () => {
  const map = new Map<string, string>();
  const storage = {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => {
      map.set(k, v);
    },
  };

  map.set('gi_camerax_settings_v2', '{broken');
  assert.deepEqual(loadCameraXSettings(storage), DEFAULT_CAMERAX_SETTINGS);

  const next = {
    facing: 'user' as const,
    targetKind: 'font' as const,
    contrastThreshold: 175,
    invertInk: true,
  };
  saveCameraXSettings(next, storage);
  assert.deepEqual(loadCameraXSettings(storage), next);
});
