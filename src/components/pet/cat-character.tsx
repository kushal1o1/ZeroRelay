"use client";

import {
  type CSSProperties,
  type PointerEvent as ReactPointerEvent,
  useEffect,
  useRef,
  useState,
} from "react";
import {
  CAT_ASSET_ROOT,
  type CatFacing,
  type CatState,
  type CatVariant,
  catSpriteSrc,
  catSpriteState,
} from "./cat-states";

interface CatCharacterProps {
  variant: CatVariant;
  state: CatState;
  facing: CatFacing;
  width: number;
  height: number;
  reducedMotion: boolean;
  onInteract: () => void;
  onPetEnter: () => boolean;
  onPetLeave: () => void;
  onDragStart: (downX: number, downY: number, currentX: number, currentY: number) => boolean;
  onDragMove: (clientX: number, clientY: number) => void;
  onDragEnd: () => void;
}

interface PointerGesture {
  pointerId: number;
  pointerType: string;
  startX: number;
  startY: number;
  lastX: number;
  lastY: number;
  dragging: boolean;
  petting: boolean;
  longPressTimer: number | null;
}

const inlineIdleCache = new Map<CatVariant, string>();
const inlineIdleRequests = new Map<CatVariant, Promise<string>>();

const DRAG_THRESHOLD_MOUSE = 5;
const DRAG_THRESHOLD_TOUCH = 9;
const TOUCH_PET_HOLD_MS = 420;
const CLICK_SUPPRESS_MS = 400;

/** Keep only the supplied SVG artwork, stripping its isolated <style> block. */
function sanitizeInlineIdle(markup: string): string {
  const start = markup.indexOf("<svg");
  const end = markup.lastIndexOf("</svg>");
  if (start < 0 || end < start) return "";
  const inner = markup.slice(start, end + 4);
  const cleaned = inner
    .replace(/<style>[\s\S]*?<\/style>/gi, "")
    .replace(/<title>[\s\S]*?<\/title>/gi, "");
  const bodyStart = cleaned.indexOf(">");
  if (bodyStart < 0) return "";
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 200" width="100%" height="100%" aria-hidden="true" focusable="false">${cleaned.slice(bodyStart + 1)}`;
}

function loadInlineIdle(variant: CatVariant): Promise<string> {
  const cached = inlineIdleCache.get(variant);
  if (cached) return Promise.resolve(cached);
  const pending = inlineIdleRequests.get(variant);
  if (pending) return pending;

  const request = fetch(`${CAT_ASSET_ROOT}/character/${variant}/idle.svg`)
    .then((response) => {
      if (!response.ok) throw new Error(`Cat sprite request failed: ${response.status}`);
      return response.text();
    })
    .then((text) => {
      const svg = sanitizeInlineIdle(text);
      if (!svg) throw new Error("Cat sprite markup was empty");
      inlineIdleCache.set(variant, svg);
      inlineIdleRequests.delete(variant);
      return svg;
    })
    .catch((error) => {
      inlineIdleRequests.delete(variant);
      throw error;
    });

  inlineIdleRequests.set(variant, request);
  return request;
}

function isHoverPointer(event: ReactPointerEvent<HTMLButtonElement>): boolean {
  return event.pointerType === "mouse" || event.pointerType === "pen";
}

function ariaLabelForState(state: CatState): string {
  switch (state) {
    case "sleeping":
      return "ZeroRelay cat companion. Asleep. Click to wake.";
    case "waking":
      return "ZeroRelay cat companion. Waking up.";
    case "petting":
      return "ZeroRelay cat companion. Enjoying a head rub.";
    case "noticing-food":
    case "approaching-food":
    case "eating":
      return "ZeroRelay cat companion. Enjoying a fish treat.";
    case "happy":
      return "ZeroRelay cat companion. Happy after a snack.";
    case "dragging":
      return "ZeroRelay cat companion. Moving.";
    case "stretching":
      return "ZeroRelay cat companion. Stretching.";
    case "yawning":
      return "ZeroRelay cat companion. Yawning.";
    case "grooming":
      return "ZeroRelay cat companion. Grooming.";
    case "playing":
      return "ZeroRelay cat companion. Playing.";
    case "shaking":
      return "ZeroRelay cat companion. Shaking off.";
    default:
      return "ZeroRelay cat companion. Say hi.";
  }
}

function titleForState(state: CatState): string {
  if (state === "sleeping") return "Click to wake the cat";
  if (state === "dragging") return "Dragging the cat";
  if (state === "petting") return "Enjoying a head rub";
  return "Say hi to the cat, or drag to move it";
}

/** Renders the supplied cat sprite as an accessible, clickable, draggable companion. */
export function CatCharacter({
  variant,
  state,
  facing,
  width,
  height,
  reducedMotion,
  onInteract,
  onPetEnter,
  onPetLeave,
  onDragStart,
  onDragMove,
  onDragEnd,
}: CatCharacterProps) {
  const buttonRef = useRef<HTMLButtonElement>(null);
  const gestureRef = useRef<PointerGesture | null>(null);
  const suppressClickRef = useRef(false);
  const suppressTimerRef = useRef<number | null>(null);
  const [pettingSvg, setPettingSvg] = useState<string | null>(
    () => inlineIdleCache.get(variant) ?? null,
  );
  const isPetting = state === "petting";
  const spriteState = catSpriteState(state);

  // Both colour variants are tiny, so warm them up once for instant petting.
  useEffect(() => {
    void loadInlineIdle("black").catch(() => {});
    void loadInlineIdle("white").catch(() => {});
  }, []);

  useEffect(() => {
    const cached = inlineIdleCache.get(variant);
    if (cached) {
      setPettingSvg(cached);
      return;
    }
    let cancelled = false;
    void loadInlineIdle(variant)
      .then((svg) => {
        if (!cancelled) setPettingSvg(svg);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [variant]);

  useEffect(() => {
    return () => {
      const gesture = gestureRef.current;
      if (gesture?.longPressTimer !== null && gesture?.longPressTimer !== undefined) {
        window.clearTimeout(gesture.longPressTimer);
      }
      gestureRef.current = null;
      if (suppressTimerRef.current !== null) {
        window.clearTimeout(suppressTimerRef.current);
        suppressTimerRef.current = null;
      }
    };
  }, []);

  const updatePetBias = (clientX: number) => {
    const button = buttonRef.current;
    if (!button) return;
    const rect = button.getBoundingClientRect();
    if (rect.width <= 0) return;
    const rawBias = ((clientX - (rect.left + rect.width / 2)) / (rect.width / 2)) * 1;
    let bias = Math.max(-1, Math.min(1, rawBias));
    // The whole sprite is mirrored when facing left, so mirror the local bias
    // as well to keep the head/pupils leaning toward the real cursor.
    if (facing === "left") bias = -bias;
    button.style.setProperty("--cat-pet-x", `${(bias * 1.8).toFixed(2)}px`);
    button.style.setProperty("--cat-pet-rot", `${(bias * 3.5).toFixed(2)}deg`);
  };

  const suppressNextClick = () => {
    suppressClickRef.current = true;
    if (suppressTimerRef.current !== null) {
      window.clearTimeout(suppressTimerRef.current);
    }
    suppressTimerRef.current = window.setTimeout(() => {
      suppressClickRef.current = false;
      suppressTimerRef.current = null;
    }, CLICK_SUPPRESS_MS);
  };

  const clearLongPress = (gesture: PointerGesture) => {
    if (gesture.longPressTimer !== null) {
      window.clearTimeout(gesture.longPressTimer);
      gesture.longPressTimer = null;
    }
  };

  const releaseCapture = (button: HTMLButtonElement, pointerId: number) => {
    try {
      if (button.hasPointerCapture(pointerId)) button.releasePointerCapture(pointerId);
    } catch {
      // Capture can already be gone after pointer cancellation.
    }
  };

  const finishGesture = (event: ReactPointerEvent<HTMLButtonElement>, cancelled: boolean) => {
    const gesture = gestureRef.current;
    if (!gesture || gesture.pointerId !== event.pointerId) return;
    gestureRef.current = null;
    clearLongPress(gesture);
    releaseCapture(event.currentTarget, event.pointerId);

    if (gesture.petting) {
      onPetLeave();
      suppressNextClick();
      return;
    }
    if (gesture.dragging) {
      onDragEnd();
      suppressNextClick();
      return;
    }
    if (cancelled) suppressNextClick();
  };

  const handlePointerDown = (event: ReactPointerEvent<HTMLButtonElement>) => {
    if (event.pointerType === "mouse" && event.button !== 0) return;
    if (gestureRef.current) return;
    suppressClickRef.current = false;
    if (suppressTimerRef.current !== null) {
      window.clearTimeout(suppressTimerRef.current);
      suppressTimerRef.current = null;
    }

    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      // Some embedded browsers do not support pointer capture.
    }

    const gesture: PointerGesture = {
      pointerId: event.pointerId,
      pointerType: event.pointerType,
      startX: event.clientX,
      startY: event.clientY,
      lastX: event.clientX,
      lastY: event.clientY,
      dragging: false,
      petting: false,
      longPressTimer: null,
    };
    gestureRef.current = gesture;

    // Touch has no hover: holding a finger still petters the cat, while moving
    // the finger past the threshold starts a drag instead.
    if (event.pointerType === "touch") {
      gesture.longPressTimer = window.setTimeout(() => {
        const current = gestureRef.current;
        if (!current || current !== gesture || current.dragging || current.petting) return;
        current.longPressTimer = null;
        updatePetBias(current.lastX);
        if (onPetEnter()) {
          current.petting = true;
          suppressNextClick();
        }
      }, TOUCH_PET_HOLD_MS);
    }
  };

  const handlePointerMove = (event: ReactPointerEvent<HTMLButtonElement>) => {
    const gesture = gestureRef.current;
    if (!gesture || gesture.pointerId !== event.pointerId) {
      if (state === "petting" && isHoverPointer(event)) updatePetBias(event.clientX);
      return;
    }

    gesture.lastX = event.clientX;
    gesture.lastY = event.clientY;

    if (gesture.petting) {
      updatePetBias(event.clientX);
      return;
    }

    const dx = event.clientX - gesture.startX;
    const dy = event.clientY - gesture.startY;
    const distance = Math.hypot(dx, dy);
    const threshold = gesture.pointerType === "touch" ? DRAG_THRESHOLD_TOUCH : DRAG_THRESHOLD_MOUSE;

    if (!gesture.dragging && distance > threshold) {
      clearLongPress(gesture);
      gesture.dragging = onDragStart(gesture.startX, gesture.startY, event.clientX, event.clientY);
      if (gesture.dragging) suppressNextClick();
      return;
    }

    if (gesture.dragging) {
      onDragMove(event.clientX, event.clientY);
    }
  };

  const handlePointerUp = (event: ReactPointerEvent<HTMLButtonElement>) => {
    finishGesture(event, false);
  };

  const handlePointerCancel = (event: ReactPointerEvent<HTMLButtonElement>) => {
    if (gestureRef.current?.pointerId === event.pointerId) {
      finishGesture(event, true);
      return;
    }
    if (isHoverPointer(event)) onPetLeave();
  };

  const handleLostPointerCapture = (event: ReactPointerEvent<HTMLButtonElement>) => {
    if (gestureRef.current?.pointerId === event.pointerId) {
      finishGesture(event, true);
    }
  };

  const handlePointerEnter = (event: ReactPointerEvent<HTMLButtonElement>) => {
    if (!isHoverPointer(event)) return;
    if (gestureRef.current?.dragging) return;
    updatePetBias(event.clientX);
    onPetEnter();
  };

  const handlePointerLeave = (event: ReactPointerEvent<HTMLButtonElement>) => {
    if (!isHoverPointer(event)) return;
    if (gestureRef.current) return;
    onPetLeave();
  };

  const handleClick = () => {
    if (suppressClickRef.current) {
      suppressClickRef.current = false;
      if (suppressTimerRef.current !== null) {
        window.clearTimeout(suppressTimerRef.current);
        suppressTimerRef.current = null;
      }
      return;
    }
    onInteract();
  };

  const flip: CSSProperties | undefined =
    facing === "left" ? { transform: "scaleX(-1)" } : undefined;

  return (
    <button
      ref={buttonRef}
      type="button"
      onClick={handleClick}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerCancel}
      onLostPointerCapture={handleLostPointerCapture}
      onPointerEnter={handlePointerEnter}
      onPointerLeave={handlePointerLeave}
      onContextMenu={(event) => event.preventDefault()}
      aria-label={ariaLabelForState(state)}
      title={titleForState(state)}
      data-cat-state={state}
      className={`cat-character pointer-events-auto block touch-none select-none rounded-2xl bg-transparent p-0 outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-background ${
        state === "dragging" ? "cursor-grabbing" : "cursor-grab"
      }`}
      style={{
        width,
        height,
        WebkitTapHighlightColor: "transparent",
      }}
    >
      <span
        aria-hidden="true"
        className="block h-full w-full"
        style={{
          ...flip,
          transition: reducedMotion ? undefined : "transform 140ms ease-out",
        }}
      >
        <span className="cat-look-layer block h-full w-full">
          {isPetting && pettingSvg ? (
            <span
              className="cat-petting-svg block h-full w-full"
              // Supplied local cat artwork with only its isolated <style> stripped.
              // biome-ignore lint/security/noDangerouslySetInnerHtml: trusted first-party asset
              dangerouslySetInnerHTML={{ __html: pettingSvg }}
            />
          ) : (
            <img
              key={`${variant}-${spriteState}`}
              src={catSpriteSrc(variant, spriteState)}
              alt=""
              width={width}
              height={height}
              draggable={false}
              className="cat-sprite block h-full w-full select-none"
            />
          )}
        </span>
      </span>
    </button>
  );
}
