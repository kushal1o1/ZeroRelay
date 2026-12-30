"use client";

import { type FileSelection, readDrop } from "@/lib/folder";
import { type DragEvent, useEffect, useRef, useState } from "react";

/** Browsers repeat `dragover` several times a second for as long as a drag hovers,
 *  even if the mouse is still. Silence for this long means it ended. */
const DRAG_ENDED_MS = 1000;

/** True for files from the OS; false for dragged text, links and so on. */
const hasFiles = (data: DataTransfer | null) => Boolean(data?.types.includes("Files"));

/**
 * Makes an element accept dropped files and folders, and tracks hover state.
 * A target can have zones (e.g. the people on the radar): `zoneOf` names the
 * zone the cursor is in, or null for none.
 */
export function useDropTarget(
  onDropFiles: (selection: FileSelection, zone: string | null) => void,
  zoneOf: (e: DragEvent) => string | null = () => null,
) {
  const [isOver, setIsOver] = useState(false);
  const [zone, setZone] = useState<string | null>(null);

  const ended = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(ended.current), []);

  const hover = (e: DragEvent) => {
    if (!hasFiles(e.dataTransfer)) return;
    e.preventDefault();
    setIsOver(true);
    setZone(zoneOf(e));
    // A cancelled drag doesn't always send `dragleave`.
    clearTimeout(ended.current);
    ended.current = setTimeout(reset, DRAG_ENDED_MS);
  };
  const reset = () => {
    clearTimeout(ended.current);
    setIsOver(false);
    setZone(null);
  };

  const handlers = {
    // Moving onto a new element may fire only `dragenter`. Unless that is
    // accepted too, letting go right then makes the browser reject the drop.
    onDragEnter: hover,
    onDragOver: hover,
    onDragLeave: (e: DragEvent) => {
      // Also fires when moving onto a child, which isn't leaving.
      if (!e.currentTarget.contains(e.relatedTarget as Node | null)) reset();
    },
    onDrop: (e: DragEvent) => {
      reset();
      if (!hasFiles(e.dataTransfer)) return;
      e.preventDefault();
      const selection = readDrop(e.dataTransfer);
      if (selection.files.length || selection.folders.length) {
        onDropFiles(selection, zoneOf(e));
      }
    },
  };

  return { isOver, zone, handlers };
}

/** A file dropped outside every target would make the browser open it, leaving
 *  the app and killing running transfers. Ignore those drops instead. */
export function useIgnoreStrayDrops() {
  useEffect(() => {
    const ignore = (e: globalThis.DragEvent) => {
      if (e.defaultPrevented || !hasFiles(e.dataTransfer)) return;
      e.preventDefault();
      if (e.dataTransfer) e.dataTransfer.dropEffect = "none";
    };
    const events = ["dragenter", "dragover", "drop"] as const;
    for (const type of events) window.addEventListener(type, ignore);
    return () => {
      for (const type of events) window.removeEventListener(type, ignore);
    };
  }, []);
}
