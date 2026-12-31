"use client";

import { useSyncExternalStore } from "react";
import { setCatSoundMuted, stopCatSound } from "./cat-sounds";

/** Last manually selected cat position in viewport pixels. */
export interface CatPosition {
  x: number;
  y: number;
}

export interface CatPrefs {
  visible: boolean;
  muted: boolean;
  position: CatPosition | null;
}

const STORAGE_KEY = "zerorelay-cat";

const DEFAULT_PREFS: CatPrefs = {
  visible: true,
  muted: false,
  position: null,
};

const listeners = new Set<() => void>();
const positionResetListeners = new Set<() => void>();

function normalizePosition(value: unknown): CatPosition | null {
  if (!value || typeof value !== "object") return null;
  const candidate = value as { x?: unknown; y?: unknown };
  if (
    typeof candidate.x !== "number" ||
    typeof candidate.y !== "number" ||
    !Number.isFinite(candidate.x) ||
    !Number.isFinite(candidate.y)
  ) {
    return null;
  }
  return { x: candidate.x, y: candidate.y };
}

function parsePrefs(raw: string | null): CatPrefs {
  if (!raw) return DEFAULT_PREFS;
  try {
    const parsed = JSON.parse(raw) as Partial<Record<keyof CatPrefs, unknown>>;
    return {
      visible: typeof parsed.visible === "boolean" ? parsed.visible : DEFAULT_PREFS.visible,
      muted: typeof parsed.muted === "boolean" ? parsed.muted : DEFAULT_PREFS.muted,
      position: normalizePosition(parsed.position),
    };
  } catch {
    return DEFAULT_PREFS;
  }
}

function loadPrefs(): CatPrefs {
  if (typeof window === "undefined") return DEFAULT_PREFS;
  try {
    return parsePrefs(window.localStorage.getItem(STORAGE_KEY));
  } catch {
    return DEFAULT_PREFS;
  }
}

let prefs = loadPrefs();

function persistPrefs(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // Storage can be unavailable in private/embedded contexts; the in-memory
    // setting still works for the current page.
  }
}

function emitChange(): void {
  for (const listener of listeners) listener();
}

function commitPrefs(next: CatPrefs): void {
  prefs = next;
  persistPrefs();
  emitChange();
}

if (typeof window !== "undefined") {
  setCatSoundMuted(prefs.muted);
  window.addEventListener("storage", (event) => {
    if (event.key !== STORAGE_KEY) return;
    prefs = parsePrefs(event.newValue);
    setCatSoundMuted(prefs.muted);
    emitChange();
  });
}

export function subscribeCatPrefs(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getCatPrefs(): CatPrefs {
  return prefs;
}

function getServerCatPrefs(): CatPrefs {
  return DEFAULT_PREFS;
}

export function useCatPrefs(): CatPrefs {
  return useSyncExternalStore(subscribeCatPrefs, getCatPrefs, getServerCatPrefs);
}

export function setCatVisible(visible: boolean): void {
  if (!visible) stopCatSound();
  if (prefs.visible === visible) return;
  commitPrefs({ ...prefs, visible });
}

export function setCatMuted(muted: boolean): void {
  setCatSoundMuted(muted);
  if (prefs.muted === muted) return;
  commitPrefs({ ...prefs, muted });
}

/** Persist the last manually dragged position only. */
export function saveCatPosition(position: CatPosition | null): void {
  const normalized = normalizePosition(position);
  if (!normalized && prefs.position === null) return;
  if (
    normalized &&
    prefs.position &&
    Math.abs(normalized.x - prefs.position.x) < 0.05 &&
    Math.abs(normalized.y - prefs.position.y) < 0.05
  ) {
    return;
  }
  commitPrefs({ ...prefs, position: normalized });
}

export function onCatPositionReset(listener: () => void): () => void {
  positionResetListeners.add(listener);
  return () => {
    positionResetListeners.delete(listener);
  };
}

/** Reset only the cat's position; visibility and mute preferences stay intact. */
export function resetCatPosition(): void {
  stopCatSound();
  if (prefs.position !== null) {
    commitPrefs({ ...prefs, position: null });
  }
  for (const listener of positionResetListeners) listener();
}
