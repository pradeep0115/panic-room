# Level Design
Levels are data: `src/game/levels/world1.ts` (ASCII tile grids + trap lists, see legend in `types.ts`). Authoring tiles: `W` wall, `#` floor, `H` raised, `B` crate (solid), `M` machine (solid, tall), plus the trap tiles in `types.ts`. Set-dressing goes in the level's `deco` list (see `Deco` in `types.ts`); decorations never affect gameplay and are validated by tests. Add a level = add a grid + `LevelDef`; no engine changes. Every level is verified by `tests/sim.test.ts` (rows match size, has start/exit, clue count matches, and a bot can physically complete it with traps off).

| # | Name | Teaches | Target |
|---|---|---|---|
| 1 | Entry Hall | move, jump over a raised block, cracked bridge; storage alcove shard | 30s |
| 2 | Wrong Door | fake exit decoy corridor, laser barriers; shard pocket | 36s |
| 3 | Pressure | pressure plate/falling block, fake checkpoint, control prank | 42s |
| 4 | False Victory | blades, raised ledge, collapse stones, false-victory door | 48s |
| 5 | Panic Room | alarm lever, closing doors, wave collapse, countdown | 34s |
