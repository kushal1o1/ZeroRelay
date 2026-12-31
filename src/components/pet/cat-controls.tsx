"use client";

import { useEffect, useRef, useState } from "react";
import { resetCatPosition, setCatMuted, setCatVisible, useCatPrefs } from "./cat-store";

function PawIcon() {
  return (
    <svg
      aria-hidden="true"
      width="16"
      height="16"
      viewBox="0 0 16 16"
      fill="currentColor"
      focusable="false"
    >
      <ellipse cx="8" cy="10.6" rx="3.1" ry="2.5" />
      <ellipse cx="3.2" cy="7.1" rx="1.35" ry="1.75" transform="rotate(-18 3.2 7.1)" />
      <ellipse cx="6.1" cy="4.4" rx="1.35" ry="1.8" transform="rotate(-6 6.1 4.4)" />
      <ellipse cx="9.9" cy="4.4" rx="1.35" ry="1.8" transform="rotate(6 9.9 4.4)" />
      <ellipse cx="12.8" cy="7.1" rx="1.35" ry="1.75" transform="rotate(18 12.8 7.1)" />
    </svg>
  );
}

function SwitchButton({
  checked,
  onClick,
  label,
  ...rest
}: {
  checked: boolean;
  onClick: () => void;
  label: string;
} & Record<`data-${string}`, string | boolean>) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={onClick}
      data-state={checked ? "on" : "off"}
      {...rest}
      className={`min-h-9 min-w-[48px] rounded-md border px-2.5 py-1.5 font-mono text-[10px] font-medium leading-none tracking-wide transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
        checked
          ? "border-accent bg-accent text-accent-foreground"
          : "border-border bg-background text-muted-foreground hover:border-foreground/30 hover:text-foreground"
      }`}
    >
      {checked ? "ON" : "OFF"}
    </button>
  );
}

/**
 * Shared, compact cat settings menu. Kept in each page header so it stays
 * reachable even while the cat itself is hidden, without covering page content.
 */
export function CatControls() {
  const { visible, muted } = useCatPrefs();
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
        triggerRef.current?.focus();
      }
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  return (
    <div ref={rootRef} className="relative shrink-0" data-cat-controls="">
      <button
        ref={triggerRef}
        type="button"
        aria-label="Cat settings"
        title="Cat settings"
        aria-haspopup="dialog"
        aria-expanded={open}
        data-cat-controls-trigger=""
        onClick={() => setOpen((value) => !value)}
        className={`flex size-9 items-center justify-center rounded-lg border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
          open
            ? "border-foreground/30 bg-muted text-foreground"
            : "border-border bg-background text-muted-foreground hover:text-foreground"
        }`}
      >
        <PawIcon />
      </button>

      {open ? (
        // biome-ignore lint/a11y/useSemanticElements: anchored popover, not a modal dialog
        <div
          role="dialog"
          aria-label="Cat settings"
          className="absolute right-0 top-full z-50 mt-2 w-60 max-w-[calc(100vw-1rem)] rounded-xl border border-border bg-card p-2 text-foreground shadow-lg"
        >
          <div className="flex items-center justify-between gap-3 rounded-lg px-2 py-1">
            <span className="text-xs text-muted-foreground">Cat</span>
            <SwitchButton
              checked={visible}
              label="Cat visibility"
              onClick={() => setCatVisible(!visible)}
              data-cat-visibility-toggle=""
              data-cat-visible={visible}
            />
          </div>
          <div className="flex items-center justify-between gap-3 rounded-lg px-2 py-1">
            <span className="text-xs text-muted-foreground">Sound</span>
            <SwitchButton
              checked={!muted}
              label="Cat sound"
              onClick={() => setCatMuted(!muted)}
              data-cat-mute-toggle=""
              data-cat-muted={muted}
            />
          </div>
          <div className="my-1 h-px bg-border" />
          <button
            type="button"
            data-cat-reset-position=""
            aria-label="Reset cat position"
            onClick={() => resetCatPosition()}
            className="flex min-h-9 w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          >
            <svg
              aria-hidden="true"
              width="13"
              height="13"
              viewBox="0 0 16 16"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M3.2 6.2A5.2 5.2 0 1 1 2.8 9.4" />
              <path d="M2.4 2.8v3.7h3.7" />
            </svg>
            Reset position
          </button>
          <p className="px-2 pb-0.5 pt-1 text-[10px] leading-snug text-muted-foreground">
            Click to say hi. Drag the cat to move it.
          </p>
        </div>
      ) : null}
    </div>
  );
}
