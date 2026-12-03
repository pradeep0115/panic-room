# PANIC ROOM

Isometric suspense / prank / trap-survival game. Solo, offline-first, desktop + mobile browsers (Android packaging via Capacitor planned).

## Run
```bash
npm install            # react, react-dom, esbuild, typescript, tsx (+ @types/*)
npm run dev            # build + watch + serve on http://localhost:5173
npm run build          # production bundle -> dist/
npm run preview        # serve dist/ on :5173
npm test               # 66 simulation/scoring/save/world-build tests, incl. bot playthrough of all 5 levels
npm run typecheck      # tsc --noEmit
npm run e2e            # headless browser test (needs `npm run build && npm run preview` running; Playwright installed)
```
Deploy: upload `dist/` to any static HTTPS host (Vercel: framework "Other", output dir `dist`, build `npm run build`).

## What's new (3D update)
- **Real 3D (WebGL2, no dependencies):** lit/fogged world with point lights, a flashlight, soft shadows (shadow map), procedural materials, articulated **male and female human characters** (idle/run/jump/fall/land/fear/surprise/death/victory animations). Pick the avatar in CHARACTER (outfit colours come from the skin).
- **Camera views (press `C` in game, or the camera button):** Third person (default), First person, Isometric 3D, Visitor (floating spectator), Classic 2.5D (original canvas renderer, also the automatic fallback when WebGL2 is missing). Look with mouse drag (click to capture the mouse in first person), `Q`/`X`, or by dragging on touch screens. Movement is camera-relative in third/first/visitor views.
- **Horror layer** (Settings > Controls > Horror intensity: Lit / Dim / Dark): darkness that closes in around you, flashlight, tension-driven vignette and heartbeat, lights that cut out at high tension, red eyes in the abyss, and a cosmetic "watcher" that appears at the edge of the dark and vanishes when you look at it (rare jump-scare on Dark). All of it is cosmetic — it never changes traps or collision, so deaths stay fair and learnable.
- **World 2: The Haunted Mansion** — 5 more levels (10 total), unlocked after World 1. Uses the existing trap set with a candle-lit, wood-and-wallpaper look.

- **Best-run ghost:** a glowing copy of your fastest clear of each level runs alongside you (Settings > Controls toggle). It is only a recording; it never affects the simulation.

## Honest status
**Done and tested:** World 1 "The Unknown Facility" - 5 levels; traps: collapsing floors, moving laser barriers, spinning blades, pressure plates + falling blocks, fake exits, fake checkpoints, false-victory prank, control-reversal prank, panic lockdown (alarm, closing doors, wave-collapse, countdown). Tension system (5 levels) driving lighting/audio. Procedural WebAudio sound + music layers, volume buses, mute, background pause. Haptics. Local save (versioned, corruption-safe), scoring, stars, ranks (local), achievements, skins. All 19 screens. Keyboard + multi-touch controls. Movement: wall-sliding keeps full speed along diagonal corridors, corner assist at doorways, and a Settings option for SCREEN (W = up the screen) or GRID (keys follow the floor tiles) keyboard mapping. Larger multi-room levels with side rooms and shards, set-dressing (machines, crates, lockers, signs, pipes, vents, monitors, lamps, floor markings, light pools, steam/sparks/drips, distant skyline), walls fade out when they hide the player, and graphics auto-step down if the frame rate can't be held (toggle in Settings). Settings (graphics/audio/controls/accessibility/data) that change real behaviour.

**Deviations from the master prompt (and why):**
- **No Three.js / R3F / Rapier / Zustand / Supabase / Capacitor / Vite.** The build sandbox had no npm registry access. Rendering is a custom Canvas 2D isometric renderer; physics is a custom deterministic tile simulation (tested). The sim (`src/game/engine/sim.ts`) has no DOM/render dependency, so a Three.js renderer can replace `src/game/render/iso.ts`. Esbuild replaces Vite.
- **Art is procedural** (no GLB models, no normal/roughness maps, no bloom). Player animations are procedural (idle/walk/jump/fall/land/death/respawn/victory/surprise/fear) not skeletal.
- **Worlds 3-5 are listed as "coming soon"**, not playable. World 2 reuses World 1's trap mechanics (no mansion-specific moving walls / fake stairs yet).
- **3D is WebGL2 with procedural box-built models**, not Three.js and not imported GLB art; the characters are blocky low-poly. It looks decent in headless screenshots but has only been run on software rendering — GPU/phone performance is unmeasured. If it is slow, lower Settings > Graphics or switch the view to Classic.
- **Horror/scare tuning is first pass and unplaytested** — I verified it renders and doesn't error, not that it is scary or fun.
- **Performance (honest note):** measured only in headless software-rendered Chromium (no GPU): ~50 fps on LOW, ~25 fps on MEDIUM, ~15-45 fps on HIGH depending on window size. That is not representative of a phone GPU, and nothing is promised for real devices until tested. Auto quality exists as a safety net.

**Not done:** Android build, real-device test, Vercel deployment, human playtesting (score/star thresholds are untuned first-pass), performance measurements on real low-end phones, no frame-rate claims made. Legal pages are drafts with placeholders.

## Next steps
1. (Optional) port the WebGL2 renderer to Three.js/R3F — `src/game/render/gl/` only reads the `Sim`.
2. `npm i @capacitor/core @capacitor/android && npx cap add android` (haptics hook already supports Capacitor).
3. Playtest on a real Android device; tune `timeTarget` and star thresholds.
4. Fill legal placeholders, have them reviewed.

## What's new (100-level update)
- **100 levels in 11 worlds.** Worlds 1-2 are hand-built; worlds 3-11 (Sewers, Frozen Morgue, Neon Arcade, Buried Temple, Reactor Core, Midnight Carnival, Hollow Deep, Ember Vault, Silent Ward) are generated by `tools/genlevels.ts` from validated corridor segments (gaps, crates, raised floor, crumbling floor, pressure plates, lasers, blades, control flips) plus a lockdown finale per world.
- **15 selectable colour themes** (Settings > Graphics > Colour theme). "Auto" uses each world's own palette; applies when a level starts.
- **Level select** has a chip per world. A world opens once 5 levels of the previous world are cleared.
- **Validation:** `npm test` (736 checks: every level is physically completable with traps off, anchors, clues, ids) and `npm run test:traps` (look-ahead bot must beat every level with traps ON, up to 5 tries). `docs/LEVEL_REPORT.md` lists per-level bot results. Bot results are a fairness proxy, not a human playtest.
- Regenerate: `npx tsx tools/genlevels.ts <3..11>` then `npm run gen:levels`.

## What's new (tokens + horror update)
- **Tokens & respawns.** Every level run (start, restart, replay, next level) costs 1 token. Each token gives 6 respawns; on the 7th death you choose: burn 1 more token for 6 more respawns, or give up. Max 10 tokens, +1 every 2 minutes (full recharge from 0 = 20 min; tokens also regenerate while the game is closed). R now opens the pause menu so restarts never cost a token by accident. The wallet is local-only: a player can reset it by clearing site data, which is fine for a no-ads, no-purchases game but is not anti-cheat.
- **10 HORROR levels** (w2-l2 and level 6 of worlds 3-11). Same fair, bot-validated layouts, but forced darkness, sudden blackouts with a pale shape, early jump scares, heartbeat and whispers. Cosmetic only. Settings > Controls > Horror levels: OFF / MILD / FULL. Reduced-flash mode still removes flashing.
- Fixes: Settings theme picker layout (squashed tab bar), world ENTER now opens that world, Levels screen shows a tab per world.
- Tests: `npm test` (749), `npm run test:e2e` (original suite + `tests/e2e_tokens.mjs`).

## What's new (layout variety + wall exploit fix)
- Walls and machines are solid at any height, so a crate can no longer be used to hop onto a wall and skip a level (regression test in `npm test`).
- The 90 generated levels were regenerated with five different layouts (hall, serpentine lanes, fork with a dead end, island arena, chain of puzzle chambers) plus varied lockdown finales; all re-validated by the geometry bot and the look-ahead trap bot.
