title: Increment 3 — Interactive Cat: Global Visibility & Mute, Dragging, Cursor Awareness, Personality Behaviours
body: |
  All Increment 3 features implemented and verified. 88/88 CDP headless Chrome tests pass. Increment 1/2 behaviours preserved (94/94 regression pass). Production build clean.

  ## Changes Made

  ### New/Modified Files
  - `src/components/pet/cat-store.ts` — localStorage prefs store (`zerorelay-cat`) with validated `{visible, muted, position}`, `useSyncExternalStore`, cross-tab `storage` sync, sound mute sync, position-reset listeners; defaults `{visible:true, muted:false, position:null}`
  - `src/components/pet/cat-controls.tsx` — shared header paw menu with accessible ON/OFF switches and reset-position button; popover `z-50` inside header stacking context; `max-w-[calc(100vw-1rm)]` clamp; compact desktop/mobile layouts
  - `src/components/pet/cat-controller.ts` — `dragging` state, personality states (`stretching`, `yawning`, `grooming`, `playing`, `shaking`), anti-repeat `recentActivities` (last 2), cursor look with smoothing/rounding, `allowsCursorLook()` gate, `manualHold` resize preservation, `resetPosition()` (position-only), `startDrag()`/`moveDrag()`/`endDrag()`, `setPointer()`/`clearPointer()`
  - `src/components/pet/cat-character.tsx` — unified pointer gesture handling (mouse/touch drag vs click vs touch long-press petting); pointer capture/cancel; click suppression (400ms after drag); pet bias (`--cat-pet-x/rot`); look layer wrapper; state labels/titles; drag cursor
  - `src/components/pet/interactive-cat.tsx` — mounted gate for hydration; visibility unmount clears controller/rAF/timers/listeners/audio; prefs position restore/save; controls-compatible sound stopping; drag offset handling; pointer tracking listeners; reset listener; look CSS vars; food/feed preserved
  - `src/components/pet/cat-states.ts` — personality activities, state unions, weights/timings summing to ~1.0 per calm state, sprite mapping, `isPersonalityActivity`, `isRestingState`, updated `isAutonomousState`
  - `src/components/pet/cat-sounds.ts` — `soundMuted`, mute gating, `stopCatSound`, `setCatSoundMuted`, `isCatSoundMuted`, non-destructive stop on dispose; single shared audio channel
  - `src/app/globals.css` — cat look/drag/personality CSS plus existing petting styles; LF normalized
  - `src/app/page.tsx` — header raised to `relative z-40`; `CatControls` and `InteractiveCat` mounted
  - `src/app/landing/page.tsx` — header raised to `relative z-40`; `CatControls` and `InteractiveCat` mounted

  ### Features Implemented (Increment 3)
  - **Global visibility toggle** — OFF unmounts entirely; ON restarts idle; shared across `/` and `/landing`
  - **Global mute toggle** — mutes all 5 cat clips; state machine/animations continue; shared setting
  - **Dragging** — mouse/touch click-and-hold; 5px/9px thresholds; drag-vs-click distinction; viewport clamping; position saved on release; resize preservation; resume idle; pointer cancellation
  - **Cursor awareness** — subtle looking toward cursor only in `idle`/`sitting`/`looking`; amplitude ±1.6px/±0.8px/±1.5deg; smoothed; suppressed in all other states
  - **Personality behaviours** — 5 states using existing sprites/animations; anti-repeat excludes last 2; durations 850–3000ms; lower priority than feeding/sleeping/dragging
  - **Refined petting** — hover improvement retained; no repeated sounds; hover does not wake sleeping cat; touch long-press (420ms) starts petting; `manualHold` preserves position during petting
  - **Position memory** — `localStorage` persist; restore on return; clamp after resize; no DB
  - **Reset position** — unobtrusive popover button; resets position only
  - **Home page integration** — cat on `/` and `/landing` shared implementation; controls in headers; visibility OFF unmounts entirely
  - **State management** — priorities: dragging > feeding > sleeping > personality > autonomous; clean transitions; cursor look only in calm states

  ### Verification Results
  ```
  npx biome check ...          → 0 errors, 10 files
  npm run typecheck            → passed
  npm run build                → compiled successfully
  node cat-verify3.mjs         → 88/88 passed
  node cat-verify2-regression  → 94/94 passed (regression)
  node cat-resize-check.mjs    → 10/10 passed
  ```

  ### Increment 1/2 Confirmation
  - All original behaviours preserved: clicking reacts, feeding works, sleeping wakes on click, dragging clamps, position memory, visibility OFF/ON, mute, responsive design
  - `npm run build` compiles successfully with routes `/` and `/landing`
  - No new dependencies; framework-agnostic `CatController` + React `InteractiveCat` wrapper preserved

  ### Checklist
  - [x] Biome: 0 errors, 10 files
  - [x] Typecheck: passed
  - [x] Build: compiled successfully
  - [x] CDP suite 3: 88/88 passed
  - [x] CDP regression 2: 94/94 passed
  - [x] Resize/unmount: 10/10 passed
  - [x] No new dependencies
  - [x] Increment 1/2 behaviours preserved

  ## Notes
  - LF line endings preserved throughout (biome safe)
  - No competing controller, artwork redesign, duplicate audio managers, or independent cats per page
  - ZeroRelay design system, stack and all Increment 1/2 behaviour preserved