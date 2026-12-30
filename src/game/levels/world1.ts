import { buildCompoundLevel } from './compounds';
import type { LevelDef, WorldDef } from './types';

const W = 'facility';

export const LEVELS_W1: LevelDef[] = [
  buildCompoundLevel({
    id: 'w1-l1',
    world: W,
    index: 1,
    name: 'Bio-Lab Compound',
    style: 'lab',
    difficulty: 1,
    timeTarget: 68,
    intro: 'Six sealed lab wings surround the courtyard. Only one hides the real lift out. Watch every floorboard.',
    objective: 'Search the lab houses to find the real exit. Use Safe Lockers (E) if hunted.',
    exitHouse: 2, // House 3 (Cryo Chamber — North-East)
    fakeHouses: [0, 4], // Decoy doors in House 1 & House 5!
    shardHouses: [1, 3, 5],
    hazards: ['raised', 'collapse'],
    clues: [
      'Move: WASD / arrows. Jump: Space. Dash: Shift. EMP: F. Hide in green Safe Lockers with E!',
      'Search every house — fake exit doors flicker nervously, while the real Floor Lift hums steadily.',
      'Beware invisible Warp Traps on the floor: they yank you backward into the dark!',
    ],
    tutorial: true,
    trapTypes: ['6-house search', 'collapse', 'hidden warp traps', 'safe lockers'],
  }),
  buildCompoundLevel({
    id: 'w1-l2',
    world: W,
    index: 2,
    name: 'Haunted Grand Library',
    style: 'library',
    difficulty: 2,
    timeTarget: 76,
    intro: 'Six dark archive wings. Something tall and crimson patrols the stacks. Dive into a Safe Locker when it sees you.',
    objective: 'Search the library wings for the real exit. Hide in Safe Lockers (E) from the Stalker!',
    exitHouse: 5, // Wing 6 (Curator Quarters — South-East)
    fakeHouses: [1, 3],
    fakeCheckHouse: 0,
    shardHouses: [0, 2, 4],
    hazards: ['lasers', 'collapse'],
    clues: [
      'The Cyber-Stalker hears dashes and alarms. Run into any wing and press E at a green Safe Locker to hide!',
      'Lasers sweep the main boulevard — jump them, dash through, or jam them with EMP (F).',
      'Not every glowing doorway is real. Check each archive room carefully.',
    ],
    trapTypes: ['6-house search', 'stalker patrol', 'safe lockers', 'fake exit', 'laser'],
  }),
  buildCompoundLevel({
    id: 'w1-l3',
    world: W,
    index: 3,
    name: '3AM Supermarket Complex',
    style: 'supermarket',
    difficulty: 3,
    timeTarget: 82,
    intro: 'Six darkened store departments after closing. The PA system still whispers — and the Stalker knows every aisle.',
    objective: 'Search all six departments to locate the real exit and survive the Stalker.',
    exitHouse: 4, // Zone 5 (Manager Office — South-Center)
    fakeHouses: [2, 5],
    fakeCheckHouse: 1,
    shardHouses: [0, 2, 3],
    hazards: ['plates', 'reverse', 'collapse'],
    clues: [
      'Yellow floor plates drop crushers ahead. Glitch tiles flip your controls — stay calm!',
      'Step into a Safe Locker (E) to escape the Stalker’s red scanner cone and hold still until it leaves.',
      'Hidden Warp Traps drag you far from the exit — jump or dash past scarred tiles once revealed.',
    ],
    trapTypes: ['6-house search', 'pressure plate', 'control prank', 'stalker patrol', 'safe lockers'],
  }),
  buildCompoundLevel({
    id: 'w1-l4',
    world: W,
    index: 4,
    name: 'Midnight Foggy Park',
    style: 'park',
    difficulty: 4,
    timeTarget: 86,
    intro: 'Six isolated cabins under a storm-lit full moon. The fog hides spinning blades, warp traps, and a relentless hunter.',
    objective: 'Search the cabins through the midnight fog and find the real exit.',
    exitHouse: 1, // Cabin 2 (Boathouse — North-Center)
    fakeHouses: [3, 5],
    falseWinHouse: 2, // Cabin 3 holds False Victory prank!
    fakeCheckHouse: 4,
    shardHouses: [0, 3, 5],
    hazards: ['blades', 'collapse', 'raised'],
    clues: [
      'Spinning blades guard the park crossroads. Hop over them or stun them with EMP (F).',
      'Watch out for False Victory doors inside cabins — celebrating early alerts the Stalker!',
      'Every cabin hides a green Safe Locker. Use them when the Stalker locks onto you.',
    ],
    trapTypes: ['outdoor park', '6-cabin search', 'blades', 'false victory', 'stalker patrol'],
  }),
  buildCompoundLevel({
    id: 'w1-l5',
    world: W,
    index: 5,
    name: 'Black-Ops Armory Lockdown',
    style: 'armory',
    difficulty: 5,
    timeTarget: 88,
    intro: 'Six armored military bunkers. The Exit Silo is deadlocked until you locate the Fuse Bunker and trip the alarm.',
    objective: 'Search the bunkers for the Alarm Panel (A), pull it to unlock the Exit Bunker, then ESCAPE!',
    exitHouse: 5, // Bunker 6 (Command Silo — South-East)
    panelHouse: 0, // Bunker 1 (Guardhouse — North-West)
    fakeHouses: [2, 3],
    shardHouses: [1, 2, 4],
    hazards: ['panic', 'lasers'],
    clues: [
      'Find the Alarm Console inside Bunker 1 (North-West) to unlock the Exit Bunker — pulling it wakes the whole base.',
      'Once Lockdown starts, the courtyard collapses in waves and the Stalker hunts aggressively. Sprint or hide!',
    ],
    panic: {
      seconds: 38,
      laserBoost: 1.45,
      waveInterval: 0.45,
      objective: 'LOCKDOWN! Reach the Exit Bunker before seal!',
    },
    locksExit: true,
    trapTypes: ['6-bunker search', 'alarm / panic mode', 'wave collapse', 'stalker patrol', 'safe lockers'],
  }),
];

export const WORLD_1: WorldDef = {
  id: W,
  name: 'The Unknown Facility',
  tagline: 'Nothing is what it seems.',
  intro: 'Sprawling multi-house horror sectors — Bio-Lab, Library, 3AM Supermarket, Foggy Park, and Black-Ops Armory. Search every building and hide when hunted.',
  reward: 'Skin: Hazard Orange',
  palette: { floor: '#4b5563', floor2: '#434c59', wall: '#2c333d', accent: '#4fe0d0', danger: '#ff3b4a', fog: '#0a1118' },
  playable: true,
  levels: LEVELS_W1,
};
