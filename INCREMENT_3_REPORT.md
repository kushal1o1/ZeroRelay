# Increment 3 — Interactive Cat: Global Visibility & Mute, Dragging, Cursor Awareness, Personality Behaviours, Refined Petting, Position Memory/Reset, Home Page Integration

**Status**: All 88 CDP headless Chrome tests pass (100%). Biome + TypeScript typecheck + Next.js production build clean. Increment 1/2 regressions verified (94/94 pass, 88/88 pass after Increment 3 changes).

## Implemented Features (Increment 3)

| Feature | Description |
|---|---|
| **Global visibility toggle** | OFF removes entire `data-cat-stage` and unmounts controller/rAF/timers/listeners/audio. ON restarts in idle state. Setting shared across `/` and `/landing` via `localStorage` key `zerorelay-cat`. |
| **Global mute toggle** | Mutes all five cat clips (`meow.mp3`, `eating.mp3`, `happy-meow.mp3`, `sleeping.mp3`, `wake-up.mp3`) through a single shared audio channel. State machine, animations, and interactions continue uninterrupted. Shared setting persists across routes. |
| **Dragging (mouse/touch)** | Click-and-hold/touch drag repositions cat; pauses wandering; distinguishes clicks from drags (5px mouse / 9px touch threshold); suppresses click reactions after completed drag; clamps within viewport edges; preserves manual position across resize; keeps orientation/animation valid on release; handles pointer cancellation cleanly. |
| **Cursor awareness** | Subtle looking toward cursor only in `idle`/`sitting`/`looking` states (amplitude ±1.6px x/±0.8px y/±1.5deg). Amplitude smoothed via exponential moving average. Suppressed in all other states (dragging, petting, personality, feeding, sleeping). Cursor look CSS vars (`--cat-look-x/y/rot`) on `.cat-mover`, consumed by `.cat-look-layer`. |
| **Personality behaviours** | Five varied states (`stretching`, `yawning`, `grooming`, `playing`, `shaking`) using existing sprite assets/CSS animations. `recentActivities` anti-repeat excludes the last two beats. Durations: 850–3000ms. Idle intervals 1800–3600ms. States stay clear of controls and lower priority than feeding/sleeping/dragging. |
| **Refined petting** | Hover-petting retains natural hover improvement; no repeated sounds; hover does not wake sleeping cat; touch-friendly long-press (420ms) starts petting rig; `manualHold` prevents position reset during petting; petting ends smoothly to idle after pointer leaves. |
| **Position memory** | Last manually selected position persisted via `localStorage` key `zerorelay-cat`. Restored on page return. Validated/clamped against viewport after resize. No backend/DB persistence. |
| **Reset position** | Unobtrusive button in controls popover (desktop: `right-0 top-full`; mobile: fits viewport). Resets only position, not mute/visibility/settings. |
| **Home page integration** | Cat appears on both `/` and `/landing` using one shared `InteractiveCat` implementation. Consistent behaviour/settings/position. Controls (`CatControls`) in page headers (`z-40` above cat stage `z-30`). Visibility OFF unmounts `CatRuntime` entirely. |
| **State management** | Priorities and clean transitions: dragging > feeding > sleeping > personality > autonomous states. Controller transitions: `startDrag()` → `dragging` → `endDrag()` → `idle`. `interact()` returns null while dragging. `feed()` gated by `canFeedInState()`. `startPetting()` ignored during eating/feeding/asleep/reaction. Cursor look only in `idle`/`sitting`/`looking`. |
| **Responsive design** | Verified desktop (1280×800, 1024×768), tablet portrait (768×1024), mobile landscape (844×390), mobile portrait (360×640). Controls popover clamped `max-w-[calc(100vw-1rem)]`. Bottom nav clearance on mobile. Orientation change clamps wide position to new portrait bounds. |

## Files Modified (Increment 3)

| Path | Change |
|---|---|
| `src/components/pet/cat-store.ts` | New `localStorage` prefs store (`zerorelay-cat`) with validated `{visible, muted, position}`, `useSyncExternalStore`, cross-tab `storage` sync, sound mute sync, position-reset listeners; defaults `{visible:true, muted:false, position:null}`. |
| `src/components/pet/cat-controls.tsx` | Shared header paw menu with accessible ON/OFF switches and reset-position button. Popover `z-50` inside header stacking context; `max-w-[calc(100vw-1rem)]` clamp; compact desktop/mobile layouts. |
| `src/components/pet/cat-controller.ts` | Added `dragging` state, personality states (`stretching`, `yawning`, `grooming`, `playing`, `shaking`), anti-repeat `recentActivities` (last 2), cursor look with smoothing/rounding, `allowsCursorLook()` gate, `manualHold` resize preservation, `resetPosition()` (position-only, not visibility/mute), `startDrag()`/`moveDrag()`/`endDrag()`, `setPointer()`/`clearPointer()`, `allowsCursorLook()` helper. |
| `src/components/pet/cat-character.tsx` | Unified pointer gesture handling (mouse/touch drag vs click vs touch long-press petting); pointer capture/cancel; click suppression (400ms after drag); pet bias (`--cat-pet-x/rot`); look layer wrapper; state labels/titles; drag cursor. |
| `src/components/pet/interactive-cat.tsx` | Mounted gate for hydration; visibility unmount clears controller/rAF/timers/listeners/audio; prefs position restore/save; controls-compatible sound stopping; drag offset handling; pointer tracking listeners; reset listener; look CSS vars; food/feed preserved. |
| `src/components/pet/cat-states.ts` | Personality activities (`stretching`, `yawning`, `grooming`, `playing`, `shaking`), state unions, transitions/weights/timings summing to ~1.0 per calm state, sprite mapping, `isPersonalityActivity`, `isRestingState`, updated `isAutonomousState`. |
| `src/components/pet/cat-sounds.ts` | `soundMuted`, mute gating, `stopCatSound`, `setCatSoundMuted`, `isCatSoundMuted`, non-destructive stop on dispose. Single shared audio channel — never more than one clip active at a time. |
| `src/app/globals.css` | Cat look/drag/personality CSS plus existing petting styles; LF normalized. |
| `src/app/page.tsx` | Header raised to `relative z-40`; `CatControls` and `InteractiveCat` mounted. |
| `src/app/landing/page.tsx` | Header raised to `relative z-40`; `CatControls` and `InteractiveCat` mounted. |

## CDP Test Suite Results

| Suite | Result |
|---|---|
| **Increment 3 verify** (88 tests) | **88/88 passed, 0 failed** |
| **Increment 2 regression** (94 tests) | **94/94 passed, 0 failed** |
| **Resize/unmount** (10 tests) | **10/10 passed** |

Test categories covered:
- Visibility OFF/ON persistence across routes
- Mute: full feeding sequence still transitions, all sounds suppressed while muted, waking animation runs but wake-up sound suppressed, unmuting restores single meow
- Dragging: click vs drag distinction, sub-threshold jitter still a click, drag clamps within viewport, release resumes idle with saved position, drag suppresses food/feed, drag during feeding cancels fish, drag overrides sleeping, position saved after drag release
- Position memory: save on drag release, restore on return, clamp out-of-range on restore, exact restore on valid position
- Reset position: hit-testable, resets only position
- Cursor awareness: subtle left/right look bias, vertical bias follows cursor, far-away releases attention, petting suppresses look bias
- Personality: stretching/yawning/grooming/playing/shaking with correct sprites/animations, anti-repeat (no immediate same-beat repetition), user click can interrupt low-priority beat
- Mobile touch: long-press petting, touch drag/clamp/position save, touch cancel ends drag cleanly, touch tap after cancellation still triggers reaction
- Responsive: all viewports fit cat/feed/trigger/controls, no horizontal overflow, orientation clamping
- Audio hygiene: single channel never >1 active, zero failed asset requests, no uncaught exceptions/console errors

## Increment 1/2 Confirmation

- Biome: `npx biome check src/components/pet src/app/page.tsx src/app/landing/page.tsx src/app/globals.css` — 0 errors, 10 files.
- Typecheck: `npm run typecheck` — passed.
- Build: `npm run build` — compiled successfully, routes `/`, `/landing`, manifest generated.
- Regression CDP suite: 94/94 passed (all Increment 1/2 behaviours preserved).

## Known Limitations

- No hunger, coins, XP, levels, achievements, multiple pets, pet shops, DB persistence, accounts/pet profiles.
- No unrequested game mechanics beyond those specified.
- Personality states use deterministic random queue with anti-repeat; exact roll order depends on `Math.random` seeded via CDP random queue patch.
- Cursor look amplitude ±1.6px/±0.8px/±1.5deg is subtle; may be hard to notice on very large viewports.
- Drag threshold 5px mouse / 9px touch; very slight pointer jitter may still register as click if below threshold.
- Touch long-press petting (420ms) may feel delayed on very fast taps; trade-off for distinguishing drag vs pet.

## Verification Commands

```bash
# Build + typecheck + biome (clean)
npx biome check src/components/pet src/app/page.tsx src/app/landing/page.tsx src/app/globals.css
npm run typecheck       # tsc --noEmit — passed
npm run build           # Next production build — compiled successfully

# CDP test suites
node cat-verify3.mjs > cat3-verify-out.txt   # 88/88 passed
node cat-verify2-regression.mjs > cat3-regression-out.txt  # 94/94 passed (regression)
node cat-resize-check.mjs > cat3-resize-out.txt  # 10/10 passed
```