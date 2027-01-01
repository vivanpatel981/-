export type CameraXFacing = 'environment' | 'user';
export type ScanTargetKind = 'symbol' | 'font';

export interface CameraXSettings {
  facing: CameraXFacing;
  targetKind: ScanTargetKind;
  contrastThreshold: number;
  invertInk: boolean;
}

export const CAMERAX_STORAGE_KEY = 'gi_camerax_settings_v2';

export const DEFAULT_CAMERAX_SETTINGS: CameraXSettings = {
  facing: 'environment',
  targetKind: 'symbol',
  contrastThreshold: 140,
  invertInk: false,
};

export function clampContrastThreshold(value: number): number {
  if (!Number.isFinite(value)) return 140;
  return Math.round(Math.max(70, Math.min(220, value)));
}

export function buildVideoStreamConstraints(facing: CameraXFacing): MediaTrackConstraints {
  return {
    facingMode: { ideal: facing },
    width: { ideal: 1280 },
    height: { ideal: 1280 },
  };
}

export function loadCameraXSettings(storage?: Pick<Storage, 'getItem'> | null): CameraXSettings {
  const target = storage ?? (typeof window !== 'undefined' ? window.localStorage : null);
  if (!target) return { ...DEFAULT_CAMERAX_SETTINGS };
  try {
    const raw = target.getItem(CAMERAX_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_CAMERAX_SETTINGS };
    const parsed = JSON.parse(raw) as Partial<CameraXSettings>;
    return {
      facing: parsed.facing === 'user' ? 'user' : 'environment',
      targetKind: parsed.targetKind === 'font' ? 'font' : 'symbol',
      contrastThreshold: clampContrastThreshold(
        parsed.contrastThreshold ?? DEFAULT_CAMERAX_SETTINGS.contrastThreshold
      ),
      invertInk: Boolean(parsed.invertInk),
    };
  } catch {
    return { ...DEFAULT_CAMERAX_SETTINGS };
  }
}

export function saveCameraXSettings(
  settings: CameraXSettings,
  storage?: Pick<Storage, 'setItem'> | null
): void {
  const target = storage ?? (typeof window !== 'undefined' ? window.localStorage : null);
  if (!target) return;
  try {
    target.setItem(CAMERAX_STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // ignore QuotaExceededError
  }
}
