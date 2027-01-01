/**
 * Reusable saved style & symbol Kits persistence engine for Glyphink.
 *
 * Key: "gi_kits_store" (capped at 50 kits, safe JSON parse guards, silent QuotaExceededError).
 */

import { isQuotaExceededError, type StorageLike } from './local-store';

export const GI_KITS_KEY = 'gi_kits_store';
export const GI_KITS_MAX_ITEMS = 50;

export type KitItemKind = 'font' | 'symbol' | 'text';

export interface KitFontStyleMeta {
  baseStyleId: string;
  prefix: string;
  suffix: string;
  separator: string;
  combiner: string;
}

export interface KitItem {
  id: string;
  kind: KitItemKind;
  label: string;
  value: string;
  fontStyleId?: string;
  fontFamily?: string;
  styleMeta?: KitFontStyleMeta;
  createdAt: number;
}

export interface GlyphinkKit {
  id: string;
  name: string;
  pinned: boolean;
  items: KitItem[];
  createdAt: number;
  updatedAt: number;
}

function getDefaultStorage(): StorageLike | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export function createKitId(prefix = 'kit'): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

function sanitizeKitItem(raw: unknown): KitItem | null {
  if (!raw || typeof raw !== 'object') return null;
  const i = raw as Partial<KitItem>;
  if (typeof i.value !== 'string' || !i.value.trim()) return null;
  const kind: KitItemKind =
    i.kind === 'font' || i.kind === 'symbol' || i.kind === 'text' ? i.kind : 'text';
  const styleMeta =
    i.styleMeta &&
    typeof i.styleMeta === 'object' &&
    typeof i.styleMeta.baseStyleId === 'string'
      ? {
          baseStyleId: String(i.styleMeta.baseStyleId || 'plain'),
          prefix: String(i.styleMeta.prefix || ''),
          suffix: String(i.styleMeta.suffix || ''),
          separator: String(i.styleMeta.separator || ''),
          combiner: String(i.styleMeta.combiner || ''),
        }
      : undefined;

  return {
    id: typeof i.id === 'string' && i.id.trim() ? i.id : createKitId('kitem'),
    kind,
    label: typeof i.label === 'string' && i.label.trim() ? i.label.slice(0, 80) : i.value.slice(0, 40),
    value: i.value.slice(0, 1000),
    ...(typeof i.fontStyleId === 'string' && i.fontStyleId ? { fontStyleId: i.fontStyleId } : {}),
    ...(typeof i.fontFamily === 'string' && i.fontFamily ? { fontFamily: i.fontFamily } : {}),
    ...(styleMeta ? { styleMeta } : {}),
    createdAt: typeof i.createdAt === 'number' && Number.isFinite(i.createdAt) ? i.createdAt : Date.now(),
  };
}

function sortKits(kits: GlyphinkKit[]): GlyphinkKit[] {
  return kits.slice().sort((a, b) => {
    if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
    return b.updatedAt - a.updatedAt;
  });
}

function safeParseKits(raw: string | null): GlyphinkKit[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const valid: GlyphinkKit[] = [];
    for (const entry of parsed) {
      if (!entry || typeof entry !== 'object') continue;
      const k = entry as Partial<GlyphinkKit>;
      if (typeof k.id !== 'string' || !k.id.trim() || typeof k.name !== 'string' || !k.name.trim()) {
        continue;
      }
      const items = Array.isArray(k.items)
        ? k.items.map(sanitizeKitItem).filter((x): x is KitItem => Boolean(x)).slice(0, 80)
        : [];
      const createdAt =
        typeof k.createdAt === 'number' && Number.isFinite(k.createdAt) ? k.createdAt : Date.now();
      const updatedAt =
        typeof k.updatedAt === 'number' && Number.isFinite(k.updatedAt) ? k.updatedAt : createdAt;

      valid.push({
        id: k.id,
        name: k.name.trim().slice(0, 64),
        pinned: Boolean(k.pinned),
        items,
        createdAt,
        updatedAt,
      });
    }
    return sortKits(valid).slice(0, GI_KITS_MAX_ITEMS);
  } catch {
    return [];
  }
}

function writeKitsSafely(storage: StorageLike, kits: GlyphinkKit[]): boolean {
  const ordered = sortKits(kits).slice(0, GI_KITS_MAX_ITEMS);
  try {
    storage.setItem(GI_KITS_KEY, JSON.stringify(ordered));
    return true;
  } catch (err) {
    if (!isQuotaExceededError(err)) return false;
  }

  let trimmed = ordered.slice();
  while (trimmed.length > 1) {
    // Prefer dropping unpinned oldest kits at the tail first
    trimmed = trimmed.slice(0, Math.max(1, Math.floor(trimmed.length * 0.75)));
    try {
      storage.setItem(GI_KITS_KEY, JSON.stringify(trimmed));
      return true;
    } catch (err) {
      if (!isQuotaExceededError(err)) return false;
    }
  }
  return false;
}

export function loadKits(storage?: StorageLike | null): GlyphinkKit[] {
  const target = storage === undefined ? getDefaultStorage() : storage;
  if (!target) return [];
  return safeParseKits(target.getItem(GI_KITS_KEY));
}

export function createKit(
  input: {
    id?: string;
    name: string;
    pinned?: boolean;
    items?: Array<Omit<KitItem, 'id' | 'createdAt'> & { id?: string; createdAt?: number }>;
    now?: number;
  },
  storage?: StorageLike | null
): { kit: GlyphinkKit; kits: GlyphinkKit[] } {
  const now = typeof input.now === 'number' ? input.now : Date.now();
  const cleanName = input.name.trim().slice(0, 64) || 'Untitled Kit';
  const cleanItems = (input.items || [])
    .map((item) => sanitizeKitItem({ ...item, createdAt: item.createdAt ?? now }))
    .filter((x): x is KitItem => Boolean(x));

  const kit: GlyphinkKit = {
    id: input.id || createKitId('kit'),
    name: cleanName,
    pinned: Boolean(input.pinned),
    items: cleanItems,
    createdAt: now,
    updatedAt: now,
  };

  const target = storage === undefined ? getDefaultStorage() : storage;
  if (!target) return { kit, kits: [kit] };

  const existing = loadKits(target).filter((k) => k.id !== kit.id);
  const next = sortKits([kit, ...existing]).slice(0, GI_KITS_MAX_ITEMS);
  writeKitsSafely(target, next);
  return { kit, kits: loadKits(target) };
}

export function renameKit(
  kitId: string,
  newName: string,
  storage?: StorageLike | null,
  now = Date.now()
): GlyphinkKit[] {
  const clean = newName.trim().slice(0, 64);
  const target = storage === undefined ? getDefaultStorage() : storage;
  if (!target) return [];
  if (!clean) return loadKits(target);

  const next = loadKits(target).map((k) =>
    k.id === kitId ? { ...k, name: clean, updatedAt: now } : k
  );
  writeKitsSafely(target, next);
  return loadKits(target);
}

export function togglePinKit(
  kitId: string,
  storage?: StorageLike | null,
  now = Date.now()
): GlyphinkKit[] {
  const target = storage === undefined ? getDefaultStorage() : storage;
  if (!target) return [];
  const next = loadKits(target).map((k) =>
    k.id === kitId ? { ...k, pinned: !k.pinned, updatedAt: now } : k
  );
  writeKitsSafely(target, next);
  return loadKits(target);
}

export function deleteKit(kitId: string, storage?: StorageLike | null): GlyphinkKit[] {
  const target = storage === undefined ? getDefaultStorage() : storage;
  if (!target) return [];
  const next = loadKits(target).filter((k) => k.id !== kitId);
  writeKitsSafely(target, next);
  return loadKits(target);
}

export function addItemToKit(
  kitId: string,
  item: Omit<KitItem, 'id' | 'createdAt'> & { id?: string; createdAt?: number },
  storage?: StorageLike | null,
  now = Date.now()
): GlyphinkKit[] {
  const target = storage === undefined ? getDefaultStorage() : storage;
  if (!target) return [];
  const cleanItem = sanitizeKitItem({ ...item, createdAt: item.createdAt ?? now });
  if (!cleanItem) return loadKits(target);

  const next = loadKits(target).map((kit) => {
    if (kit.id !== kitId) return kit;
    // Deduplicate identical (kind + label + value) while updating order cleanly
    const deduped = kit.items.filter(
      (existing) =>
        !(
          existing.kind === cleanItem.kind &&
          existing.value === cleanItem.value &&
          existing.label === cleanItem.label
        )
    );
    return {
      ...kit,
      items: [cleanItem, ...deduped].slice(0, 80),
      updatedAt: now,
    };
  });
  writeKitsSafely(target, next);
  return loadKits(target);
}

export function removeItemFromKit(
  kitId: string,
  itemId: string,
  storage?: StorageLike | null,
  now = Date.now()
): GlyphinkKit[] {
  const target = storage === undefined ? getDefaultStorage() : storage;
  if (!target) return [];
  const next = loadKits(target).map((kit) =>
    kit.id === kitId
      ? {
          ...kit,
          items: kit.items.filter((item) => item.id !== itemId),
          updatedAt: now,
        }
      : kit
  );
  writeKitsSafely(target, next);
  return loadKits(target);
}

export function moveKitItem(
  kitId: string,
  itemId: string,
  direction: 'up' | 'down',
  storage?: StorageLike | null,
  now = Date.now()
): GlyphinkKit[] {
  const target = storage === undefined ? getDefaultStorage() : storage;
  if (!target) return [];
  const next = loadKits(target).map((kit) => {
    if (kit.id !== kitId) return kit;
    const idx = kit.items.findIndex((i) => i.id === itemId);
    if (idx === -1) return kit;
    const targetIdx = direction === 'up' ? idx - 1 : idx + 1;
    if (targetIdx < 0 || targetIdx >= kit.items.length) return kit;
    const reordered = kit.items.slice();
    const [picked] = reordered.splice(idx, 1);
    reordered.splice(targetIdx, 0, picked);
    return { ...kit, items: reordered, updatedAt: now };
  });
  writeKitsSafely(target, next);
  return loadKits(target);
}

export function searchKits(kits: GlyphinkKit[], query: string): GlyphinkKit[] {
  const q = query.trim().toLowerCase();
  if (!q) return kits;
  return kits.filter((kit) => {
    if (kit.name.toLowerCase().includes(q)) return true;
    return kit.items.some((item) =>
      `${item.label} ${item.value} ${item.kind}`.toLowerCase().includes(q)
    );
  });
}

export const GI_KITS_SEEDED_KEY = 'gi_kits_seeded';

export interface StarterKitTemplate {
  id: string;
  name: string;
  pinned: boolean;
  items: Array<Omit<KitItem, 'id' | 'createdAt'>>;
}

export const STARTER_KIT_TEMPLATES: ReadonlyArray<StarterKitTemplate> = [
  {
    id: 'starter_daily_bio',
    name: 'Daily Bio',
    pinned: true,
    items: [
      {
        kind: 'font',
        label: 'Sparkle Frame',
        value: '✧ ˚ · 𝓒𝓻𝓮𝓪𝓽𝓸𝓻 · ˚ ✧',
        fontStyleId: 'sparkleFrame',
      },
      {
        kind: 'symbol',
        label: 'Clean Divider',
        value: '✦ ────────── ✦',
      },
      {
        kind: 'text',
        label: 'Bio Tagline',
        value: '📍 New Delhi · Design & Typography\n✦ Open for collabs',
      },
    ],
  },
  {
    id: 'starter_reel_titles',
    name: 'Reel Titles',
    pinned: false,
    items: [
      {
        kind: 'font',
        label: 'Bold Sans Hook',
        value: '𝗪𝗮𝘁𝗰𝗵 𝘁𝗶𝗹𝗹 𝘁𝗵𝗲 𝗲𝗻𝗱',
        fontStyleId: 'sansBold',
      },
      {
        kind: 'font',
        label: 'Small Caps Subtitle',
        value: 'sᴀᴠᴇ ᴛʜɪs ꜰᴏʀ ʟᴀᴛᴇʀ',
        fontStyleId: 'smallCaps',
      },
      {
        kind: 'symbol',
        label: 'CTA Pointer',
        value: '→ Follow for daily drops ✦',
      },
    ],
  },
  {
    id: 'starter_gaming_symbols',
    name: 'Gaming Symbols',
    pinned: false,
    items: [
      {
        kind: 'font',
        label: 'Clan Header',
        value: '【 𝗔𝗣𝗘𝗫 𝗦𝗤𝗨𝗔𝗗 】',
        fontStyleId: 'royalBracket',
      },
      {
        kind: 'symbol',
        label: 'Squad Tag Icons',
        value: '♛ · ⌖ · ⚡ · ★ · ツ',
      },
      {
        kind: 'font',
        label: 'Mystic Nickname',
        value: '◆ 𝕾𝖍𝖆𝖉𝖔𝖜 ◆',
        fontStyleId: 'diamondTag',
      },
    ],
  },
];

/**
 * Seeds the 3 default starter template kits on a user's first visit
 * (if gi_kits_store is empty and gi_kits_seeded has not been recorded yet).
 */
export function ensureStarterKits(storage?: StorageLike | null, now = Date.now()): GlyphinkKit[] {
  const target = storage === undefined ? getDefaultStorage() : storage;
  if (!target) return [];

  const existing = loadKits(target);
  if (existing.length > 0) {
    try {
      target.setItem(GI_KITS_SEEDED_KEY, '1');
    } catch {
      // ignore storage errors
    }
    return existing;
  }

  try {
    if (target.getItem(GI_KITS_SEEDED_KEY) === '1') {
      return existing;
    }
  } catch {
    // ignore storage errors
  }

  const seeded: GlyphinkKit[] = STARTER_KIT_TEMPLATES.map((tpl, idx) => ({
    id: tpl.id,
    name: tpl.name,
    pinned: tpl.pinned,
    createdAt: now - idx * 1000,
    updatedAt: now - idx * 1000,
    items: tpl.items.map((item, itemIdx) => ({
      ...item,
      id: `${tpl.id}_item_${itemIdx}`,
      createdAt: now - idx * 1000 - itemIdx,
    })),
  }));

  writeKitsSafely(target, seeded);
  try {
    target.setItem(GI_KITS_SEEDED_KEY, '1');
  } catch {
    // ignore storage errors
  }
  return loadKits(target);
}

