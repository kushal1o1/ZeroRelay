"use client";

import { useTheme } from "@/hooks/use-theme";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { CatCharacter } from "./cat-character";
import { type CatArea, CatController, type CatFood } from "./cat-controller";
import { disposeCatSound, playCatSound, stopCatSound } from "./cat-sounds";
import {
  CAT_FOOD_SRC,
  CAT_SPRITE_SRCS,
  type CatFacing,
  type CatState,
  canFeedInState,
  catVariantForTheme,
  isReaction,
} from "./cat-states";
import { getCatPrefs, onCatPositionReset, saveCatPosition, useCatPrefs } from "./cat-store";

const SPRITE_RATIO = 200 / 240;
const FISH_RATIO = 48 / 80;
const CAT_WIDTH_REGULAR = 104;
const CAT_WIDTH_COMPACT = 80;
const COMPACT_BREAKPOINT = 640;

const REDUCED_MOTION_QUERY = "(prefers-reduced-motion: reduce)";

/** Page controls the cat should avoid sitting on top of (it still passes over them). */
const INTERACTIVE_SELECTOR = [
  "a[href]",
  "button",
  "input",
  "textarea",
  "select",
  "label",
  "[contenteditable='true']",
  "[role='button']",
  "[role='link']",
  "[role='menuitem']",
  "[role='tab']",
  "[role='option']",
  "[tabindex]:not([tabindex='-1'])",
].join(",");

/** Sample points across the cat's silhouette inside its 240x200 sprite box. */
const SPOT_SAMPLE_X = [0.25, 0.5, 0.7] as const;
const SPOT_SAMPLE_Y = [0.3, 0.55, 0.8] as const;

/**
 * Hit-test the page under a proposed cat position so it settles on free space
 * instead of covering buttons, links or inputs (e.g. the mobile composer).
 */
function isCatSpotClear(
  stage: HTMLElement,
  x: number,
  y: number,
  width: number,
  height: number,
): boolean {
  for (const fx of SPOT_SAMPLE_X) {
    for (const fy of SPOT_SAMPLE_Y) {
      const px = x + width * fx;
      const py = y + height * fy;
      if (px < 0 || py < 0 || px >= window.innerWidth || py >= window.innerHeight) continue;
      // elementsFromPoint lists the whole stack under the cat, so the first
      // element outside the cat stage is the topmost thing the page would hit.
      const target = document.elementsFromPoint(px, py).find((el) => !stage.contains(el));
      if (target?.closest(INTERACTIVE_SELECTOR)) return false;
    }
  }
  return true;
}

function catSizeForViewport(viewportWidth: number): { width: number; height: number } {
  const width = viewportWidth < COMPACT_BREAKPOINT ? CAT_WIDTH_COMPACT : CAT_WIDTH_REGULAR;
  return { width, height: Math.round(width * SPRITE_RATIO) };
}

function subscribeReducedMotion(onChange: () => void): () => void {
  const media = window.matchMedia(REDUCED_MOTION_QUERY);
  media.addEventListener("change", onChange);
  return () => media.removeEventListener("change", onChange);
}

function getReducedMotion(): boolean {
  if (typeof window === "undefined") return false;
  return window.matchMedia(REDUCED_MOTION_QUERY).matches;
}

function useReducedMotion(): boolean {
  return useSyncExternalStore(subscribeReducedMotion, getReducedMotion, () => false);
}

/**
 * Measure the fixed stage (which carries the safe-area padding) so the cat's
 * bounds match the exact viewport space it is positioned in.
 */
function measureArea(stage: HTMLDivElement): CatArea {
  const rect = stage.getBoundingClientRect();
  const style = window.getComputedStyle(stage);
  const size = catSizeForViewport(rect.width);
  return {
    width: rect.width,
    height: rect.height,
    catWidth: size.width,
    catHeight: size.height,
    insetTop: Number.parseFloat(style.paddingTop) || 0,
    insetRight: Number.parseFloat(style.paddingRight) || 0,
    insetBottom: Number.parseFloat(style.paddingBottom) || 0,
    insetLeft: Number.parseFloat(style.paddingLeft) || 0,
  };
}

function playSoundForState(state: CatState): void {
  if (isReaction(state)) {
    playCatSound("meow");
    return;
  }
  switch (state) {
    case "waking":
      playCatSound("wake-up");
      break;
    case "eating":
      playCatSound("eating");
      break;
    case "happy":
      playCatSound("happy-meow");
      break;
    case "sleeping":
      playCatSound("sleeping");
      break;
    default:
      break;
  }
}

const INITIAL_SIZE = {
  width: CAT_WIDTH_REGULAR,
  height: Math.round(CAT_WIDTH_REGULAR * SPRITE_RATIO),
};

/**
 * Viewport-level cat companion. Visibility is global: turning it off unmounts
 * the runtime completely (controller, timers, rAF, listeners, audio, artwork).
 * Visibility, mute and manual position persist through cat-store.
 */
export function InteractiveCat() {
  const { visible } = useCatPrefs();
  const [mounted, setMounted] = useState(false);

  useEffect(() => setMounted(true), []);

  if (!mounted || !visible) return null;
  return <CatRuntime />;
}

function CatRuntime() {
  const { theme } = useTheme();
  const variant = catVariantForTheme(theme);
  const reducedMotion = useReducedMotion();

  const stageRef = useRef<HTMLDivElement>(null);
  const positionRef = useRef<HTMLDivElement>(null);
  const feedButtonRef = useRef<HTMLButtonElement>(null);
  const controllerRef = useRef<CatController | null>(null);
  const preloadedRef = useRef<HTMLImageElement[]>([]);
  const lastPosRef = useRef({ x: 0, y: 0 });
  const dragOffsetRef = useRef({ x: 0, y: 0 });
  const sizeRef = useRef(INITIAL_SIZE);

  const [ready, setReady] = useState(false);
  const [visual, setVisual] = useState<{ state: CatState; facing: CatFacing }>({
    state: "idle",
    facing: "right",
  });
  const [food, setFood] = useState<CatFood | null>(null);
  const [size, setSize] = useState<{ width: number; height: number }>(INITIAL_SIZE);

  const feedDisabled = !canFeedInState(visual.state);

  // Preload every sprite for both variants (and the fish) so pose swaps and
  // theme changes are instant.
  useEffect(() => {
    const images = [...CAT_SPRITE_SRCS, CAT_FOOD_SRC].map((src) => {
      const image = new Image();
      image.src = src;
      return image;
    });
    preloadedRef.current = images;
    return () => {
      preloadedRef.current = [];
    };
  }, []);

  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;

    const applyPosition = (x: number, y: number) => {
      lastPosRef.current = { x, y };
      const node = positionRef.current;
      if (node) {
        const px = Math.round(x * 10) / 10;
        const py = Math.round(y * 10) / 10;
        node.style.transform = `translate3d(${px}px, ${py}px, 0)`;

        // Keep the small feed pill inside the viewport by aligning it to the
        // side of the cat that has room (left half -> left edge, right -> right).
        const side = x + sizeRef.current.width / 2 < window.innerWidth / 2 ? "left" : "right";
        if (node.dataset.side !== side) node.dataset.side = side;
        const button = feedButtonRef.current;
        if (button) {
          if (side === "left") {
            button.style.left = "0";
            button.style.right = "auto";
          } else {
            button.style.left = "auto";
            button.style.right = "0";
          }
        }
      }
    };

    const applyLook = (x: number, y: number) => {
      const node = positionRef.current;
      if (!node) return;
      node.style.setProperty("--cat-look-x", `${(x * 1.6).toFixed(2)}px`);
      node.style.setProperty("--cat-look-y", `${(y * 0.8).toFixed(2)}px`);
      node.style.setProperty("--cat-look-rot", `${(x * 1.5).toFixed(2)}deg`);
    };

    const controller = new CatController({
      onStateChange: (state, facing) => {
        setVisual((prev) =>
          prev.state === state && prev.facing === facing ? prev : { state, facing },
        );
      },
      onStateEnter: (state) => {
        if (state === "dragging") {
          stopCatSound();
          return;
        }
        playSoundForState(state);
      },
      onPositionChange: applyPosition,
      onFoodChange: setFood,
      onLookChange: applyLook,
      isSpotClear: (x, y, width, height) => isCatSpotClear(stage, x, y, width, height),
    });
    controllerRef.current = controller;

    const syncArea = (): CatArea => {
      const area = measureArea(stage);
      sizeRef.current = { width: area.catWidth, height: area.catHeight };
      setSize((prev) =>
        prev.width === area.catWidth && prev.height === area.catHeight
          ? prev
          : { width: area.catWidth, height: area.catHeight },
      );
      return area;
    };

    controller.start(syncArea(), getCatPrefs().position);
    setReady(true);

    const handleResize = () => {
      controller.setArea(syncArea());
      applyPosition(lastPosRef.current.x, lastPosRef.current.y);
    };
    window.addEventListener("resize", handleResize);
    window.addEventListener("orientationchange", handleResize);
    window.visualViewport?.addEventListener("resize", handleResize);

    const resizeObserver = new ResizeObserver(handleResize);
    resizeObserver.observe(stage);

    const handlePointerMove = (event: PointerEvent) => {
      if (event.pointerType === "touch") {
        controller.clearPointer();
        return;
      }
      controller.setPointer(event.clientX, event.clientY);
    };
    const handlePointerLeave = () => controller.clearPointer();
    const handleWindowBlur = () => controller.clearPointer();
    window.addEventListener("pointermove", handlePointerMove, { passive: true });
    document.documentElement.addEventListener("pointerleave", handlePointerLeave);
    window.addEventListener("blur", handleWindowBlur);

    const unsubscribeReset = onCatPositionReset(() => {
      stopCatSound();
      controller.resetPosition();
    });

    return () => {
      unsubscribeReset();
      window.removeEventListener("resize", handleResize);
      window.removeEventListener("orientationchange", handleResize);
      window.visualViewport?.removeEventListener("resize", handleResize);
      window.removeEventListener("pointermove", handlePointerMove);
      document.documentElement.removeEventListener("pointerleave", handlePointerLeave);
      window.removeEventListener("blur", handleWindowBlur);
      resizeObserver.disconnect();
      controller.destroy();
      controllerRef.current = null;
    };
  }, []);

  useEffect(() => () => disposeCatSound(), []);

  const handleInteract = useCallback(() => {
    controllerRef.current?.interact();
  }, []);

  const handlePetEnter = useCallback((): boolean => {
    return controllerRef.current?.startPetting() ?? false;
  }, []);

  const handlePetLeave = useCallback(() => {
    controllerRef.current?.stopPetting();
  }, []);

  const handleFeed = useCallback(() => {
    controllerRef.current?.feed();
  }, []);

  const handleDragStart = useCallback(
    (downX: number, downY: number, currentX: number, currentY: number): boolean => {
      const controller = controllerRef.current;
      if (!controller) return false;
      const origin = lastPosRef.current;
      const offset = { x: downX - origin.x, y: downY - origin.y };
      if (!controller.startDrag()) return false;
      dragOffsetRef.current = offset;
      controller.moveDrag(currentX - offset.x, currentY - offset.y);
      return true;
    },
    [],
  );

  const handleDragMove = useCallback((clientX: number, clientY: number) => {
    const controller = controllerRef.current;
    if (!controller) return;
    const offset = dragOffsetRef.current;
    controller.moveDrag(clientX - offset.x, clientY - offset.y);
  }, []);

  const handleDragEnd = useCallback(() => {
    const controller = controllerRef.current;
    if (!controller) return;
    const wasDragging = controller.endDrag();
    if (wasDragging) {
      const position = lastPosRef.current;
      saveCatPosition({
        x: Math.round(position.x * 10) / 10,
        y: Math.round(position.y * 10) / 10,
      });
    }
  }, []);

  const fishWidth = Math.max(36, Math.round(size.width * 0.5));
  const fishHeight = Math.round(fishWidth * FISH_RATIO);

  return (
    <div
      ref={stageRef}
      data-cat-stage=""
      className="pointer-events-none fixed inset-0 z-30 overflow-hidden"
      style={{
        paddingTop: "env(safe-area-inset-top)",
        paddingRight: "env(safe-area-inset-right)",
        paddingBottom: "env(safe-area-inset-bottom)",
        paddingLeft: "env(safe-area-inset-left)",
      }}
    >
      {food ? (
        <img
          data-cat-food=""
          data-facing={food.facing}
          src={CAT_FOOD_SRC}
          alt=""
          width={fishWidth}
          height={fishHeight}
          draggable={false}
          className="pointer-events-none absolute select-none drop-shadow-sm"
          style={{
            left: Math.round((food.x - fishWidth / 2) * 10) / 10,
            top: Math.round((food.y - fishHeight / 2) * 10) / 10,
            width: fishWidth,
            height: fishHeight,
            transform: food.facing === "left" ? "scaleX(-1)" : undefined,
          }}
        />
      ) : null}

      <div
        ref={positionRef}
        className="cat-mover absolute left-0 top-0 will-change-transform"
        style={{ visibility: ready ? "visible" : "hidden" }}
      >
        <CatCharacter
          variant={variant}
          state={visual.state}
          facing={visual.facing}
          width={size.width}
          height={size.height}
          reducedMotion={reducedMotion}
          onInteract={handleInteract}
          onPetEnter={handlePetEnter}
          onPetLeave={handlePetLeave}
          onDragStart={handleDragStart}
          onDragMove={handleDragMove}
          onDragEnd={handleDragEnd}
        />
        {ready ? (
          <button
            ref={feedButtonRef}
            type="button"
            data-cat-feed=""
            onClick={handleFeed}
            disabled={feedDisabled}
            aria-label="Feed the cat a fish treat"
            className="cat-feed-button pointer-events-auto absolute bottom-[calc(100%+4px)] z-10 h-7 whitespace-nowrap rounded-full border border-border bg-background/90 px-2.5 font-mono text-[10px] leading-none text-muted-foreground shadow-sm backdrop-blur-sm transition-colors after:absolute after:-inset-1 after:content-[''] hover:border-foreground/30 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:cursor-default disabled:opacity-40"
          >
            Feed the cat 🐟
          </button>
        ) : null}
      </div>
    </div>
  );
}
