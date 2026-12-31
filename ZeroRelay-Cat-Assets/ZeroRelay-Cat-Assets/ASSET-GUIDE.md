# ZeroRelay Interactive Cat — Asset Pack Guide

A cohesive, production-ready 2D vector character asset pack designed for **ZeroRelay** (Next.js + React + TypeScript). One master character silhouette, two geometrically identical colour variants (`black` for light mode, `white` for dark mode), separate animatable SVG body parts, matching fish prop, procedural character sound effects (WAV + MP3), and animated previews.

---

## 1. Directory Structure

```text
ZeroRelay-Cat-Assets/
├── character/
│   ├── master-rig.svg                 # Un-animated anatomical rig reference
│   ├── black/                         # Light-mode variant (near-black cat)
│   │   ├── idle.svg
│   │   ├── walking.svg
│   │   ├── sitting.svg
│   │   ├── looking.svg
│   │   ├── eating.svg
│   │   ├── happy.svg
│   │   ├── sleeping.svg
│   │   ├── waking.svg
│   │   └── reactions/
│   │       ├── curious.svg
│   │       ├── happy.svg
│   │       ├── head-tilt.svg
│   │       ├── playful.svg
│   │       └── surprised.svg
│   └── white/                         # Dark-mode variant (soft-white cat)
│       ├── idle.svg
│       ├── walking.svg
│       ├── sitting.svg
│       ├── looking.svg
│       ├── eating.svg
│       ├── happy.svg
│       ├── sleeping.svg
│       ├── waking.svg
│       └── reactions/
│           ├── curious.svg
│           ├── happy.svg
│           ├── head-tilt.svg
│           ├── playful.svg
│           └── surprised.svg
├── objects/
│   └── fish.svg                       # Standalone fish treat (80×48 viewBox)
├── sounds/
│   ├── meow.wav / meow.mp3            # Standard greeting meow (0.72s)
│   ├── happy-meow.wav / happy-meow.mp3# Cheerful chirp meow (0.66s)
│   ├── eating.wav / eating.mp3        # Subtle nibble/munch SFX (1.18s)
│   ├── sleeping.wav / sleeping.mp3    # Soft purring loop (3.20s)
│   └── wake-up.wav / wake-up.mp3      # Gentle waking trill (0.56s)
├── previews/
│   ├── contact-sheet.png              # Side-by-side overview of all states
│   ├── black-idle.gif / white-idle.gif
│   ├── black-walking.gif / white-walking.gif
│   ├── black-happy.gif / white-happy.gif
│   ├── black-eating.gif
│   └── black-sleeping.gif / white-sleeping.gif
└── ASSET-GUIDE.md
```

---

## 2. Master Design System

### Geometry & Canvas
| Spec | Value |
| --- | --- |
| Character `viewBox` | `0 0 240 200` (identical across every state and reaction) |
| Fish `viewBox` | `0 0 80 48` |
| Ground baseline | `y = 166` (34px bottom buffer prevents clipping during hops) |
| Facing direction | Three-quarter front-right (mirror horizontally via `transform: scaleX(-1)` when walking left) |
| Line caps / joins | `stroke-linecap="round"`, `stroke-linejoin="round"` |
| Facial stroke weights | Mouth `2.0–2.3px`, Whiskers `1.6px`, Tail stroke `11.5px` |
| Background | 100% transparent across all SVGs |
| Colour strategy | Explicit hex attributes for universal compatibility (browsers, Figma, Illustrator, Safari, Next.js `<img>`) |

### Exact Colour Palettes
Only colour values change between variants; every path, coordinate, and animation keyframe is mathematically identical.

| Token | Black Cat (`light` mode) | White Cat (`dark` mode) | Role |
| --- | --- | --- | --- |
| Body | `#1E1E24` | `#F4F4F7` | Main silhouette, head, near legs, tail |
| Body (Back) | `#14141A` | `#DDDDE5` | Far legs, back ear, depth separation |
| Detail Patch | `#2D2D36` | `#E8E8EF` | Subtle chest & muzzle shading |
| Inner Ear | `#59474F` | `#EDC4CC` | Soft inner ear accent |
| Nose | `#E08E9F` | `#E08E9F` | Shared warm dusty-rose nose |
| Mouth | `#7E7E8C` | `#8C8C99` | Smile / chewing / sleeping eye line |
| Whiskers | `#686876` | `#B6B6C4` | Minimal 2-whisker cheek accents |
| Eye Iris | `#F6E2A2` | `#222630` | High-contrast luminous amber vs. slate |
| Pupil | `#15151A` | `#0F1117` | Rounded vertical-soft pupil |
| Specular Shine | `#FFFFFF` | `#FFFFFF` | Tiny crisp catchlight |
| Eyelid | `#1E1E24` | `#F4F4F7` | Matches main body for seamless blinks |

**Fish Accent Palette (`objects/fish.svg`)**: Body `#6FA2BE`, Belly `#A3CBE0`, Fins/Gill `#4C7D99`, Eye `#1E2424`.

---

## 3. Reusable SVG Body-Part Hierarchy

Every state organizes artwork into consistent, independently animatable `<g>` groups so you can drive custom React/Framer Motion/GSAP animations directly on individual body parts if desired:

- `#zerorelay-cat` — Root wrapper
  - `#cat-tail` — Tail curve (`transform-origin: 73px 121px` standing / `86px 158px` sitting)
  - `#cat-rear-legs` — Far-side legs (`#cat-leg-rear-far`, `#cat-leg-front-far`)
  - `#cat-body-group` — Torso + head rig
    - `#cat-body` — Compact rounded torso + subtle chest patch
    - `#cat-head` — Head container (`transform-origin: 130px 104px` standing)
      - `#cat-ears` (`#cat-ear-back`, `#cat-ear-front`)
      - `#cat-head-shape` — Master rounded head silhouette
      - `#cat-eyes` (`#cat-eye-left`, `#cat-eye-right`, `.cat-pupil-group`)
      - `#cat-eyelids` (`.eyelid-left`, `.eyelid-right`)
      - `#cat-muzzle` (nose + `#cat-mouth`)
      - `#cat-whiskers`
  - `#cat-front-legs` — Near-side legs (`#cat-leg-rear-near`, `#cat-leg-front-near`)

---

## 4. Animation Timing Summary

| State | File | Cycle | Notes |
| --- | --- | --- | --- |
| Idle | `idle.svg` | `3.6s` breathe / `4.8s` blink / `3.2s` tail | Gentle ear twitch every `6.4s` |
| Walking | `walking.svg` | `0.96s` seamless loop | Diagonal 4-leg gait + double-frequency body bob |
| Sitting | `sitting.svg` | `3.8s` breathe / `5.0s` blink | Resting curled tail with subtle tip sway |
| Looking | `looking.svg` | `4.2s` sequence | Coordinated head turn, pupil shift, and ear perk |
| Eating | `eating.svg` | `0.9s` head bob / `0.45s` chew | Includes scaled fish prop in front of mouth |
| Happy | `happy.svg` | `1.1s` hop / `0.75s` tail wag | Raised curled tail + joyful `^ ^` eyes |
| Sleeping | `sleeping.svg` | `4.4s` seamless loop | Curled croissant silhouette with slow breathing |
| Waking | `waking.svg` | `3.6s` transition loop | Body rises, ears perk, eyelids open gradually |

All click reactions (`curious`, `head-tilt`, `playful`, `surprised`, `happy`) share the exact same `240×200` `viewBox` and `y=166` baseline for jump-free state swaps.

---

## 5. Audio Specifications

Original procedurally synthesized royalty-free sound effects belonging to one cohesive character voice.

- **Masters**: 44.1 kHz, 16-bit PCM mono `.wav`
- **Web-ready**: 128 kbps `.mp3` (LAME-encoded via FFmpeg)
- **Peak level**: Normalized between `-8.9 dBFS` and `-4.1 dBFS` (zero clipping, gentle cosine fade-in/out)
- **Usage note**: Play only in response to discrete user interactions (clicks, feeding, waking) to stay respectful of browser autoplay policies.

| Sound | Duration | Trigger |
| --- | --- | --- |
| `meow.{wav,mp3}` | `0.72s` | Default greeting / casual click |
| `happy-meow.{wav,mp3}` | `0.66s` | Happy reaction / petting / treat reward |
| `eating.{wav,mp3}` | `1.18s` | Feeding interaction (paired with `eating.svg`) |
| `sleeping.{wav,mp3}` | `3.20s` | Optional gentle purr loop when sleeping |
| `wake-up.{wav,mp3}` | `0.56s` | Clicking sleeping cat to wake it |

---

## 6. Next.js + React + TypeScript Integration

Copy `character/` (black & white), `objects/`, and `sounds/` into your project's `public/cat-assets/` directory.

```tsx
"use client";

import { useCallback, useEffect, useRef, useState } from "react";

export type CatState =
  | "idle"
  | "walking"
  | "sitting"
  | "looking"
  | "eating"
  | "happy"
  | "sleeping"
  | "waking";

export type CatVariant = "black" | "white";

interface ZeroRelayCatProps {
  /** Match your theme: 'black' for light mode, 'white' for dark mode */
  variant: CatVariant;
  state: CatState;
  size?: number;
  facing?: "right" | "left";
  soundEnabled?: boolean;
  onClick?: () => void;
}

const SOUND_MAP: Partial<Record<CatState, string>> = {
  happy: "/cat-assets/sounds/happy-meow.mp3",
  eating: "/cat-assets/sounds/eating.mp3",
  waking: "/cat-assets/sounds/wake-up.mp3",
};

export function ZeroRelayCat({
  variant,
  state,
  size = 120,
  facing = "right",
  soundEnabled = true,
  onClick,
}: ZeroRelayCatProps) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [hasInteracted, setHasInteracted] = useState(false);

  const playSound = useCallback(
    (src?: string) => {
      if (!soundEnabled || !hasInteracted || !src) return;
      audioRef.current?.pause();
      const audio = new Audio(src);
      audio.volume = 0.45;
      audioRef.current = audio;
      audio.play().catch(() => {
        /* Autoplay blocked or muted */
      });
    },
    [soundEnabled, hasInteracted]
  );

  useEffect(() => {
    playSound(SOUND_MAP[state]);
  }, [state, playSound]);

  return (
    <button
      type="button"
      onClick={() => {
        setHasInteracted(true);
        playSound("/cat-assets/sounds/meow.mp3");
        onClick?.();
      }}
      aria-label={`ZeroRelay cat companion (${state})`}
      style={{
        width: size,
        height: Math.round((size * 200) / 240),
        background: "transparent",
        border: "none",
        padding: 0,
        cursor: "pointer",
        transform: facing === "left" ? "scaleX(-1)" : undefined,
      }}
    >
      <img
        src={`/cat-assets/character/${variant}/${state}.svg`}
        alt={`ZeroRelay ${variant} cat ${state}`}
        width={size}
        height={Math.round((size * 200) / 240)}
        draggable={false}
        style={{ display: "block", width: "100%", height: "100%" }}
      />
    </button>
  );
}
```

### Reduced-Motion Tip
For users with `prefers-reduced-motion: reduce`, either render the static `character/master-rig.svg` or pause SVG animations by wrapping SVGs inline and setting `animation-play-state: paused`.

### Click Reactions Tip
To show a brief reaction when clicked, swap `src` to `/cat-assets/character/${variant}/reactions/${reaction}.svg` (where `reaction` is `"curious" | "happy" | "head-tilt" | "playful" | "surprised"`) and restore the previous state after `1600–2200ms`.
