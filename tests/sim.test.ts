// Headless tests for the simulation. Run: npm test  (tsx tests/sim.test.ts)
import { ALL_LEVELS, floorNumber } from '../src/game/levels';
import { LEVELS_W1 as LEGACY } from './fixtures/legacyWorld1';
import type { LevelDef } from '../src/game/levels/types';
import { bestStartYaw, bossKindForFloor, createSim, step, topOf, type Input, type Sim } from '../src/game/engine/sim';
import { scoreRun } from '../src/game/scoring/scoring';
import { normalize, freshSave, updateSave, getSave } from '../src/systems/save/save';
import { evaluate } from '../src/systems/achievements/achievements';
import { claimLoginStreak, grantRewardedAdTokens, rewardedAdStatus, streakStatus } from '../src/systems/play/playServices';
import { rankInfo } from '../src/systems/rankings/rankings';
import { bfs, botPlay, key, type Node } from './botlib';
import { settle, view, REGEN_MS } from '../src/systems/wallet/wallet';

let pass = 0, fail = 0;
const ok = (cond: boolean, name: string, extra = '') => {
  if (cond) { pass++; console.log('  PASS', name); } else { fail++; console.log('  FAIL', name, extra); }
};
const IDLE: Input = { mx: 0, my: 0, jump: false, interact: false };
const run = (s: Sim, inp: Partial<Input>, secs: number) => {
  for (let i = 0; i < secs * 60; i++) step(s, { ...IDLE, ...inp }, 1 / 60);
};
/** Engine/physics/trap tests use frozen fixture layouts so redesigning real levels can't break them. */
const L = (id: string) => LEGACY.find((l) => l.id === id)!;
const noTraps = (l: LevelDef): LevelDef => ({ ...l, traps: [] });

console.log('Level data sanity');
for (const l of ALL_LEVELS) {
  ok(l.rows.every((r) => r.length === l.width) && l.rows.length === l.height, `${l.id} rows match declared size`);
  const joined = l.rows.join('');
  ok(joined.includes('S') && joined.includes('E'), `${l.id} has start and exit`);
  const clueSigns = (joined.match(/i/g) ?? []).length;
  ok(clueSigns === l.clues.length, `${l.id} clue signs (${clueSigns}) match clue texts (${l.clues.length})`);
}

console.log('Movement feel');
{
  // Screen-right on an iso grid is (+x,-y). Pushing it along the top wall of a corridor that runs along +x
  // must keep (nearly) full speed instead of the 70% a naive axis slide gives.
  const s = createSim(L('w1-l1'));
  run(s, { mx: 0, my: -1 }, 1.0); // park against the north wall (y ~ 3.26)
  const x0 = s.player.x;
  run(s, { mx: 0.7071, my: -0.7071 }, 1.0);
  const v = s.player.x - x0;
  ok(v > 3.9, 'sliding along a wall keeps ~full speed (screen-right in a diagonal corridor)', `dx=${v.toFixed(2)} (naive slide would be ~3.1)`);
}
{
  // Doorway/corner assist: a 1-tile gap is enterable even when slightly misaligned (0.2 tiles off).
  const s = createSim(L('w1-l2'));
  s.player.x = 7.5; s.player.y = 7.5 - 0.3; s.phase = 'playing';
  run(s, { mx: 1, my: 0 }, 1.2);
  ok(s.player.x > 9.2, 'walking through a 1-tile opening while slightly off-centre does not snag', `x=${s.player.x.toFixed(2)} y=${s.player.y.toFixed(2)}`);
}

console.log('Physics');
{
  const s = createSim(L('w1-l1'));
  run(s, {}, 1);
  ok(s.player.grounded && s.player.z === 0, 'stands on floor without sinking/falling');
  ok((s.phase as string) === 'ready', 'timer does not start until the player acts');
}
{
  const s = createSim(L('w1-l1'));
  run(s, { my: -1 }, 3); // walk "north" in world space into the back wall (y=2 row)
  ok(s.player.y >= 3 + 0.25, 'cannot walk through walls', `y=${s.player.y.toFixed(2)}`);
}
{
  const s = createSim(L('w1-l1'));
  s.player.x = 8.5; s.player.y = 4.5;
  run(s, { mx: 1 }, 0.4); // walk into the raised platform without jumping
  ok(s.player.x < 9 && s.player.z === 0, 'raised platform blocks walking (must jump)', `x=${s.player.x.toFixed(2)} z=${s.player.z}`);
  const s2 = createSim(L('w1-l1'));
  s2.player.x = 8.6; s2.player.y = 4.5;
  for (let i = 0; i < 60 * 1.5; i++) step(s2, { mx: i < 30 ? 0.3 : 0, my: 0, jump: i < 45, interact: false }, 1 / 60);
  ok(s2.player.z === 1 && s2.player.grounded, 'can jump onto a raised platform and stand on it', `z=${s2.player.z}`);
}
{
  const s = createSim(L('w1-l1'));
  run(s, { my: 1 }, 2.5); // walk off the south edge into the void
  ok(s.deaths === 1, 'falling into the void kills the player', `deaths=${s.deaths} phase=${s.phase}`);
  run(s, {}, 2.0);
  ok((s.phase as string) === 'ready' && s.player.x === s.start.x && s.deaths === 1, 'death respawns at THIS level start and keeps the death count');
}
{
  const s = createSim(L('w1-l1'));
  let jumps = 0;
  const p = s.player;
  for (let i = 0; i < 60 * 2; i++) { const z0 = p.vz; step(s, { mx: 0, my: 0, jump: true, interact: false }, 1 / 60); if (p.vz > 6 && z0 <= 6) jumps++; }
  ok(jumps === 1, 'holding jump does not auto-repeat jumps', `jumps=${jumps}`);
}
{
  const s = createSim(L('w1-l1'));
  s.player.x = 15.5; s.player.y = 4.5; s.phase = 'playing';
  run(s, {}, 0.1);
  run(s, {}, 0.5);
  const c = s.cells[4][15];
  ok(c.st === 'shake', 'collapsing floor starts shaking when stood on (warning state)', c.st);
  run(s, {}, 2.0);
  ok((s.phase as string) === 'dying' || (s.phase as string) === 'respawning' || (s.phase as string) === 'ready', 'standing on a collapsing floor eventually kills', s.phase);
  run(s, {}, 2.0);
  ok(s.cells[4][15].st === 'ok', 'collapsed floor is restored on respawn (traps reset)');
}

console.log('Traps');
{
  const lvl = L('w1-l2');
  const s = createSim(lvl);
  s.phase = 'playing';
  // park the player in the laser hall and verify a beam can kill, and a jump clears it
  const lz = s.lasers[0];
  s.player.x = lz.def.x; s.player.y = lz.def.y; s.player.z = 0;
  step(s, IDLE, 1 / 60);
  ok((s.phase as string) === 'dying', 'laser kills a grounded player in its path');
  const s2 = createSim(lvl);
  s2.phase = 'playing';
  s2.player.x = lz.def.x; s2.player.y = lz.def.y; s2.player.z = 1.0; s2.player.grounded = false; s2.player.vz = 0;
  step(s2, { ...IDLE, jump: true }, 1 / 60);
  ok(s2.phase === 'playing', 'player above laser height is not hit (lasers are jumpable)');
}
{
  const s = createSim(L('w1-l2'));
  const f = s.fakes.find((x) => x.ch === 'F')!;
  s.player.x = f.x; s.player.y = f.y; s.phase = 'playing';
  run(s, {}, 1.5);
  ok(f.state === 2, 'fake exit triggers prank and does NOT complete the level', `state=${f.state} phase=${s.phase}`);
  ok((s.phase as string) !== 'won', 'fake exit never wins');
}
{
  const s = createSim(L('w1-l3'));
  const pl = s.plates[0];
  s.player.x = pl.def.x + 0.5; s.player.y = pl.def.y + 0.5;
  run(s, { mx: 0.2 }, 0.1);
  ok(pl.state === 'armed', 'pressure plate arms when stepped on');
  s.player.x = pl.def.target[0] + 0.5; s.player.y = pl.def.target[1] + 0.5; s.player.vx = s.player.vy = 0;
  run(s, {}, 1.4);
  ok(s.deaths === 1, 'falling block kills a player standing in the red shadow', `deaths=${s.deaths}`);
}
{
  const s = createSim(L('w1-l3'));
  s.phase = 'playing';
  s.player.x = 15.5; s.player.y = 5.5;
  run(s, { mx: 1 }, 0.3);
  ok(s.rev.warn > 0 || s.rev.t > 0, 'glitch floor starts control-reverse prank (with a warning first)');
  run(s, {}, 4.5);
  ok(s.rev.t <= 0, 'reversed controls restore automatically');
}
{
  const s = createSim(L('w1-l4'));
  const v = s.fakes.find((f) => f.ch === 'V')!;
  s.player.x = v.x; s.player.y = v.y; s.phase = 'playing';
  run(s, {}, 0.3);
  ok(s.fakeWin > 0 && (s.phase as string) !== 'won', 'false victory door shows a fake win, not a real one');
}
{
  const lvl = L('w1-l5');
  const s = createSim(lvl);
  const pn = s.panels[0];
  s.player.x = pn.x; s.player.y = pn.y + 1; s.phase = 'playing';
  ok(s.exitLocked, 'exit is locked before the alarm panel is used');
  step(s, { ...IDLE, interact: true }, 1 / 60);
  ok(s.panic.active && !s.exitLocked && s.alarm, 'interacting with the panel starts panic mode and unlocks the exit');
  run(s, {}, 1.4);
  ok(s.tensionLevel >= 3, 'tension rises to PANIC/ESCAPE during lockdown', `tension=${s.tensionLevel}`);
  const p2 = createSim(lvl);
  p2.phase = 'playing'; p2.player.x = pn.x; p2.player.y = pn.y + 1;
  step(p2, { ...IDLE, interact: true }, 1 / 60);
  run(p2, { mx: 0, my: 0 }, lvl.panic!.seconds + 6);
  ok(p2.deaths >= 1, 'running out the lockdown timer (or the collapsing floor) is a loss, not a soft-lock');
}

console.log('Scoring / save');
{
  const lvl = L('w1-l1');
  const best = scoreRun(lvl, lvl.timeTarget * 0.8, 0, 1, 1);
  const slow = scoreRun(lvl, lvl.timeTarget * 3, 9, 0, 1);
  ok(best.stars === 3 && slow.stars === 1, 'star thresholds: fast+clean = 3, slow+deaths = 1', `${best.stars}/${slow.stars}`);
  ok(best.score > slow.score, 'faster, cleaner run scores higher');
  const sv = normalize({ nickname: '<script>alert(1)</script>', levels: { 'w1-l1': { cleared: true, bestStars: 99 } }, settings: { master: 5 } });
  ok(!/[<>()]/.test(sv.nickname), 'nickname is sanitized', sv.nickname);
  ok(sv.levels['w1-l1'].bestStars === 3 && sv.settings.master === 1, 'save values are clamped');
  ok(normalize('garbage' as unknown).v === freshSave().v, 'garbage save falls back to a fresh save');
}

// ---------------------------------------------------------------- bot playthrough
console.log('Bot playthrough (traps disabled, physics real)');

for (const l of ALL_LEVELS) {
  const r = botPlay(l);
  ok(r.won, `${l.id} "${l.name}" is physically completable (${r.time.toFixed(1)}s, target ${l.timeTarget}s)`, r.note);
}

console.log('World build integrity');
for (const l of ALL_LEVELS) {
  const s = createSim(noTraps(l));
  const cellCh = (x: number, y: number) => (l.rows[y] ?? '')[x] ?? '.';
  const find = (ch: string): Node | null => { for (let y = 0; y < s.h; y++) for (let x = 0; x < s.w; x++) if (l.rows[y][x] === ch) return { x, y }; return null; };
  const start = find('S')!;
  const shards: Node[] = [];
  for (let y = 0; y < s.h; y++) for (let x = 0; x < s.w; x++) if (l.rows[y][x] === 'K') shards.push({ x, y });
  const unreachable = shards.filter((k) => !bfs(s, start, k));
  ok(unreachable.length === 0 && shards.length >= 1, `${l.id}: every shard is reachable (${shards.length})`, JSON.stringify(unreachable));
  const walkable = (x: number, y: number) => { const c = cellCh(x, y); return c !== '.' && c !== 'W' && c !== 'M'; };
  const bad: string[] = [];
  for (const d of l.deco ?? []) {
    const x = Math.floor(d.x), y = Math.floor(d.y);
    if (['sign', 'vent', 'pipe', 'monitor', 'locker', 'door', 'panel', 'lamp'].includes(d.k)) {
      if (cellCh(x, y) !== 'W') bad.push(`${d.k}@${x},${y} not on a wall`);
      else if ((d.f ?? 'y') === 'y' ? cellCh(x, y + 1) === 'W' || cellCh(x, y + 1) === 'M' : cellCh(x + 1, y) === 'W' || cellCh(x + 1, y) === 'M') bad.push(`${d.k}@${x},${y} face hidden`);
    } else if (!walkable(x, y)) bad.push(`${d.k}@${x},${y} not on floor`);
  }
  ok(bad.length === 0, `${l.id}: ${l.deco?.length ?? 0} decorations all sit on valid tiles`, bad.join('; '));
  const anchors = l.traps.map((t: any) => ({ id: t.id, x: Math.floor(t.x), y: Math.floor(t.y) })).filter((t) => !walkable(t.x, t.y));
  ok(anchors.length === 0, `${l.id}: every trap is anchored on floor`, JSON.stringify(anchors));
}

// ---- best-run ghost (cosmetic recording)
import { GhostRecorder, decodeGhost, ghostAt } from '../src/game/engine/ghost';
{
  const r = new GhostRecorder();
  for (let i = 0; i <= 50; i++) r.sample(i * 0.05, { x: 4 + i * 0.1, y: 6.5, z: i === 30 ? 1.2 : 0, face: 0.79 });
  const enc = r.encode(); const g = decodeGhost(enc);
  ok(!!g && g.length >= 8, 'ghost recording encodes and decodes');
  const a = g ? ghostAt(g, 1.0) : null;
  ok(!!a && Math.abs(a.x - 6) < 0.15 && Math.abs(a.y - 6.5) < 0.05, 'ghost position interpolates along the recorded path', JSON.stringify(a));
  ok(g ? ghostAt(g, 99) === null : false, 'ghost disappears after the recorded run ends');
  ok(decodeGhost('zz,!!,1') === null && decodeGhost('') === null && decodeGhost(null) === null, 'corrupt ghost data is rejected');
  r.sample(0.0, { x: 1, y: 1, z: 0, face: 0 });
  ok((decodeGhost(r.encode()) ?? []).length === 0 || (decodeGhost(r.encode()) ?? []).length < 8, 'restarting an attempt clears the recording');
}

console.log('Token wallet');
{
  const T0 = 1_000_000_000_000;
  ok(settle({ tokens: 10, at: T0 }, T0 + 5e6).tokens === 10, 'full wallet stays at 10');
  ok(settle({ tokens: 0, at: T0 }, T0 + REGEN_MS - 1).tokens === 0, 'no token before 2 minutes');
  ok(settle({ tokens: 0, at: T0 }, T0 + REGEN_MS).tokens === 1, 'one token after 2 minutes');
  ok(settle({ tokens: 0, at: T0 }, T0 + REGEN_MS * 10).tokens === 10, 'full recharge from empty takes 20 minutes');
  ok(settle({ tokens: 0, at: T0 }, T0 + REGEN_MS * 99).tokens === 10, 'never exceeds 10');
  ok(settle({ tokens: 3, at: T0 + 5000 }, T0).tokens === 3, 'clock moved backwards never mints tokens');
  const v = view({ tokens: 4, at: T0 }, T0 + 30_000);
  ok(v.tokens === 4 && v.msToNext === REGEN_MS - 30_000 && v.msToFull === REGEN_MS - 30_000 + 5 * REGEN_MS, 'countdown to next and to full');
  const sv = normalize({ wallet: { tokens: 999, at: 'x' } }); ok(sv.wallet.tokens === 10, 'corrupt wallet is clamped');
  ok(normalize({ wallet: { tokens: -4, at: 1 } }).wallet.tokens === 0, 'negative tokens clamp to 0');
  ok(freshSave().wallet.tokens === 10, 'a new player starts with 10 tokens');
}
console.log('Horror levels');
{
  const hz = ALL_LEVELS.filter((l) => l.horror);
  ok(hz.length === 10, `10 horror levels flagged (got ${hz.length})`);
  ok(hz.every((l) => l.trapTypes[0] === 'HORROR' && l.intro.length > 20), 'horror levels have tags and their own intro');
  ok(new Set(hz.map((l) => l.world)).size === hz.length, 'at most one horror level per world');
}

console.log('Wall-climb exploit');
{
  const lv = ALL_LEVELS.find((l) => l.id === 'w1-l1')!; const sim = createSim(lv);
  const crate = { x: 10.5, y: 16.5 }; // crate right next to House 1 south wall at y=15
  sim.player.x = crate.x; sim.player.y = crate.y; sim.player.z = 1.0; sim.player.grounded = true; sim.phase = 'playing';
  let onWall = false;
  for (let i = 0; i < 360; i++) { step(sim, { mx: 0, my: -1, jump: i % 20 < 2, interact: false }, 1 / 60); const c = sim.cells[Math.floor(sim.player.y)]?.[Math.floor(sim.player.x)]; if (c && c.kind === 'wall') onWall = true; if (sim.phase !== 'playing') break; }
  ok(!onWall, 'a player hopping from a crate can never enter a wall cell (no standing on walls)');
  ok(topOf(sim.cells[15][10]) === Infinity, 'wall cells are solid at any height');
}

console.log('Regressions & new systems');
{
  // Negative dt (e.g. rAF timestamp earlier than mount performance.now()) must NEVER drop player through floor
  const sim = createSim(ALL_LEVELS[0]);
  step(sim, IDLE, -0.25);
  step(sim, IDLE, -0.05);
  run(sim, {}, 0.5);
  ok(sim.player.z === 0 && sim.player.grounded && sim.deaths === 0, 'negative dt never clips player through the floor', `z=${sim.player.z} grounded=${sim.player.grounded} deaths=${sim.deaths}`);

  // Specific reverse-control zone duration honored when multiple reverse zones exist
  const base = L('w1-l3');
  const multiRev: LevelDef = {
    ...base,
    traps: [
      { id: 'r1', kind: 'reverse', x: 2, y: 3, w: 2, h: 2, duration: 1.0 },
      { id: 'r2', kind: 'reverse', x: 15, y: 5, w: 3, h: 2, duration: 4.5 },
    ],
  };
  const sr = createSim(multiRev);
  sr.phase = 'playing'; sr.player.x = 16; sr.player.y = 5.5;
  run(sr, { mx: 0.1 }, 0.65); // trigger warn (0.5s) -> active
  ok(sr.rev.t > 3.5, 'reverse trap uses the specific entered zone duration', `rev.t=${sr.rev.t.toFixed(2)}`);

  // bestStartYaw points into open corridor on w1-l1 and never faces a wall immediately adjacent on any level
  const s1 = createSim(ALL_LEVELS[0]);
  ok(bestStartYaw(s1) === 0, 'w1-l1 bestStartYaw faces down the reception hall (+X)');
  const badStart = ALL_LEVELS.filter((lv) => {
    const sm = createSim(lv);
    const yw = bestStartYaw(sm);
    const dx = Math.round(Math.cos(yw)), dy = Math.round(Math.sin(yw));
    const ahead = sm.cells[Math.floor(sm.start.y) + dy]?.[Math.floor(sm.start.x) + dx];
    return !ahead || ahead.kind === 'wall' || ahead.kind === 'void';
  });
  ok(badStart.length === 0, 'bestStartYaw never faces an immediate wall or void on any of the 100 levels', badStart.map((x) => x.id).join(','));

  // Minimap setting persists & defaults to true
  ok(freshSave().settings.minimap === true && normalize({ settings: { minimap: false } }).settings.minimap === false, 'minimap setting defaults on and persists off');

  // New achievements & endgame ranks
  const sv = freshSave();
  sv.stats.totalClears = 1;
  const horrorLvl = ALL_LEVELS.find((l) => l.horror)!;
  const res = scoreRun(horrorLvl, horrorLvl.timeTarget * 0.5, 0, 2, 2);
  const earned = evaluate(sv, res, { horrorFull: true, beatBest: true });
  ok(earned.includes('shard-hunter') && earned.includes('ghost-racer') && earned.includes('horror-survivor'), 'new achievements evaluate cleanly', earned.join(','));
  ok(rankInfo(2600).name === 'Legend' && rankInfo(5100).name === 'Apex', 'endgame ranks scale up to 100-level campaign');
}

import { canClaimDaily, DAILY_BONUS_MS } from '../src/systems/wallet/wallet';
import { LEGAL_BANNER, PRIVACY, TERMS } from '../src/config/legal';
console.log('Play Store readiness & daily bonus');
{
  const T0 = 1_700_000_000_000;
  ok(canClaimDaily(0, T0), 'fresh save can claim daily bonus');
  ok(!canClaimDaily(T0, T0 + DAILY_BONUS_MS - 1000), 'cannot re-claim daily bonus before 24h');
  ok(canClaimDaily(T0, T0 + DAILY_BONUS_MS), 'can claim daily bonus after 24h');
  ok(!canClaimDaily(T0 + 5000, T0), 'clock moved backwards cannot exploit daily bonus');
  const allLegal = [LEGAL_BANNER, ...PRIVACY.flatMap((s) => [s.h, ...s.p]), ...TERMS.flatMap((s) => [s.h, ...s.p])].join(' ');
  ok(!allLegal.includes('DRAFT') && !allLegal.includes('NOT YET SET') && !allLegal.includes('[PUBLISHER'), 'legal policies contain zero DRAFT or placeholder brackets');
}

import { dailyChallengeFor, nextEndlessLevel } from '../src/game/modes/modes';
import { missionsForDate } from '../src/systems/missions/missions';
import { runCoins, TRAILS, BEAMS, SHOP_SKINS } from '../src/systems/shop/shop';
import { pickOverseerLine, resetOverseerCooldowns } from '../src/systems/overseer/overseer';
import { biomeForFloor, BIOMES } from '../src/game/render/gl/biomes';
console.log('Action mechanics, Stalker AI, EMP Pulse, Overseer AI, Modes & Armory');
{
  // Tactical Dash burst + cooldown + 3D afterimages & shockwave ring
  const sd = createSim(L('w1-l1'));
  step(sd, { mx: 1, my: 0, jump: false, interact: false, dash: true }, 1 / 60);
  ok(sd.player.dashT > 0 && sd.player.dashCd > 1.0 && sd.player.dashesUsed === 1, 'tactical dash triggers speed burst and cooldown', `dashT=${sd.player.dashT} cd=${sd.player.dashCd}`);
  ok(Math.hypot(sd.player.vx, sd.player.vy) > 8.8, 'dash speed exceeds 2x run speed');
  for (let i = 0; i < 6; i++) step(sd, { mx: 1, my: 0, jump: false, interact: false }, 1 / 60);
  ok(sd.afterimages.length >= 1 && sd.rings.length >= 1, 'dash leaves 3D hologram afterimages and shockwave ring');

  // EMP Pulse stuns Cyber-Stalker, jams Cameras & disrupts Lasers cleanly!
  const se = createSim(ALL_LEVELS.find((l) => l.id === 'w2-l2')!, { enableStalker: true, enableCams: true });
  se.phase = 'playing';
  se.player.x = se.stalker!.x + 1.2;
  se.player.y = se.stalker!.y;
  step(se, { mx: 0, my: 0, jump: false, interact: false, emp: true }, 1 / 60);
  ok(se.empWave.active && se.player.empCd > 9 && se.player.empUsed === 1, 'EMP Pulse fires expanding wave and enters cooldown');
  ok(se.stalker!.stunT > 3.5, 'EMP Pulse stuns nearby Cyber-Stalker for 4s', `stunT=${se.stalker!.stunT}`);
  // Walk right next to stunned Stalker — must NOT kill player while stunned!
  se.player.x = se.stalker!.x + 0.25;
  se.player.y = se.stalker!.y;
  step(se, IDLE, 1 / 60);
  ok(se.phase === 'playing', 'EMP-stunned Stalker cannot catch player');

  // EMP Pulse jams lasers so player can safely walk through them + Shard pickup recharges EMP!
  const slEmp = createSim(L('w1-l2'));
  slEmp.phase = 'playing';
  const lz0 = slEmp.lasers[0];
  slEmp.player.x = lz0.def.x; slEmp.player.y = lz0.def.y;
  step(slEmp, { mx: 0, my: 0, jump: false, interact: false, emp: true }, 1 / 60);
  ok(lz0.jamT > 2.0 && slEmp.phase === 'playing', 'EMP Pulse disrupts active lasers and prevents laser death');
  if (slEmp.shards.length > 0) {
    slEmp.player.x = slEmp.shards[0].x; slEmp.player.y = slEmp.shards[0].y;
    step(slEmp, IDLE, 1 / 60);
    ok(slEmp.player.empCd === 0, 'collecting a Shard instantly recharges EMP Pulse');
  }

  // Overseer Facility AI reactive transmissions & cooldowns
  resetOverseerCooldowns();
  const ov1 = pickOverseerLine('emp_stalker', 10_000);
  const ovSpam = pickOverseerLine('emp_stalker', 10_500);
  const ov2 = pickOverseerLine('fake', 10_500);
  ok(ov1 !== null && ov1.line.length > 10 && ovSpam === null && ov2 !== null && ov2.mood === 'mock', 'Overseer AI generates contextual lines and respects anti-spam cooldowns');

  // Near-Miss Adrenaline Combo + Slow-Mo hit-stop
  const sl = createSim(L('w1-l2'));
  sl.phase = 'playing';
  const l0 = sl.lasers[0];
  const off = Math.sin(l0.ang) * l0.def.range;
  sl.player.x = l0.def.axis === 'x' ? l0.def.x + off + 0.48 : l0.def.x;
  sl.player.y = l0.def.axis === 'y' ? l0.def.y + off + 0.48 : l0.def.y;
  sl.player.vx = 3.5; sl.player.vy = 0;
  step(sl, { mx: 1, my: 0, jump: false, interact: false }, 1 / 60);
  ok(sl.combo >= 1 && sl.comboScore >= 120 && sl.slowMo > 0, 'skimming active laser triggers Near-Miss combo & slow-mo hit-stop', `combo=${sl.combo} slowMo=${sl.slowMo}`);

  // Stalker Hunter AI & Sweeping Security Cameras
  const sh = createSim(ALL_LEVELS.find((l) => l.id === 'w2-l2')!, { enableStalker: true, enableCams: true });
  ok(sh.stalker !== null && sh.stalker.waypoints.length >= 2, 'horror level spawns patrolling Stalker hunter');
  ok(sh.cams.length >= 1, `security cameras spawn along corridors (got ${sh.cams.length})`);
  sh.phase = 'playing';
  const sx0 = sh.stalker!.x, sy0 = sh.stalker!.y;
  for (let i = 0; i < 30; i++) step(sh, IDLE, 1 / 60);
  ok(Math.hypot(sh.stalker!.x - sx0, sh.stalker!.y - sy0) > 0.2, 'Stalker actively patrols waypoints');

  // Daily Challenge & Endless Escalation & Missions & Armory
  const d1 = dailyChallengeFor('2026-12-29'), d2 = dailyChallengeFor('2026-12-29');
  ok(d1.level.id === d2.level.id && d1.modifierName === d2.modifierName, 'Daily Challenge is deterministic per UTC date');
  const e0 = nextEndlessLevel(0, [], 42), e5 = nextEndlessLevel(5, [e0.level.id], 42);
  ok(e5.speedScale > e0.speedScale && e5.level.id !== e0.level.id, 'Endless mode escalates trap speed and rotates rooms');
  const ms = missionsForDate('2026-12-29');
  ok(ms.length === 3 && new Set(ms.map((m) => m.kind)).size === 3, 'Daily Missions generate 3 distinct tasks');
  ok(runCoins(3, 0, 2, 3, true) > runCoins(3, 0, 2, 3, false) && TRAILS.length === 6 && BEAMS.length === 6 && SHOP_SKINS.length >= 6, 'Coin rewards and Armory catalog verified');

  // Floors 01..100, Big Multi-House Compounds, Safe Hiding Spots, Backward Hidden Warp Traps, Mines & Chaos
  ok(floorNumber(ALL_LEVELS[0].id) === 1 && floorNumber(ALL_LEVELS[ALL_LEVELS.length - 1].id) === 100, 'floorNumber maps all 100 levels cleanly to Floors 01..100');
  const first10Big = ALL_LEVELS.slice(0, 10).every((lv) => lv.width >= 54 && lv.height >= 36 && (lv.houses?.length ?? 0) === 6);
  ok(first10Big, 'Floors 01..10 are massive 58x40 multi-house compounds with 6 enterable buildings each');
  const expandedCount = ALL_LEVELS.slice(10).filter((lv) => (lv.houses?.length ?? 0) >= 2).length;
  ok(expandedCount >= 60, `Worlds 3..11 automatically expanded with enterable side houses (${expandedCount}/90)`);

  const sg = createSim(ALL_LEVELS.find((l) => l.id === 'w2-l2')!, { enableStalker: true, enableGadgets: true, enableMines: true, enableWarps: true, enableChaos: true });
  sg.phase = 'playing';
  ok(sg.jumpPads.length >= 1 && sg.warps.length >= 2 && sg.mines.length >= 1 && sg.safeSpots.length >= 5, `big compound gadgets & safe spots spawned (jp=${sg.jumpPads.length}, warps=${sg.warps.length}, mines=${sg.mines.length}, safeSpots=${sg.safeSpots.length})`);
  // Test Anti-Grav Jump Pad launch (must survive !inp.jump!)
  const jp0 = sg.jumpPads[0];
  sg.player.x = jp0.x; sg.player.y = jp0.y; sg.player.z = 0;
  step(sg, IDLE, 1 / 60);
  ok(sg.player.vz > 10.5, 'Anti-Gravity Jump Pad launches player sky-high without holding jump', `vz=${sg.player.vz}`);
  // Test Hidden Trap Teleporters: NEVER shortcut toward exit — ALWAYS yank player strictly FARTHER from exit!
  const ex0 = sg.exits[0];
  const allWarpsBackward = sg.warps.every((w) => Math.hypot(w.toX - ex0.x, w.toY - ex0.y) > Math.hypot(w.x - ex0.x, w.y - ex0.y) + 2.0);
  ok(allWarpsBackward, 'EVERY Hidden Trap Teleporter yanks player strictly FARTHER from the exit (never an easy clear!)');
  const wp0 = sg.warps[0];
  ok(wp0.revealed === false, 'Trap Teleporter starts completely hidden (unrevealed)');
  sg.player.x = wp0.x; sg.player.y = wp0.y; sg.player.z = 0; sg.player.vz = 0; sg.player.warpCd = 0;
  step(sg, IDLE, 1 / 60);
  ok(Math.hypot(sg.player.x - wp0.toX, sg.player.y - wp0.toY) < 0.25 && wp0.revealed === true && sg.player.warpCd > 1.5, 'Hidden Trap Teleporter ambushes, warps backward, and reveals on step');
  // Test House Exploration Discovery!
  const h0 = sg.houses[0];
  sg.player.x = h0.x0 + 2.5; sg.player.y = h0.y0 + 2.5; sg.player.z = 0;
  step(sg, IDLE, 1 / 60);
  ok(h0.visited && sg.housesVisited >= 1 && sg.currentHouse === h0.name, 'Stepping inside a house tracks discovery & displays house name');
  // Test Safe Hiding Locker protects player from an attacking Cyber-Stalker!
  const sp0 = sg.safeSpots[0];
  sg.player.x = sp0.x + Math.cos(sp0.yaw) * 0.6;
  sg.player.y = sp0.y + Math.sin(sp0.yaw) * 0.6;
  sg.player.z = 0;
  sg.stalker!.x = sp0.x + Math.cos(sp0.yaw) * 1.4;
  sg.stalker!.y = sp0.y + Math.sin(sp0.yaw) * 1.4;
  sg.stalker!.state = 'chase';
  sg.stalker!.stunT = 0;
  step(sg, { ...IDLE, interact: true }, 1 / 60);
  ok(sg.player.hiding && sp0.occupied && (sg.stalker!.state as string) === 'search', 'Safe Locker hides player & forces chasing Stalker into search state', `hiding=${sg.player.hiding} st=${sg.stalker!.state}`);
  // Even if Stalker stands right on top of the locker, player MUST survive safely while hiding!
  sg.stalker!.x = sp0.x; sg.stalker!.y = sp0.y;
  for (let i = 0; i < 60; i++) step(sg, IDLE, 1 / 60);
  ok(sg.phase === 'playing' && sg.player.hiding, 'Stalker CANNOT kill or spot player inside a Safe Hiding Spot');
  // Exit locker cleanly with interact
  step(sg, { ...IDLE, interact: true }, 1 / 60);
  ok(!sg.player.hiding && !sp0.occupied, 'Player cleanly exits Safe Hiding Spot on interact');
  // Test 12 Distinct Real-World Biomes rotate across consecutive Floors (including outdoor Park & Rainy Alley!)
  const first12 = new Set(Array.from({ length: 12 }, (_, i) => biomeForFloor(i + 1).id));
  ok(first12.size === 12 && Object.keys(BIOMES).length === 12 && BIOMES.park.outdoor && BIOMES.courtyard.rain, '12 unique real-world floor biomes verified (Lab, Library, Supermarket, Outdoor Park, Armory, Classroom, Hospital, etc.)');
  // Test Proximity Mine arming, detonation & blasting/stunning Cyber-Stalker!
  const m0 = sg.mines[0];
  sg.stalker!.x = m0.x; sg.stalker!.y = m0.y; sg.stalker!.stunT = 0; sg.stalker!.state = 'alert'; sg.stalker!.alertT = 2;
  sg.player.x = m0.x + 0.9; sg.player.y = m0.y; sg.player.z = 0;
  step(sg, IDLE, 1 / 60);
  ok(m0.state === 'armed', 'Proximity Blast Mine arms on approach');
  // Move player cleanly to safe start tile while Stalker remains inside blast radius!
  sg.player.x = sg.start.x; sg.player.y = sg.start.y;
  for (let i = 0; i < 60; i++) step(sg, IDLE, 1 / 60);
  ok(m0.state === 'blown' && sg.stalker!.stunT > 3.5 && sg.phase === 'playing', 'Proximity Mine detonation blasts/stuns Stalker & rewards player dodge', `state=${m0.state} stunT=${sg.stalker!.stunT}`);
  // Test Chaos Anomaly trigger
  sg.time = 14.0;
  step(sg, IDLE, 1 / 60);
  ok(sg.anomaly.kind !== 'none' && sg.anomaly.t > 5.0, `Live Facility Chaos Anomaly activates (${sg.anomaly.kind})`);

  // Test Milestone Boss Floors (F10..F100), 4 Boss Archetypes, Power Breakers & Hunter Drone!
  ok(
    bossKindForFloor(10) === 'screamer' && bossKindForFloor(20) === 'wraith' && bossKindForFloor(30) === 'warden' && bossKindForFloor(100) === 'apex' && bossKindForFloor(5) === 'none',
    'Milestone Boss rotation verified (F10 Screamer, F20 Wraith, F30 Warden, F100 Apex Overseer)',
  );
  const f10 = ALL_LEVELS[9]; // Floor 10
  const sb = createSim(f10, { enableStalker: true, bossKind: 'screamer' });
  sb.phase = 'playing';
  ok(sb.bossKind === 'screamer' && sb.stalker?.bossKind === 'screamer' && sb.fuses.length === 2 && sb.exitLocked, 'Boss Floor spawns Boss Stalker + 2 Power Breakers & locks exit');
  // Flip both Power Breakers and verify circuit restoration!
  for (const fz of sb.fuses) {
    sb.player.x = fz.x; sb.player.y = fz.y; sb.player.z = 0;
    step(sb, { ...IDLE, interact: true }, 1 / 60);
  }
  ok(sb.fusesFlipped === 2 && (sb.level.locksExit ? sb.exitLocked : !sb.exitLocked), 'Flipping all Boss Power Breakers restores sector power cleanly');
  // Test Twin Warden + Hunter Recon Drone + EMP frying BOTH!
  const f30 = ALL_LEVELS[29]; // Floor 30
  const sw = createSim(f30, { enableStalker: true, bossKind: 'warden' });
  ok(!!sw.bossDrone && sw.stalker?.bossKind === 'warden', 'Twin Warden Boss Floor spawns Recon Hunter Drone');
  sw.player.x = sw.bossDrone!.x + 1.0; sw.player.y = sw.bossDrone!.y; sw.player.z = 0; sw.player.empCd = 0;
  sw.phase = 'playing';
  step(sw, { ...IDLE, emp: true }, 1 / 60);
  ok(sw.bossDrone!.stunT > 4.5, 'EMP Pulse stuns Boss Recon Hunter Drone cleanly');

  // Test Play Store Retention: 7-Day Login Streak Calendar + Day 7 Golden Apex Skin + Rewarded Token Refill!
  const baseDay = Date.UTC(2026, 5, 1, 12, 0, 0);
  updateSave((d) => { d.loginStreak = 0; d.lastStreakDate = ''; d.coins = 0; d.wallet = { tokens: 2, at: baseDay }; d.ownedCosmetics = []; d.rewardedAdsDate = ''; d.rewardedAdsCount = 0; });
  for (let day = 0; day < 7; day++) {
    const now = baseDay + day * 86_400_000;
    const res = claimLoginStreak(now);
    if (day === 0) ok(res.ok && res.day === 1, '7-Day Login Streak claims Day 1 reward cleanly');
    if (day === 0) ok(!claimLoginStreak(now).ok, '7-Day Login Streak cannot be double-claimed on the same UTC day');
    if (day === 6) ok(res.ok && res.day === 7 && getSave().ownedCosmetics.includes('skin:apex_gold'), '7-Day Login Streak Day 7 unlocks exclusive Golden Apex skin');
  }
  ok(streakStatus(getSave(), baseDay + 6 * 86_400_000).totalStreak === 7, '7-Day Login Streak tracks 7 consecutive days');
  updateSave((d) => { d.wallet = { tokens: 1, at: baseDay }; });
  ok(rewardedAdStatus(getSave(), baseDay).canWatch && grantRewardedAdTokens(baseDay) && getSave().wallet.tokens === 4, 'Optional Rewarded Ad Supply grants +3 tokens cleanly');
  const bossAch = evaluate(getSave(), { levelId: 'w11-l10', time: 15, deaths: 0, shards: 2, shardsTotal: 2, score: 5000, stars: 3 }, { bossFloor: true, floorNum: 100 });
  ok(bossAch.includes('boss-slayer') && bossAch.includes('apex-conqueror'), 'Boss Slayer & Apex Conqueror achievements evaluate cleanly');
}

console.log(`\n${pass} passed, ${fail} failed`);
if (fail) process.exit(1);
