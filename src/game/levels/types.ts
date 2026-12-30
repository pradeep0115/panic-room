// Structured level data. New levels = new data, no engine changes.
//
// Tile legend (one char per tile, rows[y][x]):
//  .  void (fall = death)          #  floor
//  W  wall (solid, 1.8 high)       H  raised platform (1.0 high, jump up)
//  S  player start                 E  real exit
//  F  fake exit (prank)            V  false-victory door (prank)
//  C  collapsing floor             R  wave-collapse floor (panic path)
//  X  fake checkpoint (prank)      K  collectible shard
//  P  pressure plate (see traps)   T  glitch/reverse-control floor (visual hint)
//  A  alarm panel (interact)       D  blast door (closes in panic)
//  i  clue sign (text from `clues`, in scan order)
//  B  crate (solid, 1.0 high like H)   M  machine (solid, wall height; rack/tank/console by position)

export type TrapDef =
  | {
      id: string;
      kind: 'laser';
      /** beam centre line; moves along `axis` around (x,y), spans `span` tiles perpendicular */
      x: number;
      y: number;
      axis: 'x' | 'y';
      range: number;
      speed: number;
      phase: number;
      span: number;
      /** only dangerous once panic starts */
      dormant?: boolean;
    }
  | { id: string; kind: 'blade'; x: number; y: number; len: number; speed: number; phase?: number }
  | { id: string; kind: 'plate'; x: number; y: number; target: [number, number]; delay: number }
  | { id: string; kind: 'reverse'; x: number; y: number; w: number; h: number; duration: number };

export interface PanicDef {
  seconds: number;
  laserBoost: number;
  waveInterval: number;
  objective: string;
}

/** Purely visual set-dressing (never affects gameplay). Coordinates are in tile units. */
export type DecoKind =
  // floor markings / litter (drawn flat on the floor at x,y)
  | 'stripe' | 'arrow' | 'drain' | 'puddle' | 'debris' | 'cable' | 'stain' | 'grate'
  // wall-mounted (x,y = the WALL tile; f = which face: 'y' south-facing, 'x' east-facing)
  | 'sign' | 'vent' | 'pipe' | 'monitor' | 'locker' | 'door' | 'panel' | 'lamp'
  // ceiling light (pool of light on the floor) and ambient emitters
  | 'light' | 'steam' | 'spark' | 'drip';
export interface Deco {
  k: DecoKind;
  x: number;
  y: number;
  /** face for wall decos, or axis for stripe/arrow/cable */
  f?: 'x' | 'y';
  /** variant / length / flicker mode, depending on kind */
  v?: number;
}

export interface HouseDef {
  id: string;
  name: string;
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  doorX: number;
  doorY: number;
}

export interface LevelDef {
  id: string;
  world: string;
  index: number; // 1-based within world
  name: string;
  difficulty: 1 | 2 | 3 | 4 | 5;
  /** seconds for the 3-star time threshold */
  timeTarget: number;
  intro: string;
  objective: string;
  width: number;
  height: number;
  rows: string[];
  /** visual set-dressing */
  deco?: Deco[];
  /** Named enterable houses/wings inside the compound for exploration tracking & porch lighting */
  houses?: HouseDef[];
  clues: string[];
  traps: TrapDef[];
  panic?: PanicDef;
  /** exit stays locked until the alarm panel is used */
  locksExit?: boolean;
  tutorial?: boolean;
  /** special horror level: plays in forced darkness with extra (cosmetic-only) scares */
  horror?: boolean;
  trapTypes: string[];
}

export interface WorldDef {
  id: string;
  name: string;
  tagline: string;
  intro: string;
  reward: string;
  palette: { floor: string; floor2: string; wall: string; accent: string; danger: string; fog: string };
  playable: boolean;
  levels: LevelDef[];
}
