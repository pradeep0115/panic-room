# Test Plan
**Automated (run):** `npm test` - 66 checks (physics and trap behaviour on frozen fixture levels, wall-slide/corner-assist movement feel, resets, scoring, save corruption, and for every real level: bot completion, all shards reachable, every decoration on a valid tile, every trap anchored on floor). `npm run e2e` - 36 browser checks incl. WASD in screen and grid modes and adaptive quality (on and off): boot flow, every menu button, settings persistence, keyboard move/jump/pause/restart, completion → save → reload persistence, level unlock, corrupted save, Android-landscape emulation with real multi-touch (joystick + jump), no console errors, no horizontal overflow.
**Not yet done (required before public release):** real Android device (low + mid range) incl. FPS/memory/thermal; Safari/Firefox; rotation & background/resume on device; screen-reader/contrast audit; human playtest to tune difficulty, `timeTarget`, star thresholds; audio mix review on speakers/headphones.

## 3D update
- Unit: 101 checks (World 1 + World 2 data sanity, bot playthrough of all 10 levels, deco/trap anchoring).
- E2E (Playwright, software WebGL): 3D renderer active, camera-relative movement, `C` cycles the five views, avatar persistence, World 2 listed. Movement-timing tests run in Classic view because software-rendered 3D is too slow for wall-clock timing.
- Manual (NOT done): real-device GPU performance, scare pacing, readability of traps in the dark, first-person motion comfort.

## 100-level update
- Unit: all 100 levels run through the geometry bot, anchor and integrity checks (`npm test`).
- Trap bot: `npm run test:traps [worldId]` (slow). The 90 generated levels were beaten at generation time; hand-built levels 1-10 were beaten in a separate run.
- Manual TODO: human playtest of difficulty curve, theme readability on phones, real-device performance on the 90+ tile wide levels (e.g. w11-l3).
