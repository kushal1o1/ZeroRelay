/** Shared vocabulary for the ZeroRelay cat companion. */

export type CatVariant = "black" | "white";
export type CatFacing = "left" | "right";

/** Autonomous, loopable poses. */
export type CatPose = "idle" | "walking" | "sitting" | "looking";

/** Supplied care/sequence poses. */
export type CatCarePose = "eating" | "happy" | "sleeping" | "waking";

/** Supplied one-shot click reactions. */
export const CAT_REACTIONS = ["curious", "head-tilt", "playful", "surprised"] as const;
export type CatReaction = (typeof CAT_REACTIONS)[number];

/** Low-priority self-directed behaviours, all rendered with supplied artwork. */
export const CAT_PERSONALITY_ACTIVITIES = [
  "stretching",
  "yawning",
  "grooming",
  "playing",
  "shaking",
] as const;
export type CatPersonalityActivity = (typeof CAT_PERSONALITY_ACTIVITIES)[number];

/** Additional Increment 2/3 activities that reuse supplied poses or the petting rig. */
export type CatActivity = "petting" | "noticing-food" | "approaching-food" | "dragging";

export type CatState = CatPose | CatCarePose | CatActivity | CatReaction | CatPersonalityActivity;

/** States that have a dedicated supplied SVG sprite. */
export type CatSpriteState = CatPose | CatCarePose | CatReaction;

export type CatCalmState = "idle" | "sitting" | "looking";

export const CAT_ASSET_ROOT = "/cat-assets";
export const CAT_FOOD_SRC = `${CAT_ASSET_ROOT}/objects/fish.svg`;

const CHARACTER_ROOT = `${CAT_ASSET_ROOT}/character`;

export const CAT_POSES: readonly CatPose[] = ["idle", "walking", "sitting", "looking"];
export const CAT_CARE_POSES: readonly CatCarePose[] = ["eating", "happy", "sleeping", "waking"];
export const CAT_SPRITE_STATES: readonly CatSpriteState[] = [
  ...CAT_POSES,
  ...CAT_CARE_POSES,
  ...CAT_REACTIONS,
];

export function isPersonalityActivity(state: CatState): state is CatPersonalityActivity {
  return (CAT_PERSONALITY_ACTIVITIES as readonly string[]).includes(state);
}

/** Calm, self-directed states the cat can be petted or fed from. */
export function isAutonomousState(state: CatState): state is CatPose | CatPersonalityActivity {
  return (
    state === "idle" ||
    state === "walking" ||
    state === "sitting" ||
    state === "looking" ||
    isPersonalityActivity(state)
  );
}

/** Stationary, low-focus states that should sit on clear space. */
export function isRestingState(state: CatState): boolean {
  return (
    state === "idle" || state === "sitting" || state === "looking" || isPersonalityActivity(state)
  );
}

export function isReaction(state: CatState): state is CatReaction {
  return (CAT_REACTIONS as readonly string[]).includes(state);
}

export function isFeedingState(state: CatState): boolean {
  return (
    state === "noticing-food" ||
    state === "approaching-food" ||
    state === "eating" ||
    state === "happy" ||
    state === "sleeping" ||
    state === "waking"
  );
}

/** Whether the feed control can start a new feeding sequence right now. */
export function canFeedInState(state: CatState): boolean {
  return isAutonomousState(state) || state === "petting";
}

/** Map a controller state onto the supplied sprite that should be on screen. */
export function catSpriteState(state: CatState): CatSpriteState {
  switch (state) {
    case "petting":
    case "dragging":
    case "stretching":
    case "yawning":
    case "shaking":
      return "idle";
    case "grooming":
      return "sitting";
    case "playing":
      return "playful";
    case "noticing-food":
      return "looking";
    case "approaching-food":
      return "walking";
    default:
      return state;
  }
}

/** Sprite URL for a variant + sprite state. Mirrors the layout in public/cat-assets. */
export function catSpriteSrc(variant: CatVariant, state: CatSpriteState): string {
  return isReaction(state)
    ? `${CHARACTER_ROOT}/${variant}/reactions/${state}.svg`
    : `${CHARACTER_ROOT}/${variant}/${state}.svg`;
}

/** Light mode -> black cat, dark mode -> white cat (matches useTheme's value). */
export function catVariantForTheme(theme: string): CatVariant {
  return theme === "dark" ? "white" : "black";
}

/** Every sprite the cat can show, so both variants can be preloaded up front. */
export const CAT_SPRITE_SRCS: readonly string[] = (["black", "white"] as const).flatMap((variant) =>
  CAT_SPRITE_STATES.map((state) => catSpriteSrc(variant, state)),
);

/** States the controller is allowed to move to from each state. */
export const CAT_TRANSITIONS: Record<CatState, readonly CatState[]> = {
  // Calm activities always change to a different activity, so a single run of
  // sitting/idle/looking can never snowball by picking itself repeatedly.
  idle: [
    "walking",
    "sitting",
    "looking",
    "stretching",
    "yawning",
    "grooming",
    "playing",
    "shaking",
  ],
  sitting: [
    "walking",
    "looking",
    "idle",
    "stretching",
    "yawning",
    "grooming",
    "playing",
    "shaking",
  ],
  looking: [
    "walking",
    "sitting",
    "idle",
    "stretching",
    "yawning",
    "grooming",
    "playing",
    "shaking",
  ],
  walking: ["idle"],
  petting: ["idle"],
  dragging: ["idle"],
  stretching: ["idle"],
  yawning: ["idle"],
  grooming: ["idle"],
  playing: ["idle"],
  shaking: ["idle"],
  "noticing-food": ["approaching-food", "eating"],
  "approaching-food": ["eating"],
  eating: ["happy"],
  happy: ["sleeping"],
  sleeping: ["waking"],
  waking: ["idle"],
  curious: ["idle"],
  "head-tilt": ["idle"],
  playful: ["idle"],
  surprised: ["idle"],
};

/** Relative odds of the next calm activity, keyed by the current calm state. */
export const CAT_ACTIVITY_WEIGHTS: Record<CatCalmState, Partial<Record<CatState, number>>> = {
  // Walking stays the primary activity; personality moments are occasional.
  idle: {
    walking: 0.78,
    looking: 0.08,
    sitting: 0.03,
    stretching: 0.025,
    yawning: 0.02,
    grooming: 0.02,
    playing: 0.03,
    shaking: 0.015,
  },
  sitting: {
    walking: 0.8,
    idle: 0.06,
    looking: 0.03,
    stretching: 0.025,
    yawning: 0.025,
    grooming: 0.03,
    playing: 0.01,
    shaking: 0.02,
  },
  looking: {
    walking: 0.78,
    idle: 0.07,
    sitting: 0.03,
    stretching: 0.02,
    yawning: 0.02,
    grooming: 0.02,
    playing: 0.04,
    shaking: 0.02,
  },
};

/** Behaviour timings in milliseconds. */
export const CAT_TIMING = {
  /** How long a click reaction plays before settling back to idle. */
  reaction: 1900,
  /** Extra quiet gap after a reaction during which clicks are ignored. */
  reactionCooldown: 650,
  /** Idle stretches between activities. */
  idle: [1800, 3600],
  /** Short rest after arriving somewhere or finishing a reaction. */
  rest: [850, 1700],
  sitting: [2400, 4000],
  looking: [2800, 4400],
  /** Short, varied personality beats. */
  stretching: [1500, 2300],
  yawning: [1800, 2600],
  grooming: [2000, 3000],
  playing: [1300, 2000],
  shaking: [850, 1300],
  /** Short pause after petting ends before choosing the next activity. */
  pettingReturn: [1050, 1700],
  /** Cat notices the fish before walking over to it. */
  noticeFood: 1000,
  eating: 3000,
  happy: 2200,
  waking: 2800,
  /** Quiet moment after waking before wandering resumes. */
  wakeRest: [1100, 2000],
} as const satisfies Record<string, number | readonly [number, number]>;
