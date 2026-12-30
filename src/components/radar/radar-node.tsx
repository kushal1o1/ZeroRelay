"use client";

import { Avatar } from "@/components/ui/avatar";
import { CheckIcon } from "@/components/ui/icons";
import type { MouseEvent } from "react";

/** While files are dragged over the radar: would this person get them? */
export type DropState = "idle" | "receiving" | "excluded";

interface RadarNodeProps {
  name: string;
  peerId?: string;
  x: number;
  y: number;
  sublabel?: string;
  selected?: boolean;
  pulse?: boolean;
  size?: "md" | "lg";
  onClick?: () => void;
  dropState?: DropState;
}

/**
 * Base radar node: an absolutely-positioned avatar + label centered on (x, y).
 */
export function RadarNode({
  name,
  peerId,
  x,
  y,
  sublabel,
  selected = false,
  pulse = false,
  size = "md",
  onClick,
  dropState = "idle",
}: RadarNodeProps) {
  const highlighted = selected || dropState === "receiving";
  const ringClass = highlighted ? "ring-accent scale-110" : "ring-white/20";

  return (
    <button
      type="button"
      onClick={(e: MouseEvent) => {
        e.stopPropagation();
        onClick?.();
      }}
      style={{ left: x, top: y }}
      className={`zr-node-in absolute flex -translate-x-1/2 -translate-y-1/2 flex-col items-center gap-1.5 outline-none transition-opacity focus-visible:opacity-80 ${
        dropState === "excluded" ? "opacity-30" : ""
      }`}
    >
      <span className="relative inline-flex items-center justify-center">
        {pulse && <span aria-hidden className="zr-pulse absolute inset-0 rounded-full bg-signal" />}
        <span
          className={`relative inline-flex rounded-full ring-2 shadow-[0_0_18px_-4px_var(--accent-glow)] transition-transform ${ringClass}`}
        >
          <Avatar name={name} peerId={peerId} size={size === "lg" ? "lg" : "md"} />
        </span>
        {dropState === "receiving" ? (
          <span className="absolute -top-5 rounded-full border border-background bg-accent px-2 py-0.5 text-[10px] font-semibold text-accent-foreground">
            Send
          </span>
        ) : (
          selected && (
            <span className="absolute -bottom-1.5 -right-1.5 grid size-5 place-items-center rounded-full border-2 border-background bg-accent text-accent-foreground">
              <CheckIcon className="size-2.5" />
            </span>
          )
        )}
      </span>
      <span className="flex flex-col items-center leading-tight">
        <span
          className="max-w-32 truncate text-xs font-medium text-foreground"
          style={{ textShadow: "var(--label-shadow)" }}
        >
          {name}
        </span>
        {sublabel &&
          (sublabel === "LAN" ? (
            <span className="zr-lan-pill mt-0.5">LAN</span>
          ) : (
            <span className="text-[10px] text-muted-foreground">{sublabel}</span>
          ))}
      </span>
    </button>
  );
}
