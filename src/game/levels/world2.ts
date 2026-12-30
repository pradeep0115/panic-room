import { buildCompoundLevel } from './compounds';
import type { LevelDef, WorldDef } from './types';

const W = 'mansion';

export const LEVELS_W2: LevelDef[] = [
  buildCompoundLevel({
    id: 'w2-l1',
    world: W,
    index: 1,
    name: 'Midnight Classroom Campus',
    style: 'classroom',
    difficulty: 2,
    timeTarget: 76,
    intro: 'Six locked classrooms after midnight. Chalk screeches behind closed doors and something stalks the lockers.',
    objective: 'Search all six classrooms to find the real exit. Hide in Safe Lockers (E) from the Stalker.',
    exitHouse: 3, // Hall 4 (Detention Wing — South-West)
    fakeHouses: [1, 5],
    fakeCheckHouse: 2,
    shardHouses: [0, 2, 4],
    hazards: ['collapse', 'raised'],
    clues: [
      'Check every classroom wing — decoy doors lurk in the far back rooms.',
      'Dive into green Safe Lockers (E) whenever you hear heavy footsteps approaching.',
    ],
    trapTypes: ['6-house search', 'collapse floor', 'fake exit', 'stalker patrol', 'safe lockers'],
  }),
  buildCompoundLevel({
    id: 'w2-l2',
    world: W,
    index: 2,
    name: 'Cursed Hospital Complex',
    style: 'hospital',
    difficulty: 3,
    timeTarget: 84,
    intro: 'Six pitch-black hospital wards. Heart monitors flatline as you pass — and the Stalker is right behind you.',
    objective: 'Search the hospital wards in total darkness and escape. Use Safe Lockers & EMP to survive!',
    exitHouse: 2, // Ward 3 (Morgue Drawers — North-East)
    fakeHouses: [0, 4],
    shardHouses: [1, 3, 5],
    hazards: ['lasers', 'reverse'],
    clues: [
      'The wards are sweeping with crimson beams and control-glitch zones. Listen for the Stalker.',
      'Every hospital ward has a Safe Locker tucked along the wall — hide until the red beam passes!',
    ],
    trapTypes: ['6-ward search', 'laser', 'control prank', 'stalker patrol', 'safe lockers'],
  }),
  buildCompoundLevel({
    id: 'w2-l3',
    world: W,
    index: 3,
    name: 'Backroom Warehouse District',
    style: 'storeroom',
    difficulty: 3,
    timeTarget: 86,
    intro: 'Six cavernous storage bays stacked with pallets and crates. Overhead crushers drop without mercy.',
    objective: 'Search the warehouse bays for the real exit while dodging plates, mines, and the Stalker.',
    exitHouse: 5, // Bay 6 (Freight Vault — South-East)
    fakeHouses: [1, 3],
    fakeCheckHouse: 0,
    shardHouses: [0, 2, 4],
    hazards: ['plates', 'reverse', 'collapse'],
    clues: [
      'Brass pressure plates drop heavy blocks onto the red target shadows — keep sprinting!',
      'Hidden Warp Traps lurk near bay doors and throw you back across the warehouse.',
    ],
    trapTypes: ['6-bay search', 'pressure plate', 'control prank', 'stalker patrol', 'safe lockers'],
  }),
  buildCompoundLevel({
    id: 'w2-l4',
    world: W,
    index: 4,
    name: 'Cursed Neon Arcade Mall',
    style: 'arcade',
    difficulty: 4,
    timeTarget: 88,
    intro: 'Six neon-drenched arcade zones at 3 AM. Cabinets smile in the dark while blades spin across the carpet.',
    objective: 'Search every arcade zone for the real exit. Don’t trust False Victory doors.',
    exitHouse: 0, // Zone 1 (Prize Counter — North-West!)
    fakeHouses: [2, 4],
    falseWinHouse: 5,
    fakeCheckHouse: 3,
    shardHouses: [1, 3, 5],
    hazards: ['blades', 'collapse', 'raised'],
    clues: [
      'Spinning saws guard the neon lanes. Leap over them or discharge EMP (F).',
      'Even the closest arcade zone might hide the real exit — search every room thoroughly!',
    ],
    trapTypes: ['6-zone search', 'blades', 'false victory', 'stalker patrol', 'safe lockers'],
  }),
  buildCompoundLevel({
    id: 'w2-l5',
    world: W,
    index: 5,
    name: 'Rainy Midnight Alley',
    style: 'courtyard',
    difficulty: 5,
    timeTarget: 92,
    intro: 'Six rain-soaked tenement houses under thunder and lightning. Trip the Fuse House to unlock the final exit.',
    objective: 'Find the Alarm Console (A) inside the tenements to unlock the Exit House, then ESCAPE!',
    exitHouse: 4, // House 5 (Basement Bar — South-Center)
    panelHouse: 2, // House 3 (Pawn Broker — North-East)
    fakeHouses: [0, 5],
    shardHouses: [1, 3, 5],
    hazards: ['panic', 'lasers'],
    clues: [
      'Find the Alarm Lever inside House 3 (North-East) to power the Exit House — pulling it wakes the whole block!',
      'Lightning lights the alleys briefly — use Safe Lockers (E) if the Stalker corners you!',
    ],
    panic: {
      seconds: 40,
      laserBoost: 1.45,
      waveInterval: 0.45,
      objective: 'THE BLOCK IS LOCKING DOWN! Reach the Exit House!',
    },
    locksExit: true,
    trapTypes: ['rainy outdoor district', '6-house search', 'alarm / panic mode', 'stalker patrol', 'safe lockers'],
  }),
];

export const WORLD_2: WorldDef = {
  id: W,
  name: 'The Haunted Mansion',
  tagline: 'Every portrait is watching.',
  intro: 'Six-building horror districts — Midnight Campus, Cursed Hospital, Warehouse, Neon Arcade, and Rainy Alley. Search every door and survive.',
  reward: 'Bragging rights (new skins soon)',
  palette: { floor: '#4a3328', floor2: '#40291f', wall: '#2c2030', accent: '#ffb347', danger: '#ff3b4a', fog: '#140a10' },
  playable: true,
  levels: LEVELS_W2,
};
