# Technical Architecture
```
src/game/engine/sim.ts     deterministic simulation (physics, traps, tension) -> emits events
src/game/levels/           data-only levels/worlds
src/game/render/iso.ts     Canvas 2D isometric renderer (swap point for Three.js)
src/game/render/props.ts   procedural environment art: wall/floor detail, crates, machines, decos, lights, emitters, skyline
src/game/render/util.ts    shared drawing helpers
src/game/input/            keyboard + touch -> world-space Input (iso-mapped; latches short taps)
src/game/audio/            procedural WebAudio engine + haptics
src/game/scoring/          score/stars
src/systems/{save,rankings,achievements}/  local persistence & derived progress
src/ui/{screens,hud,components}/  React UI;  src/app/App.tsx  navigation
```
Data flow: input → `step(sim)` → `sim.events` (sfx/haptic/banner/focus/died/won) → GameView dispatches to audio, haptics, HUD, save. Renderer only reads `sim`. Save is `localStorage` key `panicroom.save`, versioned (`v`), `normalize()` repairs/clamps anything corrupt. Future online: add a `SyncService` interface beside `save`; scores must be server-validated (RLS, rate limit, no service key in client) - not implemented.
Offline: `public/sw.js` cache-first (HTTPS/localhost only).
Quality presets change shadows, effects (particles/glow/fog), resolution scale; FPS cap 30/60.
