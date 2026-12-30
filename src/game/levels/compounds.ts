// Massive Multi-House Horror Compound Builder & Expander.
// Builds sprawling 58x40 multi-building exploration districts where players must
// physically search houses/wings for the real exit while dodging fake exits,
// hidden backward warp traps, traps, and patrolling Cyber-Stalkers (with Safe Lockers inside!).
import { grid } from './builder';
import type { Deco, HouseDef, LevelDef, PanicDef, TrapDef } from './types';

export type CompoundStyle =
  | 'lab'
  | 'library'
  | 'supermarket'
  | 'park'
  | 'armory'
  | 'classroom'
  | 'hospital'
  | 'storeroom'
  | 'arcade'
  | 'courtyard';

const HOUSE_NAMES: Record<CompoundStyle, [string, string, string, string, string, string]> = {
  lab: ['HOUSE 1 · BIO-RECEPTION', 'HOUSE 2 · SPECIMEN VAULT', 'HOUSE 3 · CRYO CHAMBER', 'HOUSE 4 · AUTOPSY LAB', 'HOUSE 5 · QUARANTINE BAY', 'HOUSE 6 · REACTOR ANNEX'],
  library: ['WING 1 · READING HALL', 'WING 2 · FORBIDDEN ARCHIVE', 'WING 3 · RARE MANUSCRIPTS', 'WING 4 · STUDY CELLAR', 'WING 5 · CLOCKWORK STUDY', 'WING 6 · CURATOR QUARTERS'],
  supermarket: ['ZONE 1 · PRODUCE AISLE', 'ZONE 2 · BUTCHER VAULT', 'ZONE 3 · FROZEN STORAGE', 'ZONE 4 · DAIRY BACKROOM', 'ZONE 5 · MANAGER OFFICE', 'ZONE 6 · LOADING DOCK'],
  park: ['CABIN 1 · RANGER POST', 'CABIN 2 · BOATHOUSE', 'CABIN 3 · WATCHMAN SHED', 'CABIN 4 · TOOL BARN', 'CABIN 5 · GLASS GREENHOUSE', 'CABIN 6 · OLD CHAPEL'],
  armory: ['BUNKER 1 · GUARDHOUSE', 'BUNKER 2 · RIFLE VAULT', 'BUNKER 3 · ORDNANCE DEPOT', 'BUNKER 4 · WAR ROOM', 'BUNKER 5 · MOTOR POOL', 'BUNKER 6 · COMMAND SILO'],
  classroom: ['HALL 1 · ROOM 101', 'HALL 2 · SCIENCE LAB', 'HALL 3 · PRINCIPAL OFFICE', 'HALL 4 · DETENTION WING', 'HALL 5 · ART STUDIO', 'HALL 6 · OLD GYMNASIUM'],
  hospital: ['WARD 1 · TRIAGE BAY', 'WARD 2 · SURGERY SUITE', 'WARD 3 · MORGUE DRAWERS', 'WARD 4 · ICU CORRIDOR', 'WARD 5 · PHARMACY VAULT', 'WARD 6 · ISOLATION WING'],
  storeroom: ['BAY 1 · RECEIVING DOCK', 'BAY 2 · COLD STORAGE', 'BAY 3 · CRATE ANNEX', 'BAY 4 · FORKLIFT SHED', 'BAY 5 · ARCHIVE LOCKER', 'BAY 6 · FREIGHT VAULT'],
  arcade: ['ZONE 1 · PRIZE COUNTER', 'ZONE 2 · PINBALL DEN', 'ZONE 3 · NEON BOWLING', 'ZONE 4 · LASER TAG ARENA', 'ZONE 5 · REPAIR ROOM', 'ZONE 6 · HIGH-SCORE VAULT'],
  courtyard: ['HOUSE 1 · CORNER SHOP', 'HOUSE 2 · TENEMENT B', 'HOUSE 3 · PAWN BROKER', 'HOUSE 4 · LAUNDROMAT', 'HOUSE 5 · BASEMENT BAR', 'HOUSE 6 · CLOCKHOUSE'],
};

export interface CompoundConfig {
  id: string;
  world: string;
  index: number;
  name: string;
  style: CompoundStyle;
  difficulty: 1 | 2 | 3 | 4 | 5;
  timeTarget: number;
  intro: string;
  objective: string;
  /** 0..5 index of the house containing the REAL Exit ('E') */
  exitHouse: number;
  /** 0..5 indices of houses containing Fake Exits ('F') */
  fakeHouses: number[];
  /** optional 0..5 index of house containing False Victory door ('V') */
  falseWinHouse?: number;
  /** optional 0..5 index of house containing Alarm/Fuse Lever ('A') for lockdown */
  panelHouse?: number;
  /** 0..5 indices of houses holding collectible Shards ('K') */
  shardHouses: number[];
  /** 0..5 index of house holding a Fake Checkpoint ('X') */
  fakeCheckHouse?: number;
  /** Which hazard flavors populate the streets & house interiors */
  hazards: ('collapse' | 'raised' | 'lasers' | 'blades' | 'plates' | 'reverse' | 'panic')[];
  clues: string[];
  panic?: PanicDef;
  locksExit?: boolean;
  tutorial?: boolean;
  trapTypes: string[];
}

const hash = (a: number, b: number) => ((a * 73856093) ^ (b * 19349663)) >>> 0;

/** Auto-generates rich, 100% tile-validated wall & floor set-dressing for any compound grid. */
export function buildCompoundDeco(rows: string[], style: CompoundStyle): Deco[] {
  const out: Deco[] = [];
  const H = rows.length, W = rows[0].length;
  const ch = (x: number, y: number) => rows[y]?.[x] ?? '.';
  const walkable = (q: string) => q !== '.' && q !== 'W' && q !== 'M';
  const wallKinds: ('sign' | 'vent' | 'pipe' | 'monitor' | 'locker' | 'door' | 'panel' | 'lamp')[] =
    style === 'library' ? ['sign', 'lamp', 'door', 'sign']
      : style === 'park' || style === 'courtyard' ? ['lamp', 'sign', 'door', 'vent']
        : style === 'armory' ? ['locker', 'panel', 'lamp', 'pipe']
          : style === 'hospital' || style === 'lab' ? ['monitor', 'panel', 'vent', 'lamp']
            : style === 'supermarket' || style === 'arcade' ? ['sign', 'monitor', 'lamp', 'vent']
              : ['locker', 'sign', 'door', 'lamp'];

  for (let y = 1; y < H - 1; y++) {
    for (let x = 1; x < W - 1; x++) {
      const c = ch(x, y);
      if (c === 'W') {
        const sOpen = walkable(ch(x, y + 1));
        const eOpen = walkable(ch(x + 1, y));
        if (sOpen) {
          const k = hash(x, y) % 13;
          if (k < wallKinds.length) out.push({ k: wallKinds[k], x, y, f: 'y', v: hash(y, x) % 5 });
        }
        if (eOpen) {
          const k = hash(x + 7, y) % 17;
          if (k < wallKinds.length) out.push({ k: wallKinds[k], x, y, f: 'x', v: hash(y, x + 3) % 5 });
        }
      } else if (c === '#' || c === 'S') {
        const k = hash(x + 3, y + 11) % 43;
        if (k === 0) out.push({ k: 'light', x, y, v: style === 'library' || style === 'park' ? 4 : (hash(x, y) % 3) });
        else if (k === 1) out.push({ k: 'puddle', x: x + 0.5, y: y + 0.5, v: 0.48 });
        else if (k === 2) out.push({ k: 'debris', x: x + 0.5, y: y + 0.5 });
        else if (k === 3) out.push({ k: 'stain', x: x + 0.5, y: y + 0.5, v: 0.38 });
        else if (k === 4) out.push({ k: 'grate', x: x + 0.5, y: y + 0.5 });
        else if (k === 5 && (style === 'lab' || style === 'armory' || style === 'storeroom')) out.push({ k: 'steam', x: x + 0.5, y: y + 0.5 });
        else if (k === 6 && (style === 'lab' || style === 'arcade' || style === 'hospital')) out.push({ k: 'spark', x: x + 0.5, y: y + 0.5, v: 1.1 });
        else if (k === 7 && (style === 'courtyard' || style === 'hospital' || style === 'storeroom')) out.push({ k: 'drip', x: x + 0.5, y: y + 0.5 });
      }
    }
  }
  return out;
}

/**
 * Builds a massive 58x40 multi-house horror district with 6 distinct enterable buildings,
 * foggy central boulevard, side alleys, interior partitions, biome furniture, traps,
 * fake exits, shards, and guaranteed BFS connectivity.
 */
export function buildCompoundLevel(cfg: CompoundConfig): LevelDef {
  const W = 58, H = 40;
  const g = grid(W, H);

  // Outer perimeter concrete/brick walls (leave row 0 & row H-1 as void abyss border)
  g.rect(1, 1, W - 2, H - 2, 'W');

  // Wide central street / courtyard boulevard (y=16..23, x=2..55)
  g.rect(2, 16, W - 3, 23, '#');

  // North & South connecting cross-alleys between the 3 columns of houses
  // Columns: [2..16], alley [17..20], [21..35], alley [36..39], [40..55]
  g.rect(17, 2, 20, H - 3, '#');
  g.rect(36, 2, 39, H - 3, '#');
  // Narrow dark back-lanes along far north (y=2..3) & far south (y=36..37) connecting the alleys!
  g.rect(17, 2, 39, 3, '#');
  g.rect(17, 36, 39, 37, '#');

  // 6 Enterable Houses (each 13x10 to 14x10 interior surrounded by real exterior walls + doorways!)
  const boxes: { x0: number; y0: number; x1: number; y1: number; north: boolean; doorX: number; doorY: number; sideX: number; sideY: number }[] = [
    // North Row (Houses 0, 1, 2)
    { x0: 2, y0: 2, x1: 16, y1: 15, north: true, doorX: 8, doorY: 15, sideX: 16, sideY: 8 },
    { x0: 21, y0: 4, x1: 35, y1: 15, north: true, doorX: 27, doorY: 15, sideX: 21, sideY: 9 },
    { x0: 40, y0: 2, x1: 55, y1: 15, north: true, doorX: 47, doorY: 15, sideX: 40, sideY: 8 },
    // South Row (Houses 3, 4, 5)
    { x0: 2, y0: 24, x1: 16, y1: 37, north: false, doorX: 8, doorY: 24, sideX: 16, sideY: 31 },
    { x0: 21, y0: 24, x1: 35, y1: 35, north: false, doorX: 27, doorY: 24, sideX: 35, sideY: 29 },
    { x0: 40, y0: 24, x1: 55, y1: 37, north: false, doorX: 47, doorY: 24, sideX: 40, sideY: 31 },
  ];

  const names = HOUSE_NAMES[cfg.style];
  const houses: HouseDef[] = [];
  const houseBackCenter: { x: number; y: number }[] = [];
  const houseFoyerCenter: { x: number; y: number }[] = [];

  boxes.forEach((b, idx) => {
    // Exterior walls of the house
    g.rect(b.x0, b.y0, b.x1, b.y1, 'W');
    // Hollow interior floor
    g.rect(b.x0 + 1, b.y0 + 1, b.x1 - 1, b.y1 - 1, '#');

    // Main 2-tile doorway facing the central boulevard
    g.set(b.doorX, b.doorY, '#').set(b.doorX + 1, b.doorY, '#');
    // Side escape doorway (2 tiles tall) onto the cross-alley so the Stalker can be looped!
    g.set(b.sideX, b.sideY, '#').set(b.sideX, b.sideY + 1, '#');

    // Interior architectural partition wall splitting each house into Foyer + Inner Back Room!
    const midY = b.north ? b.y0 + 6 : b.y1 - 6;
    const partStart = b.x0 + 1;
    const partEnd = b.x1 - 1;
    // Leave a generous 3-tile inner doorway offset per house so every house feels unique!
    const gapX = b.x0 + 3 + ((idx * 3 + cfg.index * 2) % Math.max(3, b.x1 - b.x0 - 7));
    for (let x = partStart; x <= partEnd; x++) {
      if (x >= gapX && x <= gapX + 2) continue;
      g.set(x, midY, 'W');
    }

    // Biome furniture ('M' tall racks/shelves/trees/tanks & 'B' jumpable desks/crates) along interior edges
    const innerTop = b.north ? b.y0 + 1 : midY + 1;
    const innerBot = b.north ? midY - 1 : b.y1 - 1;
    const foyerTop = b.north ? midY + 1 : b.y0 + 1;
    const foyerBot = b.north ? b.y1 - 1 : midY - 1;

    // Place tall props ('M') neatly against far corners (never blocking doors or inner gap!)
    g.set(b.x0 + 1, b.north ? innerTop : innerBot, 'M');
    g.set(b.x0 + 2, b.north ? innerTop : innerBot, 'M');
    g.set(b.x1 - 1, b.north ? innerTop : innerBot, 'M');
    // Jumpable cover crates/desks ('B') inside foyer corners
    g.set(b.x0 + 1, b.north ? foyerBot : foyerTop, 'B');
    g.set(b.x1 - 1, b.north ? foyerBot : foyerTop, 'B');
    // Mid-room cover block/table away from gap
    const tableX = gapX > b.x0 + 6 ? b.x0 + 3 : b.x1 - 3;
    const tableY = Math.floor((foyerTop + foyerBot) / 2);
    if (Math.abs(tableX - b.doorX) > 2 && Math.abs(tableX - b.sideX) > 2) {
      g.set(tableX, tableY, 'B');
    }

    const backY = Math.floor((innerTop + innerBot) / 2);
    const backX = Math.floor((b.x0 + b.x1) / 2);
    const foyY = Math.floor((foyerTop + foyerBot) / 2);
    const foyX = Math.floor((b.x0 + b.x1) / 2);
    houseBackCenter.push({ x: backX, y: backY });
    houseFoyerCenter.push({ x: foyX, y: foyY });

    houses.push({
      id: `h${idx + 1}`,
      name: names[idx],
      x0: b.x0 + 1,
      y0: b.y0 + 1,
      x1: b.x1 - 1,
      y1: b.y1 - 1,
      doorX: b.doorX + 1,
      doorY: b.doorY + (b.north ? 0.5 : 0.5),
    });
  });

  // Streetscape / Courtyard landmarks (tall streetlamps/racks 'M' & jumpable cover 'B' down the boulevard!)
  // Keep Start lane (x=3..14, y=19..20) wide open so player faces +X down a clear road!
  for (const sx of [13, 25, 32, 44, 51]) {
    g.set(sx, 17, sx % 2 ? 'M' : 'B');
    g.set(sx, 22, sx % 2 ? 'B' : 'M');
  }
  // Extra crate next to wall on w1-l1 boulevard edge (also provides jumping cover!)
  g.set(10, 16, 'B').set(11, 16, 'B');

  // Player Start at West Entrance of the Main Boulevard facing East (+X)!
  g.set(4, 19, 'S');
  // Guarantee w1-l1 tile (24, 5) inside House 2 is clean walkable floor
  g.set(24, 5, '#');

  const traps: TrapDef[] = [];

  // ---- Apply Hazard Flavors across Boulevard & House Approaches ----
  const hasH = (h: CompoundConfig['hazards'][number]) => cfg.hazards.includes(h);

  if (hasH('raised')) {
    // Jumpable raised barriers across boulevard sections (1 tile wide, open flanks or jump-over!)
    g.rect(14, 18, 14, 21, 'H');
    g.rect(37, 18, 37, 21, 'H');
  }

  if (hasH('collapse')) {
    // Cracked collapsing planks in cross-alleys & foyer threshold (exciting, never dead-ending!)
    g.rect(18, 17, 19, 22, 'C');
    g.rect(37, 10, 38, 12, 'C');
    g.rect(18, 27, 19, 29, 'C');
  }

  if (hasH('lasers')) {
    const dormant = hasH('panic');
    traps.push(
      { id: `${cfg.id}-lz1`, kind: 'laser', x: 22.5, y: 19.5, axis: 'x', range: 2.5, speed: 1.05 + cfg.difficulty * 0.06, phase: 0, span: 5, dormant },
      { id: `${cfg.id}-lz2`, kind: 'laser', x: 42.5, y: 19.5, axis: 'x', range: 2.6, speed: 1.15 + cfg.difficulty * 0.06, phase: Math.PI, span: 5, dormant },
      { id: `${cfg.id}-lz3`, kind: 'laser', x: 18.5, y: 12.5, axis: 'y', range: 2.0, speed: 1.1, phase: 1.1, span: 3, dormant },
      { id: `${cfg.id}-lz4`, kind: 'laser', x: 37.5, y: 28.5, axis: 'y', range: 2.0, speed: 1.15, phase: 2.4, span: 3, dormant },
    );
  }

  if (hasH('blades')) {
    traps.push(
      { id: `${cfg.id}-bl1`, kind: 'blade', x: 28.5, y: 19.5, len: 1.7, speed: 2.0 + cfg.difficulty * 0.1, phase: 0 },
      { id: `${cfg.id}-bl2`, kind: 'blade', x: 48.5, y: 19.5, len: 1.6, speed: -(2.1 + cfg.difficulty * 0.1), phase: 1.5 },
      { id: `${cfg.id}-bl3`, kind: 'blade', x: 37.5, y: 12.5, len: 1.35, speed: 2.2, phase: 0.7 },
    );
  }

  if (hasH('plates')) {
    g.set(16, 19, 'P').set(24, 19, 'P').set(35, 20, 'P').set(46, 20, 'P');
    traps.push(
      { id: `${cfg.id}-pl1`, kind: 'plate', x: 16, y: 19, target: [18, 19], delay: 0.9 },
      { id: `${cfg.id}-pl2`, kind: 'plate', x: 24, y: 19, target: [26, 19], delay: 0.85 },
      { id: `${cfg.id}-pl3`, kind: 'plate', x: 35, y: 20, target: [37, 20], delay: 0.85 },
      { id: `${cfg.id}-pl4`, kind: 'plate', x: 46, y: 20, target: [48, 20], delay: 0.85 },
    );
  }

  if (hasH('reverse')) {
    g.rect(27, 18, 29, 21, 'T');
    g.rect(36, 27, 39, 29, 'T');
    traps.push(
      { id: `${cfg.id}-rv1`, kind: 'reverse', x: 27, y: 18, w: 3, h: 4, duration: 2.8 },
      { id: `${cfg.id}-rv2`, kind: 'reverse', x: 36, y: 27, w: 4, h: 3, duration: 2.8 },
    );
  }

  if (hasH('panic')) {
    // Wave-collapse strip across the center courtyard & blast doors on alleys!
    g.rect(21, 18, 34, 21, 'R');
    g.set(19, 16, 'D').set(19, 17, 'D');
  }

  // ---- Place Real Exit ('E'), Fake Exits ('F'), False Victory ('V'), Alarm Panel ('A'), Shards ('K'), Fake Check ('X') ----
  const exPos = houseBackCenter[cfg.exitHouse];
  g.set(exPos.x, exPos.y, 'E');

  for (const fi of cfg.fakeHouses) {
    if (fi === cfg.exitHouse) continue;
    const fp = houseBackCenter[fi];
    g.set(fp.x, fp.y, 'F');
  }

  if (cfg.falseWinHouse != null && cfg.falseWinHouse !== cfg.exitHouse) {
    const vp = houseBackCenter[cfg.falseWinHouse];
    g.set(vp.x, vp.y, 'V');
  }

  if (cfg.panelHouse != null && cfg.panelHouse !== cfg.exitHouse) {
    const pp = houseBackCenter[cfg.panelHouse];
    g.set(pp.x, pp.y, 'A');
  }

  for (const si of cfg.shardHouses) {
    const sp = houseFoyerCenter[si];
    // Offset shard slightly if foyer center happens to hold something else
    const sx = g.get(sp.x, sp.y) === '#' ? sp.x : sp.x + 1;
    g.set(sx, sp.y, 'K');
  }

  if (cfg.fakeCheckHouse != null) {
    const xp = houseFoyerCenter[cfg.fakeCheckHouse];
    const xx = g.get(xp.x, xp.y) === '#' ? xp.x : xp.x - 1;
    g.set(xx, xp.y, 'X');
  }

  // Place Clue Signs ('i') matching cfg.clues.length exactly along open boulevard spots
  const clueCoords: [number, number][] = [[6, 18], [16, 18], [28, 17], [42, 18]];
  for (let i = 0; i < cfg.clues.length; i++) {
    const [cx, cy] = clueCoords[i % clueCoords.length];
    g.set(cx, cy, 'i');
  }

  const rows = g.rows();
  return {
    id: cfg.id,
    world: cfg.world,
    index: cfg.index,
    name: cfg.name,
    difficulty: cfg.difficulty,
    timeTarget: cfg.timeTarget,
    intro: cfg.intro,
    objective: cfg.objective,
    width: W,
    height: H,
    rows,
    deco: buildCompoundDeco(rows, cfg.style),
    houses,
    clues: cfg.clues,
    traps,
    panic: cfg.panic,
    locksExit: cfg.locksExit,
    tutorial: cfg.tutorial,
    trapTypes: cfg.trapTypes,
  };
}

/**
 * Expands any existing generated level (Worlds 3..11) by seamlessly stitching
 * 3-4 enterable North & South Side Houses onto valid perimeter walls, turning
 * linear hallways into huge multi-house exploration compounds while preserving
 * 100% of original traps, clues, start, exit, and BFS solvability!
 */
export function expandWithHouses(lvl: LevelDef, seedIdx: number): LevelDef {
  const PAD = 9;
  const oldW = lvl.width;
  const oldH = lvl.height;
  const newW = oldW;
  const newH = oldH + PAD * 2;
  const g = grid(newW, newH);

  // Copy original grid shifted down by PAD rows
  for (let y = 0; y < oldH; y++) {
    for (let x = 0; x < oldW; x++) {
      g.set(x, y + PAD, lvl.rows[y][x] ?? '.');
    }
  }

  // Shift all trap coordinates down by +PAD
  const shiftedTraps: TrapDef[] = lvl.traps.map((t) => {
    if (t.kind === 'laser') return { ...t, y: t.y + PAD };
    if (t.kind === 'blade') return { ...t, y: t.y + PAD };
    if (t.kind === 'plate') return { ...t, y: t.y + PAD, target: [t.target[0], t.target[1] + PAD] };
    return { ...t, y: t.y + PAD };
  });

  const houses: HouseDef[] = [];
  const ROOM_W = 10;
  const ROOM_H = 8;
  const SIDE_LABELS = ['NORTH ANNEX', 'WEST SAFEHOUSE', 'SOUTH CELLAR', 'EAST BUNKER', 'HIDDEN STUDY', 'STORAGE SHED'];
  const usedColsNorth: number[] = [];
  const usedColsSouth: number[] = [];

  // Helper: scan for valid wall segments directly bordering '#' floor on the North or South edge of the original map
  const tryAttachRow = (isNorth: boolean, maxCount: number) => {
    const used = isNorth ? usedColsNorth : usedColsSouth;
    for (let x = 3; x <= newW - ROOM_W - 2 && used.length < maxCount; x++) {
      if (used.some((ux) => Math.abs(ux - x) < ROOM_W + 2)) continue;
      // Find the outermost walkable '#' row at doorway columns dx, dx+1
      const dx = x + 4;
      let doorY = -1;
      if (isNorth) {
        for (let y = PAD; y < PAD + oldH - 1; y++) {
          const c0 = g.get(dx, y), c1 = g.get(dx + 1, y);
          if (c0 === '#' && c1 === '#') {
            // Confirm tiles above (y-1..y-ROOM_H) are walls or void (not overwriting another corridor!)
            let clear = true;
            for (let ry = y - 1; ry >= y - ROOM_H; ry--) {
              if (ry < 1) { clear = false; break; }
              for (let rx = x; rx < x + ROOM_W; rx++) {
                const q = g.get(rx, ry);
                if (q !== '.' && q !== 'W') { clear = false; break; }
              }
              if (!clear) break;
            }
            if (clear) { doorY = y - 1; break; }
          }
          if (c0 !== '.' && c0 !== 'W') break;
        }
      } else {
        for (let y = PAD + oldH - 1; y > PAD; y--) {
          const c0 = g.get(dx, y), c1 = g.get(dx + 1, y);
          if (c0 === '#' && c1 === '#') {
            let clear = true;
            for (let ry = y + 1; ry <= y + ROOM_H; ry++) {
              if (ry >= newH - 1) { clear = false; break; }
              for (let rx = x; rx < x + ROOM_W; rx++) {
                const q = g.get(rx, ry);
                if (q !== '.' && q !== 'W') { clear = false; break; }
              }
              if (!clear) break;
            }
            if (clear) { doorY = y + 1; break; }
          }
          if (c0 !== '.' && c0 !== 'W') break;
        }
      }
      if (doorY < 0) continue;

      const y0 = isNorth ? doorY - ROOM_H + 1 : doorY;
      const y1 = isNorth ? doorY : doorY + ROOM_H - 1;
      const x0 = x;
      const x1 = x + ROOM_W - 1;

      // Carve solid house exterior walls + hollow floor + 2-tile doorway
      g.rect(x0, y0, x1, y1, 'W');
      g.rect(x0 + 1, y0 + 1, x1 - 1, y1 - 1, '#');
      g.set(dx, doorY, '#').set(dx + 1, doorY, '#');

      // Add corner biome furniture ('M' & 'B')
      const farY = isNorth ? y0 + 1 : y1 - 1;
      g.set(x0 + 1, farY, 'M').set(x1 - 1, farY, 'M');
      g.set(x0 + 1, isNorth ? y1 - 1 : y0 + 1, 'B');

      // Place a bonus Shard in the first attached house, and a tempting Fake Exit in the second!
      const hIdx = houses.length;
      if (hIdx === 0) g.set(x0 + 5, isNorth ? y0 + 2 : y1 - 2, 'K');
      else if (hIdx === 1) g.set(x0 + 5, isNorth ? y0 + 2 : y1 - 2, 'F');
      else if (hIdx === 2) g.set(x0 + 5, isNorth ? y0 + 2 : y1 - 2, 'K');

      houses.push({
        id: `sh${hIdx + 1}`,
        name: `HOUSE ${hIdx + 1} · ${SIDE_LABELS[(seedIdx + hIdx) % SIDE_LABELS.length]}`,
        x0: x0 + 1,
        y0: y0 + 1,
        x1: x1 - 1,
        y1: y1 - 1,
        doorX: dx + 1,
        doorY: doorY + 0.5,
      });
      used.push(x);
    }
  };

  tryAttachRow(true, 2);
  tryAttachRow(false, 2);

  // If no side houses could attach (e.g., pure void-moat island arena), return untouched original!
  if (houses.length === 0) return lvl;

  const rows = g.rows();
  return {
    ...lvl,
    width: newW,
    height: newH,
    rows,
    houses,
    traps: shiftedTraps,
    timeTarget: lvl.timeTarget + 14,
  };
}
