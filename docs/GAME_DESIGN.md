# Game Design
**Pillars:** easy to start, difficult to master, unpredictable but fair. Every trap telegraphs (shake, crack, beep, light flicker, clue sign) before it hurts, and every death returns you to the start of the *current* level only, with traps reset and permanent progress kept.

## Traps (all in `sim.ts`, data in `levels/`)
| Trap | Tell | Reset |
|---|---|---|
| Collapsing floor `C` | shake + cracks + sound ~0.9s | on respawn |
| Wave collapse `R` (panic) | scripted sweep, shown on the map | on respawn |
| Laser barrier | visible beam sweeping a known range; clue sign | continuous |
| Blades | rotating, readable speed | continuous |
| Pressure plate `P` | click, camera focuses target, delay, falling block | on respawn |
| Fake exit `F` / false victory `V` / fake checkpoint `X` | clue signs beforehand; harmless pranks, never erase saved progress | on respawn |
| Control reversal `T` | warning tag + glitch sound, auto-restores | timer |
| Panic lockdown | alarm lever → doors close, countdown, waves | level restart |

## Tension (0 calm → 4 escape)
Computed from proximity to hazards/panic; rises fast, decays slowly. Drives vignette colour, ambient filter/volume, and heartbeat pulse. Calm = near-silence on purpose.

## Scoring
base = 800 + 200·difficulty; + up to 600 time bonus; +150/shard; −60/death (min 100). Stars: 1 clear, 2 ≤1.6× target & ≤6 deaths, 3 ≤ target & ≤3 deaths. **Untuned** - needs playtesting.
Ranks (RP is derived from best results, not attempts): Rookie 0, Survivor 100, Fearless 250, Phantom 450, Nightmare 700, Unbreakable 1000.
