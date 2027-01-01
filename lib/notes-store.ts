/**
 * Local-first Notes persistence engine for Glyphink.
 *
 * Key: "gi_notes_store" (strictly capped at 50 notes, zero login required).
 * Handles QuotaExceededError silently by dropping image thumbnails before text notes.
 */

import { isQuotaExceededError, type StorageLike } from './local-store';

export const GI_NOTES_KEY = 'gi_notes_store';
export const GI_NOTES_MAX_ITEMS = 50;

export type NoteKind = 'text' | 'symbol' | 'image';

export interface NoteSourceRef {
  kind: 'device' | 'canvas' | 'history' | 'gallery';
  id?: string;
  label?: string;
}

export interface GlyphinkNote {
  id: string;
  kind: NoteKind;
  title: string;
  content: string;
  symbols: string[];
  imageUrl?: string;
  sourceRef?: NoteSourceRef;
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

export function createNoteId(): string {
  return `note_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

function sanitizeImageUrl(url: unknown): string | undefined {
  if (typeof url !== 'string') return undefined;
  const trimmed = url.trim();
  if (trimmed.startsWith('data:image/') && trimmed.length <= 240_000) {
    return trimmed;
  }
  return undefined;
}

function sanitizeSourceRef(ref: unknown): NoteSourceRef | undefined {
  if (!ref || typeof ref !== 'object') return undefined;
  const r = ref as Partial<NoteSourceRef>;
  if (r.kind !== 'device' && r.kind !== 'canvas' && r.kind !== 'history' && r.kind !== 'gallery') {
    return undefined;
  }
  return {
    kind: r.kind,
    ...(typeof r.id === 'string' && r.id ? { id: r.id.slice(0, 80) } : {}),
    ...(typeof r.label === 'string' && r.label ? { label: r.label.slice(0, 80) } : {}),
  };
}

function safeParseNotes(raw: string | null): GlyphinkNote[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const valid: GlyphinkNote[] = [];
    for (const item of parsed) {
      if (!item || typeof item !== 'object') continue;
      const n = item as Partial<GlyphinkNote>;
      if (typeof n.id !== 'string' || !n.id.trim()) continue;
      const kind: NoteKind =
        n.kind === 'symbol' || n.kind === 'image' || n.kind === 'text' ? n.kind : 'text';
      const title = typeof n.title === 'string' ? n.title.slice(0, 120) : '';
      const content = typeof n.content === 'string' ? n.content.slice(0, 4000) : '';
      const createdAt =
        typeof n.createdAt === 'number' && Number.isFinite(n.createdAt) ? n.createdAt : Date.now();
      const updatedAt =
        typeof n.updatedAt === 'number' && Number.isFinite(n.updatedAt) ? n.updatedAt : createdAt;
      const symbols = Array.isArray(n.symbols)
        ? n.symbols.map((s) => String(s || '').trim()).filter(Boolean).slice(0, 24)
        : [];
      const imageUrl = sanitizeImageUrl(n.imageUrl);
      const sourceRef = sanitizeSourceRef(n.sourceRef);

      valid.push({
        id: n.id,
        kind,
        title,
        content,
        symbols,
        ...(imageUrl ? { imageUrl } : {}),
        ...(sourceRef ? { sourceRef } : {}),
        createdAt,
        updatedAt,
      });
    }
    return valid;
  } catch {
    return [];
  }
}

export function stripNoteImage(note: GlyphinkNote): GlyphinkNote {
  if (!note.imageUrl) return note;
  const copy: GlyphinkNote = { ...note };
  delete copy.imageUrl;
  return copy;
}

function writeNotesSafely(
  storage: StorageLike,
  items: GlyphinkNote[]
): { ok: boolean; strippedImages: boolean } {
  const capped = items
    .slice()
    .sort((a, b) => b.updatedAt - a.updatedAt)
    .slice(0, GI_NOTES_MAX_ITEMS);

  try {
    storage.setItem(GI_NOTES_KEY, JSON.stringify(capped));
    return { ok: true, strippedImages: false };
  } catch (err) {
    if (!isQuotaExceededError(err)) {
      return { ok: false, strippedImages: false };
    }
  }

  // Drop newest thumbnail first while preserving text content
  if (capped.length > 0 && capped[0].imageUrl) {
    const withoutNewestImg = [stripNoteImage(capped[0]), ...capped.slice(1)];
    try {
      storage.setItem(GI_NOTES_KEY, JSON.stringify(withoutNewestImg));
      return { ok: true, strippedImages: true };
    } catch (err) {
      if (!isQuotaExceededError(err)) {
        return { ok: false, strippedImages: true };
      }
    }
  }

  // Drop ALL image thumbnails before dropping any text notes
  const textOnlyAll = capped.map(stripNoteImage);
  try {
    storage.setItem(GI_NOTES_KEY, JSON.stringify(textOnlyAll));
    return { ok: true, strippedImages: true };
  } catch (err) {
    if (!isQuotaExceededError(err)) {
      return { ok: false, strippedImages: true };
    }
  }

  // Progressively trim oldest entries only if text notes themselves exceed quota
  let trimmed = textOnlyAll;
  while (trimmed.length > 1) {
    trimmed = trimmed.slice(0, Math.max(1, Math.floor(trimmed.length * 0.75)));
    try {
      storage.setItem(GI_NOTES_KEY, JSON.stringify(trimmed));
      return { ok: true, strippedImages: true };
    } catch (err) {
      if (!isQuotaExceededError(err)) {
        return { ok: false, strippedImages: true };
      }
    }
  }

  return { ok: false, strippedImages: true };
}

export function loadNotes(storage?: StorageLike | null): GlyphinkNote[] {
  const target = storage === undefined ? getDefaultStorage() : storage;
  if (!target) return [];
  return safeParseNotes(target.getItem(GI_NOTES_KEY))
    .sort((a, b) => b.updatedAt - a.updatedAt)
    .slice(0, GI_NOTES_MAX_ITEMS);
}

export function createNote(
  input: {
    id?: string;
    kind: NoteKind;
    title?: string;
    content?: string;
    symbols?: string[];
    imageUrl?: string;
    sourceRef?: NoteSourceRef;
    now?: number;
  },
  storage?: StorageLike | null
): { note: GlyphinkNote; notes: GlyphinkNote[]; strippedImages: boolean } {
  const now = typeof input.now === 'number' ? input.now : Date.now();
  const symbols = Array.isArray(input.symbols)
    ? input.symbols.map((s) => s.trim()).filter(Boolean).slice(0, 24)
    : [];
  const imageUrl = sanitizeImageUrl(input.imageUrl);
  const cleanTitle = (input.title || '').trim().slice(0, 120);
  const cleanContent = (input.content || '').slice(0, 4000);
  const fallbackTitle =
    cleanTitle ||
    (cleanContent.trim().split(/\r?\n/)[0]?.slice(0, 48) ||
      (symbols.length > 0 ? symbols.slice(0, 4).join(' ') : 'Untitled Note'));

  const note: GlyphinkNote = {
    id: input.id || createNoteId(),
    kind: input.kind,
    title: fallbackTitle,
    content: cleanContent,
    symbols,
    ...(imageUrl ? { imageUrl } : {}),
    ...(input.sourceRef ? { sourceRef: sanitizeSourceRef(input.sourceRef) } : {}),
    createdAt: now,
    updatedAt: now,
  };

  const target = storage === undefined ? getDefaultStorage() : storage;
  if (!target) return { note, notes: [note], strippedImages: false };

  const existing = loadNotes(target).filter((item) => item.id !== note.id);
  const next = [note, ...existing].slice(0, GI_NOTES_MAX_ITEMS);
  const res = writeNotesSafely(target, next);
  return {
    note: res.strippedImages ? stripNoteImage(note) : note,
    notes: loadNotes(target),
    strippedImages: res.strippedImages,
  };
}

export function updateNote(
  id: string,
  patch: {
    title?: string;
    content?: string;
    symbols?: string[];
    imageUrl?: string | null;
    sourceRef?: NoteSourceRef | null;
    now?: number;
  },
  storage?: StorageLike | null
): GlyphinkNote[] {
  const target = storage === undefined ? getDefaultStorage() : storage;
  if (!target) return [];
  const existing = loadNotes(target);
  const now = typeof patch.now === 'number' ? patch.now : Date.now();
  const next = existing.map((item) => {
    if (item.id !== id) return item;
    const nextImage =
      patch.imageUrl === null
        ? undefined
        : patch.imageUrl !== undefined
          ? sanitizeImageUrl(patch.imageUrl)
          : item.imageUrl;
    const nextRef =
      patch.sourceRef === null
        ? undefined
        : patch.sourceRef !== undefined
          ? sanitizeSourceRef(patch.sourceRef)
          : item.sourceRef;
    const updated: GlyphinkNote = {
      ...item,
      ...(patch.title !== undefined ? { title: patch.title.trim().slice(0, 120) || item.title } : {}),
      ...(patch.content !== undefined ? { content: patch.content.slice(0, 4000) } : {}),
      ...(patch.symbols !== undefined
        ? { symbols: patch.symbols.map((s) => s.trim()).filter(Boolean).slice(0, 24) }
        : {}),
      updatedAt: now,
    };
    if (nextImage) updated.imageUrl = nextImage;
    else delete updated.imageUrl;
    if (nextRef) updated.sourceRef = nextRef;
    else delete updated.sourceRef;
    return updated;
  });
  writeNotesSafely(target, next);
  return loadNotes(target);
}

export function deleteNote(id: string, storage?: StorageLike | null): GlyphinkNote[] {
  const target = storage === undefined ? getDefaultStorage() : storage;
  if (!target) return [];
  const next = loadNotes(target).filter((item) => item.id !== id);
  writeNotesSafely(target, next);
  return loadNotes(target);
}

export function searchNotes(
  notes: GlyphinkNote[],
  query: string,
  kind?: NoteKind
): GlyphinkNote[] {
  const q = query.trim().toLowerCase();
  return notes.filter((note) => {
    if (kind && note.kind !== kind) return false;
    if (!q) return true;
    const hay = `${note.title} ${note.content} ${note.symbols.join(' ')} ${note.sourceRef?.label || ''}`.toLowerCase();
    return hay.includes(q);
  });
}
