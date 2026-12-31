import {
  CAT_ACTIVITY_WEIGHTS,
  CAT_REACTIONS,
  CAT_TIMING,
  CAT_TRANSITIONS,
  type CatCalmState,
  type CatFacing,
  type CatReaction,
  type CatState,
  canFeedInState,
  isAutonomousState,
  isPersonalityActivity,
  isReaction,
  isRestingState,
} from "./cat-states";

/** Viewport-space box the cat lives in, measured by the React wrapper. */
export interface CatArea {
  width: number;
  height: number;
  catWidth: number;
  catHeight: number;
  /** Safe-area insets (notches, home indicator) in px. */
  insetTop: number;
  insetRight: number;
  insetBottom: number;
  insetLeft: number;
}

/** A fish treat placed in viewport space (centre of the fish on the ground line). */
export interface CatFood {
  x: number;
  y: number;
  facing: CatFacing;
}

export type CatInteraction = { kind: "reaction"; reaction: CatReaction } | { kind: "wake" };

export interface CatControllerCallbacks {
  onStateChange?: (state: CatState, facing: CatFacing) => void;
  /** Called whenever the controller enters a state (including re-entries). */
  onStateEnter?: (state: CatState) => void;
  onPositionChange?: (x: number, y: number) => void;
  /** Fish visibility/position for the standalone supplied fish asset. */
  onFoodChange?: (food: CatFood | null) => void;
  /** Subtle, local (-1..1) look offset toward a nearby cursor. */
  onLookChange?: (x: number, y: number) => void;
  /** Returns true when the cat's box at this spot would not cover interactive UI. */
  isSpotClear?: (x: number, y: number, width: number, height: number) => boolean;
}

interface Point {
  x: number;
  y: number;
}

interface Bounds {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  /** The lower band the cat prefers to stroll in. */
  bandMin: number;
  bandMax: number;
}

interface FeedPlan {
  target: Point;
  facing: CatFacing;
  food: CatFood;
}

/** Keeps the cat clear of the app header at the top of the viewport. */
const TOP_GAP = 64;
const SIDE_GAP_DESKTOP = 12;
const SIDE_GAP_MOBILE = 10;
const BOTTOM_GAP_DESKTOP = 10;
/** Mobile tab bar height (h-14 in room-view) plus a little air. */
const MOBILE_NAV_GAP = 56;
const BOTTOM_GAP_MOBILE = MOBILE_NAV_GAP + 6;
const MOBILE_MAX_WIDTH = 768;

/** Roaming band: the cat stays in roughly the bottom third of the screen. */
const ROAM_BAND_RATIO = 0.3;
const ROAM_BAND_MIN = 80;
const ROAM_BAND_MAX = 220;

/** Walking tuning. */
const WALK_SPEED = 62; // cruise speed in px/s
const WALK_ACCEL_MS = 520; // padding so the eased walk still feels brisk
const WALK_MIN_MS = 1000;
const WALK_MAX_MS = 9000;
const WALK_MIN_STEP = 96;
const WALK_MAX_STEP = 460;
const WALK_STEP_RATIO = 0.42;
const WALK_RAMP_RATIO = 0.2;
const WALK_FACING_THRESHOLD = 10;
const WALK_CONTINUE_CHANCE = 0.68;
const WALK_AVOID_PREVIOUS_DISTANCE = 56;

/** Feeding tuning. */
const FEED_MIN_STEP = 96;
const FEED_MAX_STEP = 240;
const FEED_AVOID_RADIUS = 60;

/** Cursor awareness tuning. */
const CURSOR_LOOK_RADIUS = 240;
const CURSOR_LOOK_SMOOTH_MS = 170;

/**
 * Autonomous behaviour for the cat: wanders (primary activity), rests, sits,
 * looks around, accepts petting, plays click reactions, eats a fish treat and
 * settles down for a nap. Framework-agnostic: positions are reported through
 * callbacks so React only re-renders when the pose or facing direction changes.
 */
export class CatController {
  private readonly callbacks: CatControllerCallbacks;
  private readonly random: () => number;

  private area: CatArea | null = null;
  private bounds: Bounds | null = null;
  private initialized = false;

  private pos: Point = { x: 0, y: 0 };
  private facing: CatFacing = "right";
  private state: CatState = "idle";

  private stateElapsed = 0;
  private stateDuration = 0;

  private walkFrom: Point = { x: 0, y: 0 };
  private walkTo: Point = { x: 0, y: 0 };
  private walkElapsed = 0;
  private walkDuration = 0;

  private cooldownMs = 0;
  private lastReaction: CatReaction | null = null;
  /** Origin of the latest walk, used to avoid immediate back-and-forth pacing. */
  private previousStop: Point | null = null;

  private food: CatFood | null = null;
  private foodTarget: Point | null = null;

  /** True while resting at a restored/user-dragged spot; resize keeps it there. */
  private manualHold = false;
  private pendingStartPosition: Point | null = null;
  private recentActivities: CatState[] = [];

  private pointer: Point | null = null;
  private lookX = 0;
  private lookY = 0;
  private emittedLookX = 0;
  private emittedLookY = 0;

  private rafId: number | null = null;
  private lastFrameTime: number | null = null;
  private clearCheckTimer: number | null = null;

  constructor(callbacks: CatControllerCallbacks = {}, random: () => number = Math.random) {
    this.callbacks = callbacks;
    this.random = random;
  }

  /**
   * Begin the behaviour loop. Safe to call again after destroy().
   * `savedPosition` is the last manual drop point, validated/clamped to the viewport.
   */
  start(area: CatArea, savedPosition: Point | null = null): void {
    if (!this.initialized) this.pendingStartPosition = normalizePoint(savedPosition);
    this.setArea(area);
    if (this.rafId === null) {
      this.lastFrameTime = null;
      this.rafId = requestAnimationFrame(this.frame);
    }
  }

  /** Stop the loop and drop all pending work. */
  destroy(): void {
    if (this.rafId !== null) cancelAnimationFrame(this.rafId);
    this.rafId = null;
    this.lastFrameTime = null;
    if (this.clearCheckTimer !== null) window.clearTimeout(this.clearCheckTimer);
    this.clearCheckTimer = null;
    this.foodTarget = null;
    this.food = null;
    this.pointer = null;
    this.lookX = 0;
    this.lookY = 0;
    this.emitLook(0, 0);
  }

  /** Update the measured viewport. Clamps the cat and re-aims active walks. */
  setArea(next: CatArea): void {
    if (this.area && sameArea(this.area, next)) return;

    this.area = next;
    const bounds = computeBounds(next);
    this.bounds = bounds;
    // Page layout can settle a beat after the viewport changes (e.g. React
    // re-rendering the mobile composer), so re-check clearance once it does.
    this.scheduleClearCheck();

    if (!this.initialized) {
      const saved = this.pendingStartPosition;
      this.pendingStartPosition = null;
      if (saved) {
        // Restore the last manually selected spot, clamped to this viewport.
        this.pos = clampPoint(saved, bounds);
        this.manualHold = true;
      } else {
        // Start in the quiet bottom-left corner, resting on the ground line, or
        // the nearest free spot if controls (e.g. the mobile composer) sit there.
        this.pos = this.findHome(bounds);
        this.manualHold = false;
      }
      this.initialized = true;
      this.emitPosition();
      this.enter("idle", randomBetween(CAT_TIMING.idle, this.random));
      return;
    }

    const clamped = clampPoint(this.pos, bounds);
    if (clamped.x !== this.pos.x || clamped.y !== this.pos.y) {
      this.pos = clamped;
      this.emitPosition();
    }

    // Keep a drag in progress pinned to the new viewport edges.
    if (this.state === "dragging") return;

    if (this.state === "walking") {
      this.retargetWalk(bounds);
      return;
    }

    if (this.state === "noticing-food" || this.state === "approaching-food") {
      this.retargetFeeding(bounds);
      return;
    }

    // If the viewport changes while the pointer is petting the cat, the layout
    // shift can move the cat out from under the cursor without a pointerleave
    // event. End petting cleanly so the cat never gets stuck in that state.
    if (this.state === "petting") {
      this.enter("idle", randomBetween(CAT_TIMING.pettingReturn, this.random));
      this.scheduleClearCheck(0);
      return;
    }

    // A resting cat should not end up sitting on a control after a resize
    // (e.g. rotating a phone); stroll to the nearest free spot instead. A
    // manual placement is kept (clamped above) until the cat next wanders.
    if (!this.manualHold && isRestingState(this.state) && !this.isSpotClear(this.pos)) {
      const target = this.findNearestClear(this.pos, bounds);
      if (target) this.beginWalk(target, "walking");
    }
  }

  /** Handle a click/tap. Sleeping cats wake up; calm cats react; busy cats ignore. */
  interact(): CatInteraction | null {
    if (!this.initialized || this.area === null) return null;
    if (this.state === "dragging") return null;

    if (this.state === "sleeping") {
      this.enter("waking", CAT_TIMING.waking);
      return { kind: "wake" };
    }

    if (isReaction(this.state) || this.cooldownMs > 0) return null;
    if (!isAutonomousState(this.state) && this.state !== "petting") return null;

    const fresh = CAT_REACTIONS.filter((reaction) => reaction !== this.lastReaction);
    const reaction = pickOne(fresh.length > 0 ? fresh : CAT_REACTIONS, this.random);
    if (!reaction) return null;

    this.lastReaction = reaction;
    this.cooldownMs = CAT_TIMING.reaction + CAT_TIMING.reactionCooldown;
    this.enter(reaction, CAT_TIMING.reaction);
    return { kind: "reaction", reaction };
  }

  /** Hover-petting start. Pauses wandering without moving or resetting the cat. */
  startPetting(): boolean {
    if (!this.initialized || this.area === null) return false;
    if (this.state === "petting") return true;
    // Petting is ignored while eating, during any feeding step, while asleep or
    // during a reaction; it never interrupts those animations.
    if (!isAutonomousState(this.state)) return false;
    this.enter("petting", Number.POSITIVE_INFINITY);
    return true;
  }

  /** Hover-petting end. Returns smoothly to idle, then wanders after a short beat. */
  stopPetting(): boolean {
    if (this.state !== "petting") return false;
    this.enter("idle", randomBetween(CAT_TIMING.pettingReturn, this.random));
    this.scheduleClearCheck(0);
    return true;
  }

  /** Start the feeding sequence from a calm (or petted) state. */
  feed(): boolean {
    if (!this.initialized || this.area === null || this.bounds === null) return false;
    if (!canFeedInState(this.state)) return false;

    const plan = this.planFeeding(this.bounds);
    if (!plan) return false;

    this.cooldownMs = 0;
    this.foodTarget = { ...plan.target };
    this.facing = plan.facing;
    this.setFood(plan.food);
    this.enter("noticing-food", CAT_TIMING.noticeFood);
    return true;
  }

  /** Begin dragging from any active state; cancels food and motion. */
  startDrag(): boolean {
    if (!this.initialized || this.area === null || this.bounds === null) return false;
    this.foodTarget = null;
    this.setFood(null);
    if (this.state !== "dragging") {
      this.cooldownMs = 0;
      this.enter("dragging", Number.POSITIVE_INFINITY);
    }
    return true;
  }

  /** Follow a drag pointer, clamped to the current viewport bounds. */
  moveDrag(x: number, y: number): boolean {
    if (this.state !== "dragging" || !this.bounds) return false;
    const next = clampPoint({ x, y }, this.bounds);
    if (next.x === this.pos.x && next.y === this.pos.y) return true;
    this.pos = next;
    this.emitPosition();
    return true;
  }

  /** Finish dragging and resume the normal calm behaviour loop. */
  endDrag(): boolean {
    if (this.state !== "dragging") return false;
    this.manualHold = true;
    this.enter("idle", randomBetween(CAT_TIMING.rest, this.random));
    return true;
  }

  /** Move back to the default clear home spot without touching preferences. */
  resetPosition(): boolean {
    if (!this.initialized || !this.bounds) return false;
    const home = this.findHome(this.bounds);
    this.foodTarget = null;
    this.setFood(null);
    this.pos = home;
    this.manualHold = false;
    this.emitPosition();
    this.enter("idle", randomBetween(CAT_TIMING.rest, this.random));
    this.scheduleClearCheck(0);
    return true;
  }

  /** Cursor position in viewport coordinates, used only for subtle attention. */
  setPointer(x: number, y: number): void {
    if (!Number.isFinite(x) || !Number.isFinite(y)) return;
    this.pointer = { x, y };
  }

  clearPointer(): void {
    this.pointer = null;
  }

  private readonly frame = (now: number): void => {
    this.rafId = requestAnimationFrame(this.frame);
    const previous = this.lastFrameTime;
    this.lastFrameTime = now;
    if (previous === null) return;
    // Clamp big gaps (background tab, debugger pause) so the cat never leaps.
    this.update(Math.min(now - previous, 64));
  };

  private update(dt: number): void {
    if (this.cooldownMs > 0) this.cooldownMs = Math.max(0, this.cooldownMs - dt);
    this.updateCursorLook(dt);

    if (isReaction(this.state)) {
      this.stateElapsed += dt;
      if (this.stateElapsed >= this.stateDuration) {
        this.enter("idle", randomBetween(CAT_TIMING.rest, this.random));
        this.scheduleClearCheck(0);
      }
      return;
    }

    switch (this.state) {
      case "walking":
        this.advanceWalk(dt);
        return;
      case "noticing-food":
        this.stateElapsed += dt;
        if (this.stateElapsed >= this.stateDuration) this.startApproach();
        return;
      case "approaching-food":
        this.advanceWalk(dt);
        return;
      case "eating":
        this.stateElapsed += dt;
        if (this.stateElapsed >= this.stateDuration) {
          this.enter("happy", CAT_TIMING.happy);
        }
        return;
      case "happy":
        this.stateElapsed += dt;
        if (this.stateElapsed >= this.stateDuration) {
          this.enter("sleeping", Number.POSITIVE_INFINITY);
        }
        return;
      case "sleeping":
        // Remain asleep until an explicit click/tap wakes the cat.
        return;
      case "waking":
        this.stateElapsed += dt;
        if (this.stateElapsed >= this.stateDuration) {
          this.enter("idle", randomBetween(CAT_TIMING.wakeRest, this.random));
          this.scheduleClearCheck(0);
        }
        return;
      case "petting":
        // Hover keeps the cat relaxed in place until the pointer leaves.
        return;
      case "dragging":
        // Position is driven by the pointer; no autonomous motion while held.
        return;
      case "stretching":
      case "yawning":
      case "grooming":
      case "playing":
      case "shaking":
        this.stateElapsed += dt;
        if (this.stateElapsed >= this.stateDuration) {
          this.enter("idle", randomBetween(CAT_TIMING.rest, this.random));
          this.scheduleClearCheck(0);
        }
        return;
      case "idle":
      case "sitting":
      case "looking":
        this.stateElapsed += dt;
        if (this.stateElapsed >= this.stateDuration) this.chooseNextActivity();
        return;
      default:
        return;
    }
  }

  private advanceWalk(dt: number): void {
    this.walkElapsed = Math.min(this.walkElapsed + dt, this.walkDuration);
    const progress = this.walkDuration > 0 ? this.walkElapsed / this.walkDuration : 1;
    const eased = walkEased(progress);
    this.pos = {
      x: this.walkFrom.x + (this.walkTo.x - this.walkFrom.x) * eased,
      y: this.walkFrom.y + (this.walkTo.y - this.walkFrom.y) * eased,
    };
    this.emitPosition();

    if (progress < 1) return;

    this.pos = { ...this.walkTo };
    this.emitPosition();

    if (this.state === "approaching-food") {
      const bounds = this.bounds;
      if (bounds && !this.isSpotClear(this.pos)) {
        const next = this.findNearestClear(this.pos, bounds);
        if (next) {
          this.redirectApproach(next);
          return;
        }
      }
      this.beginEating();
      return;
    }

    // Layout may have shifted while strolling: never settle on a control.
    const bounds = this.bounds;
    if (bounds && !this.isSpotClear(this.pos)) {
      const next = this.findNearestClear(this.pos, bounds);
      if (next) {
        this.beginWalk(next, "walking");
        return;
      }
    }
    // Pause for a beat after arriving before deciding what to do next.
    this.enter("idle", randomBetween(CAT_TIMING.rest, this.random));
  }

  private chooseNextActivity(): void {
    if (this.state !== "idle" && this.state !== "sitting" && this.state !== "looking") {
      this.enter("idle", randomBetween(CAT_TIMING.idle, this.random));
      return;
    }

    const current: CatCalmState = this.state === "idle" ? "idle" : this.state;
    const weights = CAT_ACTIVITY_WEIGHTS[current];
    const allowed = CAT_TRANSITIONS[this.state];

    // Avoid repeating a personality beat that just happened; fall back to the
    // full list if every option was recently seen.
    const fresh = allowed.filter(
      (candidate) =>
        (weights[candidate] ?? 0) > 0 &&
        !(isPersonalityActivity(candidate) && this.recentActivities.includes(candidate)),
    );
    const candidates =
      fresh.length > 0 ? fresh : allowed.filter((candidate) => (weights[candidate] ?? 0) > 0);

    let total = 0;
    for (const candidate of candidates) total += weights[candidate] ?? 0;
    if (total <= 0) {
      this.enter("idle", randomBetween(CAT_TIMING.idle, this.random));
      return;
    }

    let roll = this.random() * total;
    let next: CatState = "idle";
    for (const candidate of candidates) {
      const weight = weights[candidate] ?? 0;
      if (weight <= 0) continue;
      next = candidate;
      roll -= weight;
      if (roll <= 0) break;
    }

    this.recentActivities = [...this.recentActivities, next].slice(-2);

    if (next === "walking") {
      this.startWalk();
    } else if (next === "sitting") {
      this.enter("sitting", randomBetween(CAT_TIMING.sitting, this.random));
    } else if (next === "looking") {
      this.faceNearbyPointer();
      this.enter("looking", randomBetween(CAT_TIMING.looking, this.random));
    } else if (isPersonalityActivity(next)) {
      this.enter(next, randomBetween(CAT_TIMING[next], this.random));
    } else {
      this.enter("idle", randomBetween(CAT_TIMING.idle, this.random));
    }
  }

  /** When settling into a look, sometimes glance toward the cursor's side. */
  private faceNearbyPointer(): void {
    const area = this.area;
    const pointer = this.pointer;
    if (!area || !pointer) return;
    const centerX = this.pos.x + area.catWidth / 2;
    const dx = pointer.x - centerX;
    const dy = pointer.y - (this.pos.y + area.catHeight / 2);
    if (Math.hypot(dx, dy) <= CURSOR_LOOK_RADIUS && Math.abs(dx) > 18) {
      this.facing = dx < 0 ? "left" : "right";
    }
  }

  private startWalk(): void {
    const bounds = this.bounds;
    if (!this.area || !bounds) return;

    const target = this.pickWalkTarget(bounds);
    if (!target) {
      this.enter("idle", randomBetween(CAT_TIMING.idle, this.random));
      return;
    }

    this.beginWalk(target, "walking");
  }

  private beginWalk(target: Point, state: "walking" | "approaching-food"): void {
    if (state === "walking") this.previousStop = { ...this.pos };
    this.manualHold = false;
    this.facing = facingFor(target.x - this.pos.x, this.facing);
    this.walkFrom = { ...this.pos };
    this.walkTo = { ...target };
    this.walkElapsed = 0;
    const distance = distanceBetween(this.pos, target);
    this.walkDuration = Math.max(
      WALK_MIN_MS,
      Math.min(WALK_MAX_MS, (distance / WALK_SPEED) * 1000 + WALK_ACCEL_MS),
    );
    this.enter(state, 0);
  }

  private retargetWalk(bounds: Bounds): void {
    const clampedTarget = clampPoint(this.walkTo, bounds);
    const target = this.isSpotClear(clampedTarget) ? clampedTarget : this.pickWalkTarget(bounds);
    if (!target) {
      this.enter("idle", randomBetween(CAT_TIMING.rest, this.random));
      return;
    }
    if (distanceBetween(this.pos, target) < 6) {
      this.pos = target;
      this.emitPosition();
      this.enter("idle", randomBetween(CAT_TIMING.rest, this.random));
      return;
    }
    this.beginWalk(target, "walking");
  }

  private pickWalkTarget(bounds: Bounds): Point | null {
    const rangeX = bounds.maxX - bounds.minX;
    if (rangeX < 8) return null;

    const maxStep = Math.min(
      WALK_MAX_STEP,
      Math.max(Math.min(WALK_MIN_STEP, rangeX), rangeX * WALK_STEP_RATIO),
    );
    const minStep = Math.min(WALK_MIN_STEP, maxStep);
    const bandSpan = bounds.bandMax - bounds.bandMin;

    // Usually keep ambling the way the cat is facing; sometimes turn around.
    const continueDir = this.facing === "left" ? -1 : 1;
    const preferredDir = this.random() < WALK_CONTINUE_CHANCE ? continueDir : -continueDir;
    const avoid = this.previousStop;

    for (let attempt = 0; attempt < 56; attempt++) {
      const direction =
        attempt < 28
          ? preferredDir
          : attempt < 40
            ? -preferredDir
            : attempt % 2 === 0
              ? preferredDir
              : -preferredDir;
      const step = minStep + this.random() * Math.max(0, maxStep - minStep);
      const candidate: Point = {
        x: clamp(this.pos.x + direction * step, bounds.minX, bounds.maxX),
        y: bandSpan > 0 ? bounds.bandMin + this.random() * bandSpan : bounds.bandMax,
      };
      if (distanceBetween(this.pos, candidate) < Math.min(minStep * 0.85, 78)) continue;
      // Require real horizontal travel so the cat visibly flips and paces the
      // scene instead of strolling only up and down while pinned to an edge.
      if (Math.abs(candidate.x - this.pos.x) < Math.min(minStep * 0.55, 50)) continue;
      // Avoid immediately pacing back to the spot this walk started from.
      if (avoid && distanceBetween(candidate, avoid) < WALK_AVOID_PREVIOUS_DISTANCE) {
        continue;
      }
      if (!this.isSpotClear(candidate)) continue;
      return candidate;
    }

    // Pinned in a corner: stroll across to the other side of the band instead.
    const across = this.pos.x < (bounds.minX + bounds.maxX) / 2 ? bounds.maxX : bounds.minX;
    const fallback = { x: across, y: clamp(this.pos.y, bounds.bandMin, bounds.bandMax) };
    if (distanceBetween(this.pos, fallback) > 8 && this.isSpotClear(fallback)) {
      return fallback;
    }
    return this.findNearestClear(this.pos, bounds);
  }

  private planFeeding(bounds: Bounds): FeedPlan | null {
    if (!this.area) return null;
    const rangeX = bounds.maxX - bounds.minX;
    if (rangeX < 8) {
      return {
        target: { ...this.pos },
        facing: this.facing,
        food: this.foodPointFor(this.pos, this.facing),
      };
    }

    const center = (bounds.minX + bounds.maxX) / 2;
    const towardCenter = this.pos.x <= center ? 1 : -1;
    const bandSpan = bounds.bandMax - bounds.bandMin;
    const maxStep = Math.min(FEED_MAX_STEP, Math.max(FEED_MIN_STEP, rangeX * 0.6));
    const minStep = Math.min(FEED_MIN_STEP, maxStep);

    for (let attempt = 0; attempt < 48; attempt++) {
      const direction =
        attempt < 30
          ? this.random() < 0.78
            ? towardCenter
            : -towardCenter
          : attempt % 2 === 0
            ? towardCenter
            : -towardCenter;
      const step = minStep + this.random() * Math.max(0, maxStep - minStep);
      const candidate: Point = {
        x: clamp(this.pos.x + direction * step, bounds.minX, bounds.maxX),
        y: clamp(
          this.pos.y + (this.random() * 2 - 1) * Math.min(20, bandSpan * 0.25),
          bounds.bandMin,
          bounds.bandMax,
        ),
      };
      const dx = candidate.x - this.pos.x;
      if (Math.abs(dx) < Math.min(FEED_AVOID_RADIUS, rangeX * 0.35)) continue;
      if (!this.isSpotClear(candidate)) continue;
      const facing: CatFacing = dx < 0 ? "left" : "right";
      return {
        target: candidate,
        facing,
        food: this.foodPointFor(candidate, facing),
      };
    }

    const nearest = this.findNearestClear(this.pos, bounds);
    if (nearest) {
      const facing = facingFor(nearest.x - this.pos.x, this.facing);
      return { target: nearest, facing, food: this.foodPointFor(nearest, facing) };
    }
    return null;
  }

  private foodPointFor(target: Point, facing: CatFacing): CatFood {
    const area = this.area;
    const width = area?.catWidth ?? 0;
    const height = area?.catHeight ?? 0;
    return {
      // Matches the embedded fish in eating.svg (viewBox 240x200: ~188, ~150).
      x: target.x + width * (facing === "right" ? 0.78 : 0.22),
      y: target.y + height * 0.75,
      facing,
    };
  }

  private retargetFeeding(bounds: Bounds): void {
    const wasApproaching = this.state === "approaching-food";
    const plan = this.planFeeding(bounds);
    if (!plan) {
      this.foodTarget = { ...this.pos };
      this.setFood(this.foodPointFor(this.pos, this.facing));
      if (wasApproaching) this.beginEating();
      return;
    }

    this.foodTarget = { ...plan.target };
    this.facing = plan.facing;
    this.setFood(plan.food);
    this.callbacks.onStateChange?.(this.state, this.facing);
    if (!wasApproaching) return;

    if (distanceBetween(this.pos, plan.target) < 6) {
      this.pos = { ...plan.target };
      this.emitPosition();
      this.beginEating();
    } else {
      this.beginWalk(plan.target, "approaching-food");
    }
  }

  private startApproach(): void {
    const target = this.foodTarget;
    if (!target) {
      this.beginEating();
      return;
    }

    if (distanceBetween(this.pos, target) < 6) {
      this.pos = { ...target };
      this.emitPosition();
      this.beginEating();
      return;
    }

    if (!this.isSpotClear(target)) {
      const bounds = this.bounds;
      const next = bounds ? this.findNearestClear(this.pos, bounds) : null;
      if (next) {
        this.redirectApproach(next);
        return;
      }
    }

    this.beginWalk(target, "approaching-food");
  }

  private redirectApproach(target: Point): void {
    this.facing = facingFor(target.x - this.pos.x, this.facing);
    this.foodTarget = { ...target };
    this.setFood(this.foodPointFor(target, this.facing));
    this.beginWalk(target, "approaching-food");
  }

  private beginEating(): void {
    this.foodTarget = null;
    this.setFood(null);
    this.enter("eating", CAT_TIMING.eating);
  }

  /** Nearest clear resting spot to the default bottom-left corner. */
  private findHome(bounds: Bounds): Point {
    const corner = { x: bounds.minX, y: bounds.maxY };
    if (this.isSpotClear(corner)) return corner;
    return this.findNearestClear(corner, bounds) ?? corner;
  }

  /** Closest free spot to `from` within the roaming area, if any. */
  private findNearestClear(from: Point, bounds: Bounds): Point | null {
    const area = this.area;
    if (!area) return null;

    const stepX = Math.max(24, Math.round(area.catWidth * 0.5));
    const stepY = Math.max(20, Math.round(area.catHeight * 0.5));
    let best: Point | null = null;
    let bestDistance = Number.POSITIVE_INFINITY;

    for (let y = bounds.maxY; y >= bounds.minY - 0.5; y -= stepY) {
      for (let x = bounds.minX; x <= bounds.maxX + 0.5; x += stepX) {
        const candidate = { x, y };
        if (!this.isSpotClear(candidate)) continue;
        const distance = distanceBetween(candidate, from);
        if (distance > 1 && distance < bestDistance) {
          bestDistance = distance;
          best = candidate;
        }
      }
    }

    return best;
  }

  private isSpotClear(point: Point): boolean {
    const area = this.area;
    const check = this.callbacks.isSpotClear;
    if (!area || !check) return true;
    return check(point.x, point.y, area.catWidth, area.catHeight);
  }

  private scheduleClearCheck(delayMs = 200): void {
    if (this.clearCheckTimer !== null) window.clearTimeout(this.clearCheckTimer);
    this.clearCheckTimer = window.setTimeout(() => {
      this.clearCheckTimer = null;
      this.revalidateClearance();
    }, delayMs);
  }

  /** After layout shifts, move off any control the cat would now be sitting on. */
  private revalidateClearance(): void {
    const bounds = this.bounds;
    if (!bounds || !this.initialized) return;

    if (isReaction(this.state)) {
      // Re-check once the reaction settles back to idle.
      this.scheduleClearCheck(CAT_TIMING.reaction + CAT_TIMING.reactionCooldown);
      return;
    }

    if (this.state === "dragging") return;

    if (this.state === "walking") {
      if (this.isSpotClear(clampPoint(this.walkTo, bounds))) return;
      this.retargetWalk(bounds);
      return;
    }

    if (this.state === "noticing-food" || this.state === "approaching-food") {
      this.retargetFeeding(bounds);
      return;
    }

    if (!this.manualHold && isRestingState(this.state) && !this.isSpotClear(this.pos)) {
      const next = this.findNearestClear(this.pos, bounds);
      if (next) this.beginWalk(next, "walking");
    }
  }

  private setFood(food: CatFood | null): void {
    if (food === null && this.food === null) return;
    if (
      food &&
      this.food &&
      food.x === this.food.x &&
      food.y === this.food.y &&
      food.facing === this.food.facing
    ) {
      return;
    }
    this.food = food ? { ...food } : null;
    this.callbacks.onFoodChange?.(this.food ? { ...this.food } : null);
  }

  private updateCursorLook(dt: number): void {
    let targetX = 0;
    let targetY = 0;
    const area = this.area;
    const pointer = this.pointer;
    if (area && pointer && allowsCursorLook(this.state)) {
      const centerX = this.pos.x + area.catWidth / 2;
      const centerY = this.pos.y + area.catHeight / 2;
      const dx = pointer.x - centerX;
      const dy = pointer.y - centerY;
      const distance = Math.hypot(dx, dy);
      if (distance <= CURSOR_LOOK_RADIUS) {
        const proximity = 0.35 + 0.65 * clamp(1 - distance / CURSOR_LOOK_RADIUS, 0, 1);
        const rawX = clamp(dx / (area.catWidth * 0.8), -1, 1) * proximity;
        const rawY = clamp(dy / (area.catHeight * 0.8), -1, 1) * proximity;
        targetX = this.facing === "left" ? -rawX : rawX;
        targetY = rawY;
      }
    }

    const factor = 1 - Math.exp(-dt / CURSOR_LOOK_SMOOTH_MS);
    let nextX = this.lookX + (targetX - this.lookX) * factor;
    let nextY = this.lookY + (targetY - this.lookY) * factor;
    if (targetX === 0 && Math.abs(nextX) < 0.001) nextX = 0;
    if (targetY === 0 && Math.abs(nextY) < 0.001) nextY = 0;
    this.lookX = nextX;
    this.lookY = nextY;
    this.emitLook(nextX, nextY);
  }

  private emitLook(x: number, y: number): void {
    const qx = Math.round(x * 200) / 200;
    const qy = Math.round(y * 200) / 200;
    if (qx === this.emittedLookX && qy === this.emittedLookY) return;
    this.emittedLookX = qx;
    this.emittedLookY = qy;
    this.callbacks.onLookChange?.(qx, qy);
  }

  private enter(state: CatState, duration: number): void {
    this.state = state;
    this.stateElapsed = 0;
    this.stateDuration = duration;
    if (!allowsCursorLook(state)) {
      this.lookX = 0;
      this.lookY = 0;
      this.emitLook(0, 0);
    }
    this.callbacks.onStateChange?.(state, this.facing);
    this.callbacks.onStateEnter?.(state);
  }

  private emitPosition(): void {
    this.callbacks.onPositionChange?.(this.pos.x, this.pos.y);
  }
}

function allowsCursorLook(state: CatState): boolean {
  return state === "idle" || state === "sitting" || state === "looking";
}

function normalizePoint(point: Point | null): Point | null {
  if (!point) return null;
  if (!Number.isFinite(point.x) || !Number.isFinite(point.y)) return null;
  return { x: point.x, y: point.y };
}

function computeBounds(area: CatArea): Bounds {
  const mobile = area.width < MOBILE_MAX_WIDTH;
  const sideGap = mobile ? SIDE_GAP_MOBILE : SIDE_GAP_DESKTOP;

  const minX = area.insetLeft + sideGap;
  const maxX = Math.max(minX, area.width - area.insetRight - area.catWidth - sideGap);
  const minY = area.insetTop + TOP_GAP;
  const bottomGap = area.insetBottom + (mobile ? BOTTOM_GAP_MOBILE : BOTTOM_GAP_DESKTOP);
  const maxY = Math.max(minY, area.height - area.catHeight - bottomGap);

  const bandHeight = Math.min(
    ROAM_BAND_MAX,
    Math.max(ROAM_BAND_MIN, (maxY - minY) * ROAM_BAND_RATIO),
  );

  return {
    minX,
    maxX,
    minY,
    maxY,
    bandMin: Math.max(minY, maxY - bandHeight),
    bandMax: maxY,
  };
}

/**
 * Trapezoidal velocity profile with cosine-eased acceleration and braking:
 * zero speed at both ends, steady cruise through the middle.
 */
function walkEased(progress: number): number {
  if (progress <= 0) return 0;
  if (progress >= 1) return 1;

  const ramp = WALK_RAMP_RATIO;
  const total = 1 - ramp;
  const rampDistance = (x: number) => ramp * (0.5 * x - Math.sin(Math.PI * x) / (2 * Math.PI));

  let distance: number;
  if (progress < ramp) {
    distance = rampDistance(progress / ramp);
  } else if (progress <= 1 - ramp) {
    distance = 0.5 * ramp + (progress - ramp);
  } else {
    distance = total - rampDistance((1 - progress) / ramp);
  }
  return clamp(distance / total, 0, 1);
}

function randomBetween([min, max]: readonly [number, number], random: () => number): number {
  return min + random() * (max - min);
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function clampPoint(point: Point, bounds: Bounds): Point {
  return {
    x: clamp(point.x, bounds.minX, bounds.maxX),
    y: clamp(point.y, bounds.minY, bounds.maxY),
  };
}

function distanceBetween(a: Point, b: Point): number {
  return Math.hypot(b.x - a.x, b.y - a.y);
}

function facingFor(dx: number, fallback: CatFacing): CatFacing {
  if (Math.abs(dx) < WALK_FACING_THRESHOLD) return fallback;
  return dx < 0 ? "left" : "right";
}

function pickOne<T>(items: readonly T[], random: () => number): T | undefined {
  if (items.length === 0) return undefined;
  const index = Math.min(items.length - 1, Math.floor(random() * items.length));
  return items[index];
}

function sameArea(a: CatArea, b: CatArea): boolean {
  return (
    a.width === b.width &&
    a.height === b.height &&
    a.catWidth === b.catWidth &&
    a.catHeight === b.catHeight &&
    a.insetTop === b.insetTop &&
    a.insetRight === b.insetRight &&
    a.insetBottom === b.insetBottom &&
    a.insetLeft === b.insetLeft
  );
}
