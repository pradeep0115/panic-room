// 12 Distinct Real-World Horror-Thriller Floor Biomes with custom 3D architecture,
// furniture/props, palettes, outdoor midnight sky/rain, and lighting mood.
import { Batch, MAT, rgb, mulc, mix } from './batch';
import { Stack } from './mat';
import type { LightDef } from './world3d';

export type BiomeId =
  | 'lab'
  | 'library'
  | 'supermarket'
  | 'park'
  | 'armory'
  | 'classroom'
  | 'hospital'
  | 'storeroom'
  | 'arcade'
  | 'courtyard'
  | 'mansion'
  | 'subway';

export interface BiomeDef {
  id: BiomeId;
  name: string;
  short: string;
  outdoor: boolean;
  rain: boolean;
  floorMat: number;
  floorA: string;
  floorB: string;
  wall: string;
  trim: string;
  ceil: string;
  fog: string;
  accent: string;
  lightCol: [number, number, number];
  /** Ambient multiplier (< 1 makes the biome darker & scarier) */
  darkness: number;
}

export const BIOMES: Record<BiomeId, BiomeDef> = {
  lab: {
    id: 'lab', name: 'Bio-Containment Lab', short: 'Bio-Lab',
    outdoor: false, rain: false, floorMat: MAT.ceramic,
    floorA: '#3b4a56', floorB: '#303e4a', wall: '#2a3846', trim: '#14202b', ceil: '#131d27',
    fog: '#071018', accent: '#3ef2c8', lightCol: [0.65, 1.25, 1.15], darkness: 0.78,
  },
  library: {
    id: 'library', name: 'Haunted Grand Library', short: 'Library',
    outdoor: false, rain: false, floorMat: MAT.wood,
    floorA: '#4f3322', floorB: '#42291b', wall: '#382218', trim: '#1f120b', ceil: '#1b110b',
    fog: '#120907', accent: '#ffba52', lightCol: [1.35, 0.85, 0.42], darkness: 0.68,
  },
  supermarket: {
    id: 'supermarket', name: '3AM Abandoned Supermarket', short: 'Supermarket',
    outdoor: false, rain: false, floorMat: MAT.ceramic,
    floorA: '#7a838e', floorB: '#1c222b', wall: '#3a424d', trim: '#8c222b', ceil: '#1a2028',
    fog: '#0b0f16', accent: '#ff5263', lightCol: [1.15, 1.22, 1.15], darkness: 0.82,
  },
  park: {
    id: 'park', name: 'Midnight Foggy Park', short: 'Outdoor Park',
    outdoor: true, rain: false, floorMat: MAT.floor,
    floorA: '#1d3022', floorB: '#17271c', wall: '#2a2e33', trim: '#161a1f', ceil: '#050814',
    fog: '#071018', accent: '#ffd27a', lightCol: [1.45, 0.98, 0.48], darkness: 0.58,
  },
  armory: {
    id: 'armory', name: 'Black-Ops Armory', short: 'Armory',
    outdoor: false, rain: false, floorMat: MAT.metal,
    floorA: '#2a323b', floorB: '#222931', wall: '#252c34', trim: '#12161c', ceil: '#10141a',
    fog: '#080b10', accent: '#ff6640', lightCol: [1.35, 0.48, 0.34], darkness: 0.72,
  },
  classroom: {
    id: 'classroom', name: 'Midnight Classroom', short: 'Classroom',
    outdoor: false, rain: false, floorMat: MAT.floor,
    floorA: '#5b564a', floorB: '#4e4a3f', wall: '#36443d', trim: '#231c15', ceil: '#1d221e',
    fog: '#0c100d', accent: '#d8e878', lightCol: [1.1, 1.15, 0.82], darkness: 0.72,
  },
  hospital: {
    id: 'hospital', name: 'Cursed Hospital Ward', short: 'Hospital',
    outdoor: false, rain: false, floorMat: MAT.ceramic,
    floorA: '#435852', floorB: '#364843', wall: '#3a4c47', trim: '#1b2825', ceil: '#16201d',
    fog: '#060f0d', accent: '#ff384b', lightCol: [0.85, 1.18, 1.02], darkness: 0.62,
  },
  storeroom: {
    id: 'storeroom', name: 'Backroom Warehouse', short: 'Storeroom',
    outdoor: false, rain: false, floorMat: MAT.floor,
    floorA: '#46413b', floorB: '#3b3731', wall: '#34302c', trim: '#1b1815', ceil: '#151311',
    fog: '#0d0b09', accent: '#ffaa38', lightCol: [1.28, 0.92, 0.52], darkness: 0.66,
  },
  arcade: {
    id: 'arcade', name: 'Cursed Neon Arcade', short: 'Arcade',
    outdoor: false, rain: false, floorMat: MAT.cloth,
    floorA: '#1d1433', floorB: '#160f28', wall: '#1a122e', trim: '#d938ff', ceil: '#0c0818',
    fog: '#0a0516', accent: '#ff42d8', lightCol: [1.35, 0.38, 1.55], darkness: 0.64,
  },
  courtyard: {
    id: 'courtyard', name: 'Rainy Midnight Alley', short: 'Rainy Alley',
    outdoor: true, rain: true, floorMat: MAT.floor,
    floorA: '#22262e', floorB: '#1b1f26', wall: '#342422', trim: '#181414', ceil: '#04060e',
    fog: '#070a12', accent: '#42e8ff', lightCol: [0.52, 1.05, 1.35], darkness: 0.56,
  },
  mansion: {
    id: 'mansion', name: 'Victorian Horror Manor', short: 'Manor',
    outdoor: false, rain: false, floorMat: MAT.wood,
    floorA: '#4a1b24', floorB: '#331d19', wall: '#2e1b22', trim: '#180d11', ceil: '#140a0e',
    fog: '#10060a', accent: '#ff5268', lightCol: [1.38, 0.62, 0.42], darkness: 0.60,
  },
  subway: {
    id: 'subway', name: 'Abandoned Metro Station', short: 'Subway',
    outdoor: false, rain: false, floorMat: MAT.ceramic,
    floorA: '#3a4047', floorB: '#2f353b', wall: '#454a42', trim: '#d4a626', ceil: '#14171a',
    fog: '#080b0e', accent: '#ffd23f', lightCol: [1.18, 1.08, 0.72], darkness: 0.64,
  },
};

const ORDER: BiomeId[] = [
  'lab',
  'library',
  'supermarket',
  'park',
  'armory',
  'classroom',
  'hospital',
  'storeroom',
  'arcade',
  'courtyard',
  'mansion',
  'subway',
];

/** Maps Floor 01..100 to distinct curated biomes so no consecutive floors ever look alike! */
export function biomeForFloor(floorNum: number): BiomeDef {
  const idx = Math.abs((floorNum - 1)) % ORDER.length;
  return BIOMES[ORDER[idx]];
}

// ============================================================================
// BIOME-SPECIFIC 3D TALL STRUCTURES ('M' tiles) & JUMPABLE COVER BLOCKS ('B')
// ============================================================================

export function emitBiomeTall(
  b: Batch, x: number, y: number, n: number, biome: BiomeDef, lights: LightDef[],
) {
  const kind = (x * 3 + y * 5) % 3;
  switch (biome.id) {
    case 'library': {
      // Towering mahogany bookshelf packed with colorful antique leather books + warm brass reading lamp
      const wood = mulc(rgb('#4a2b18'), 0.9 + n * 0.2);
      const back = mulc(wood, 0.55);
      b.box(x + 0.04, 0, y + 0.04, 0.92, 1.78, 0.92, back, MAT.wood);
      for (const [cx, cz] of [[0.03, 0.03], [0.87, 0.03], [0.03, 0.87], [0.87, 0.87]]) {
        b.box(x + cx, 0, y + cz, 0.1, 1.82, 0.1, wood, MAT.wood);
      }
      const bookCols = [rgb('#8a1e28'), rgb('#1d4b3a'), rgb('#1f3864'), rgb('#8f6424'), rgb('#5e2a5c'), rgb('#b04828')];
      for (let shelf = 0; shelf < 4; shelf++) {
        const sy = 0.18 + shelf * 0.38;
        b.box(x + 0.03, sy, y + 0.03, 0.94, 0.05, 0.94, wood, MAT.wood);
        for (let k = 0; k < 5; k++) {
          const bc = bookCols[(shelf * 3 + k + x + y) % bookCols.length];
          const bh = 0.22 + ((k + shelf) % 3) * 0.035;
          b.box(x + 0.12 + k * 0.15, sy + 0.05, y + 0.93, 0.11, bh, 0.06, bc, MAT.cloth);
          b.box(x + 0.93, sy + 0.05, y + 0.12 + k * 0.15, 0.06, bh, 0.11, bc, MAT.cloth);
        }
      }
      b.box(x + 0.02, 1.76, y + 0.02, 0.96, 0.08, 0.96, mulc(wood, 0.8), MAT.wood);
      if (kind === 0) {
        b.cyl(x + 0.5, 1.84, y + 0.5, 0.12, 0.06, 0.12, 8, rgb('#ffbe55'), MAT.glow, 1.4);
      }
      return;
    }

    case 'lab': {
      // Glowing green/cyan bio-containment specimen incubator tank with floating shadow silhouette!
      const steel = rgb('#26323e');
      const dark = rgb('#141c24');
      b.box(x + 0.05, 0, y + 0.05, 0.9, 0.24, 0.9, steel, MAT.metal);
      b.box(x + 0.05, 1.56, y + 0.05, 0.9, 0.22, 0.9, steel, MAT.metal);
      for (const [cx, cz] of [[0.07, 0.07], [0.85, 0.07], [0.07, 0.85], [0.85, 0.85]]) {
        b.box(x + cx, 0.22, y + cz, 0.08, 1.36, 0.08, dark, MAT.metal);
      }
      const fluid = kind === 1 ? rgb('#3cff9d') : rgb('#28e0d8');
      b.cyl(x + 0.5, 0.24, y + 0.5, 0.34, 0.34, 1.32, 12, fluid, MAT.portal, 1.05);
      // Eerie dark specimen core suspended inside the glowing cylinder
      b.cyl(x + 0.5, 0.52, y + 0.5, 0.14, 0.17, 0.68, 8, rgb('#091412'), MAT.generic);
      if (kind === 0) lights.push({ x: x + 0.5, y: 1.0, z: y + 0.5, r: 3.4, col: [0.22, 1.15, 0.88], mode: 0, kind: 'misc' });
      return;
    }

    case 'supermarket': {
      // Tall supermarket gondola shelving aisle packed with bright grocery boxes, cans & aisle header!
      const frame = rgb('#d2d8e0');
      const trim = rgb('#b82430');
      b.box(x + 0.06, 0, y + 0.06, 0.88, 1.72, 0.88, rgb('#2c333d'), MAT.metal);
      b.box(x + 0.04, 0, y + 0.04, 0.92, 0.14, 0.92, trim, MAT.metal);
      b.box(x + 0.04, 1.66, y + 0.04, 0.92, 0.12, 0.92, trim, MAT.metal);
      const prodCols = [rgb('#ff4a4a'), rgb('#ffd036'), rgb('#3ca4ff'), rgb('#52d964'), rgb('#ff8c38'), rgb('#f2f5f8')];
      for (let r = 0; r < 4; r++) {
        const sy = 0.22 + r * 0.36;
        b.box(x + 0.04, sy, y + 0.04, 0.92, 0.035, 0.92, frame, MAT.metal);
        for (let k = 0; k < 4; k++) {
          const pc = prodCols[(r * 2 + k + x + y) % prodCols.length];
          b.box(x + 0.1 + k * 0.2, sy + 0.035, y + 0.93, 0.15, 0.24, 0.06, pc, MAT.generic);
          b.box(x + 0.93, sy + 0.035, y + 0.1 + k * 0.2, 0.06, 0.24, 0.15, pc, MAT.generic);
        }
      }
      if (kind === 0) {
        b.box(x + 0.16, 1.78, y + 0.44, 0.68, 0.16, 0.12, rgb('#ffe680'), MAT.glow, 1.25);
      }
      return;
    }

    case 'park': {
      // Tall 3D Midnight Pine Tree OR glowing Victorian Iron Streetlamp!
      if (kind === 0) {
        // Victorian iron streetlamp casting warm amber pool in the dark fog
        const iron = rgb('#161b22');
        b.cyl(x + 0.5, 0, y + 0.5, 0.18, 0.12, 0.36, 8, iron, MAT.metal);
        b.cyl(x + 0.5, 0.34, y + 0.5, 0.065, 0.05, 1.95, 8, iron, MAT.metal);
        b.cyl(x + 0.5, 2.26, y + 0.5, 0.18, 0.22, 0.28, 6, rgb('#ffd078'), MAT.glow, 1.85);
        b.cyl(x + 0.5, 2.54, y + 0.5, 0.25, 0.04, 0.14, 6, iron, MAT.metal);
        lights.push({ x: x + 0.5, y: 2.32, z: y + 0.5, r: 6.2, col: [1.55, 1.02, 0.46], mode: 1, kind: 'light' });
      } else {
        // Tall layered dark-evergreen pine tree with organic dappled foliage + gnarled roots
        const trunk = rgb('#3a2518');
        const leaf1 = mulc(rgb('#163824'), 0.85 + n * 0.3);
        const leaf2 = mulc(rgb('#1f482e'), 0.85 + n * 0.3);
        b.cyl(x + 0.5, 0, y + 0.5, 0.2, 0.12, 1.18, 8, trunk, MAT.wood);
        b.cyl(x + 0.5, 0.82, y + 0.5, 0.58, 0.08, 0.88, 9, leaf1, MAT.foliage);
        b.cyl(x + 0.5, 1.38, y + 0.5, 0.46, 0.06, 0.84, 9, leaf2, MAT.foliage);
        b.cyl(x + 0.5, 1.92, y + 0.5, 0.34, 0.02, 0.74, 9, leaf1, MAT.foliage);
      }
      return;
    }

    case 'armory': {
      // Tactical Steel Weapon Rack with mounted rifle silhouettes + glowing red armory strip!
      const steel = rgb('#1f262f');
      const dark = rgb('#10141b');
      b.box(x + 0.05, 0, y + 0.05, 0.9, 1.76, 0.9, steel, MAT.metal);
      b.box(x + 0.03, 0, y + 0.03, 0.94, 0.14, 0.94, dark, MAT.metal);
      b.box(x + 0.03, 1.66, y + 0.03, 0.94, 0.12, 0.94, dark, MAT.metal);
      b.box(x + 0.1, 1.68, y + 0.95, 0.8, 0.04, 0.02, rgb('#ff4a38'), MAT.glow, 1.5);
      for (let k = 0; k < 4; k++) {
        // Mounted vertical rifle barrels + stock silhouettes on front & side
        b.box(x + 0.16 + k * 0.2, 0.24, y + 0.94, 0.055, 1.24, 0.05, rgb('#394452'), MAT.metal);
        b.box(x + 0.14 + k * 0.2, 0.24, y + 0.95, 0.095, 0.34, 0.06, rgb('#252a30'), MAT.cloth);
        b.box(x + 0.94, 0.24, y + 0.16 + k * 0.2, 0.05, 1.24, 0.055, rgb('#394452'), MAT.metal);
      }
      return;
    }

    case 'classroom': {
      // School Hallway Lockers OR Green Chalkboard Partition!
      if (kind === 1) {
        const wood = rgb('#5c3c22');
        b.box(x + 0.06, 0, y + 0.06, 0.88, 1.74, 0.88, wood, MAT.wood);
        b.box(x + 0.12, 0.72, y + 0.93, 0.76, 0.84, 0.04, rgb('#183629'), MAT.cloth);
        b.box(x + 0.12, 0.68, y + 0.95, 0.76, 0.05, 0.08, rgb('#7a5330'), MAT.wood);
        // Eerie chalk scribble lines
        b.box(x + 0.22, 1.22, y + 0.96, 0.42, 0.03, 0.015, rgb('#d8e2dc'), MAT.glow, 0.35);
        b.box(x + 0.26, 1.04, y + 0.96, 0.32, 0.03, 0.015, rgb('#d8e2dc'), MAT.glow, 0.35);
      } else {
        const locker = rgb('#3a5468');
        b.box(x + 0.05, 0, y + 0.05, 0.9, 1.76, 0.9, locker, MAT.metal);
        for (const ox of [0.28, 0.72]) {
          for (let v = 0; v < 3; v++) b.box(x + ox - 0.14, 1.48 - v * 0.08, y + 0.95, 0.28, 0.028, 0.02, rgb('#131b22'), MAT.metal);
          b.box(x + ox + 0.09, 0.92, y + 0.95, 0.04, 0.14, 0.03, rgb('#cfd8e2'), MAT.metal);
        }
      }
      return;
    }

    case 'hospital': {
      // Clinical Curtain Bay + Glowing Red/Green Heart-Rate ECG Monitor Station!
      const curt = rgb('#70918a');
      const white = rgb('#9eb0ab');
      b.box(x + 0.08, 0, y + 0.08, 0.84, 1.72, 0.84, white, MAT.metal);
      b.box(x + 0.1, 0.2, y + 0.91, 0.8, 1.45, 0.04, curt, MAT.cloth);
      // Glowing ECG monitor screen on upper bay
      b.box(x + 0.18, 1.04, y + 0.94, 0.64, 0.44, 0.04, rgb('#0e1418'), MAT.metal);
      b.box(x + 0.22, 1.08, y + 0.96, 0.56, 0.36, 0.02, rgb('#09241b'), MAT.generic);
      b.box(x + 0.24, 1.24, y + 0.975, 0.52, 0.032, 0.015, kind === 0 ? rgb('#ff3b4a') : rgb('#3cff9d'), MAT.glow, 1.7);
      return;
    }

    case 'storeroom': {
      // Tall Industrial Warehouse Pallet Rack stacked with cardboard boxes & red hazmat drums!
      const steel = rgb('#d47c24');
      const boxCol = mulc(rgb('#8f6d47'), 0.9 + n * 0.2);
      for (const [cx, cz] of [[0.04, 0.04], [0.88, 0.04], [0.04, 0.88], [0.88, 0.88]]) {
        b.box(x + cx, 0, y + cz, 0.08, 1.82, 0.08, steel, MAT.metal);
      }
      for (const sy of [0.06, 0.9]) {
        b.box(x + 0.04, sy, y + 0.04, 0.92, 0.07, 0.92, rgb('#363d47'), MAT.metal);
        if (sy > 0.5 && kind === 2) {
          b.cyl(x + 0.32, sy + 0.07, y + 0.5, 0.18, 0.18, 0.72, 10, rgb('#9e242c'), MAT.metal);
          b.cyl(x + 0.7, sy + 0.07, y + 0.5, 0.18, 0.18, 0.72, 10, rgb('#244f7a'), MAT.metal);
        } else {
          b.box(x + 0.12, sy + 0.07, y + 0.12, 0.76, 0.72, 0.76, boxCol, MAT.wood);
          b.box(x + 0.44, sy + 0.07, y + 0.11, 0.12, 0.73, 0.78, rgb('#d8c8a8'), MAT.cloth);
        }
      }
      return;
    }

    case 'arcade': {
      // Glowing 3D Retro Arcade Cabinets with bright neon marquees & lit CRT screens!
      const cab = rgb('#161028');
      const neon = [rgb('#ff38d4'), rgb('#3cf2ff'), rgb('#ffd838')][kind];
      b.box(x + 0.08, 0, y + 0.08, 0.84, 1.78, 0.84, cab, MAT.metal);
      // Glowing top marquee + angled CRT screen + side neon trim strips
      b.box(x + 0.14, 1.54, y + 0.91, 0.72, 0.18, 0.05, neon, MAT.glow, 1.85);
      b.box(x + 0.16, 0.98, y + 0.91, 0.68, 0.46, 0.04, mix(neon, [1, 1, 1], 0.25), MAT.glow, 1.35);
      b.box(x + 0.06, 0.78, y + 0.88, 0.88, 0.14, 0.12, rgb('#281c45'), MAT.metal);
      b.box(x + 0.07, 0.06, y + 0.91, 0.03, 1.66, 0.03, neon, MAT.glow, 1.4);
      b.box(x + 0.9, 0.06, y + 0.91, 0.03, 1.66, 0.03, neon, MAT.glow, 1.4);
      if (kind === 0) lights.push({ x: x + 0.5, y: 1.25, z: y + 1.1, r: 3.6, col: [neon[0] * 1.1, neon[1] * 1.1, neon[2] * 1.1], mode: 0, kind: 'misc' });
      return;
    }

    case 'courtyard': {
      // Rainy Alley Dumpster / Rooftop AC Exhaust Unit + Glowing Neon Alley Sign!
      const metal = rgb('#243038');
      b.box(x + 0.06, 0, y + 0.06, 0.88, 1.68, 0.88, metal, MAT.metal);
      if (kind === 0) {
        // Vertical glowing cyberpunk neon alley sign
        const nc = (x + y) % 2 ? rgb('#ff3868') : rgb('#3cf2ff');
        b.box(x + 0.36, 0.5, y + 0.93, 0.28, 1.08, 0.07, rgb('#10141c'), MAT.metal);
        b.box(x + 0.4, 0.56, y + 0.98, 0.2, 0.96, 0.03, nc, MAT.glow, 1.9);
        lights.push({ x: x + 0.5, y: 1.2, z: y + 1.15, r: 4.5, col: [nc[0] * 1.2, nc[1] * 1.2, nc[2] * 1.2], mode: 1, kind: 'light' });
      } else {
        // Industrial AC exhaust grill & roof fan
        b.box(x + 0.14, 0.4, y + 0.94, 0.72, 0.92, 0.03, rgb('#10161c'), MAT.metal);
        for (let i = 0; i < 6; i++) b.box(x + 0.18, 0.48 + i * 0.14, y + 0.96, 0.64, 0.04, 0.03, rgb('#485666'), MAT.metal);
        b.cyl(x + 0.5, 1.68, y + 0.5, 0.3, 0.3, 0.08, 10, rgb('#151c24'), MAT.metal);
      }
      return;
    }

    case 'mansion': {
      // Gothic Carved Pillar / Grandfather Clock / Candelabra Pedestal!
      const darkOak = rgb('#2b1712');
      const brass = rgb('#c4983c');
      b.box(x + 0.08, 0, y + 0.08, 0.84, 1.8, 0.84, darkOak, MAT.wood);
      b.box(x + 0.04, 0, y + 0.04, 0.92, 0.18, 0.92, rgb('#1c0e0c'), MAT.wood);
      b.box(x + 0.04, 1.66, y + 0.04, 0.92, 0.16, 0.92, rgb('#1c0e0c'), MAT.wood);
      if (kind === 0) {
        // Grandfather clock face + brass pendulum window
        b.cyl(x + 0.5, 1.32, y + 0.93, 0.22, 0.22, 0.04, 12, rgb('#e8dcc4'), MAT.glow, 0.55);
        b.box(x + 0.36, 0.34, y + 0.92, 0.28, 0.72, 0.04, rgb('#120a08'), MAT.metal);
        b.cyl(x + 0.5, 0.48, y + 0.95, 0.08, 0.08, 0.02, 8, brass, MAT.metal);
      } else {
        // Gothic velvet wall niche + flickering crimson sconce
        b.box(x + 0.2, 0.42, y + 0.92, 0.6, 1.02, 0.03, rgb('#54121e'), MAT.cloth);
        b.cyl(x + 0.5, 1.15, y + 0.98, 0.06, 0.03, 0.18, 8, rgb('#ff9e42'), MAT.glow, 1.7);
      }
      return;
    }

    case 'subway': {
      // Ceramic Tiled Metro Pillar + Glowing Yellow/Blue Route Map & Ticket Kiosk!
      const tile = rgb('#5c6358');
      b.box(x + 0.06, 0, y + 0.06, 0.88, 1.78, 0.88, tile, MAT.wall);
      b.box(x + 0.04, 1.48, y + 0.04, 0.92, 0.16, 0.92, rgb('#1b4a8a'), MAT.metal);
      b.box(x + 0.14, 0.72, y + 0.94, 0.72, 0.62, 0.04, rgb('#141920'), MAT.metal);
      b.box(x + 0.18, 0.76, y + 0.96, 0.64, 0.54, 0.02, rgb('#e8e4d5'), MAT.glow, 0.65);
      // Colored transit line stripes on the map
      b.box(x + 0.22, 1.08, y + 0.975, 0.56, 0.035, 0.01, rgb('#e03040'), MAT.glow, 1.0);
      b.box(x + 0.22, 0.94, y + 0.975, 0.56, 0.035, 0.01, rgb('#2a88e0'), MAT.glow, 1.0);
      return;
    }
  }
}

export function emitBiomeBlock(b: Batch, x: number, y: number, n: number, biome: BiomeDef) {
  switch (biome.id) {
    case 'library': {
      // Antique Oak Study Desk + green glass banker's lamp & stacked books (jumpable height 1.0)
      const oak = mulc(rgb('#6b4226'), 0.9 + n * 0.18);
      b.box(x + 0.04, 0, y + 0.04, 0.92, 0.92, 0.92, mulc(oak, 0.78), MAT.wood);
      b.box(x + 0.02, 0.9, y + 0.02, 0.96, 0.1, 0.96, oak, MAT.wood);
      b.box(x + 0.14, 1.0, y + 0.16, 0.26, 0.07, 0.34, rgb('#8c202c'), MAT.cloth);
      b.box(x + 0.16, 1.07, y + 0.18, 0.22, 0.06, 0.3, rgb('#20543c'), MAT.cloth);
      b.box(x + 0.64, 1.0, y + 0.6, 0.22, 0.12, 0.16, rgb('#36d67a'), MAT.glow, 0.9);
      return;
    }
    case 'lab': {
      // Stainless Steel Lab Bench with glowing chemical canisters
      b.box(x + 0.04, 0, y + 0.04, 0.92, 0.92, 0.92, rgb('#364452'), MAT.metal);
      b.box(x + 0.02, 0.92, y + 0.02, 0.96, 0.08, 0.96, rgb('#8ca0b2'), MAT.metal);
      b.cyl(x + 0.3, 1.0, y + 0.35, 0.07, 0.07, 0.18, 8, rgb('#3cff9d'), MAT.glow, 1.3);
      b.cyl(x + 0.66, 1.0, y + 0.62, 0.06, 0.06, 0.14, 8, rgb('#47e8ff'), MAT.glow, 1.3);
      return;
    }
    case 'supermarket': {
      // Supermarket Freezer Display Case / Checkout Counter
      b.box(x + 0.04, 0, y + 0.04, 0.92, 0.88, 0.92, rgb('#cfd8e2'), MAT.metal);
      b.box(x + 0.04, 0.12, y + 0.02, 0.92, 0.14, 0.96, rgb('#c22836'), MAT.metal);
      b.box(x + 0.03, 0.88, y + 0.03, 0.94, 0.12, 0.94, rgb('#4a5868'), MAT.metal);
      b.box(x + 0.14, 0.99, y + 0.14, 0.72, 0.02, 0.72, rgb('#9ceeff'), MAT.glow, 0.6);
      return;
    }
    case 'park': {
      // Mossy Park Stone Block / Bench Pedestal with organic moss canopy
      const stone = mulc(rgb('#4d545c'), 0.88 + n * 0.22);
      b.box(x + 0.05, 0, y + 0.05, 0.9, 0.92, 0.9, stone, MAT.wall);
      b.box(x + 0.02, 0.9, y + 0.02, 0.96, 0.1, 0.96, rgb('#2a4c30'), MAT.foliage);
      return;
    }
    case 'armory': {
      // Olive-Drab Military Ammo Crate with yellow ordnance markings
      const olive = mulc(rgb('#3d4a34'), 0.9 + n * 0.2);
      b.box(x + 0.04, 0, y + 0.04, 0.92, 0.94, 0.92, olive, MAT.metal);
      b.box(x + 0.02, 0.88, y + 0.02, 0.96, 0.12, 0.96, mulc(olive, 0.75), MAT.metal);
      b.box(x + 0.16, 0.42, y + 0.95, 0.68, 0.14, 0.02, rgb('#d9b02a'), MAT.hazard);
      b.box(x + 0.95, 0.42, y + 0.16, 0.02, 0.14, 0.68, rgb('#d9b02a'), MAT.hazard);
      return;
    }
    case 'classroom': {
      // Stacked Wooden Student Desk Cube
      const desk = rgb('#8a6842');
      b.box(x + 0.06, 0, y + 0.06, 0.88, 0.9, 0.88, rgb('#2c363c'), MAT.metal);
      b.box(x + 0.02, 0.9, y + 0.02, 0.96, 0.1, 0.96, desk, MAT.wood);
      b.box(x + 0.2, 1.0, y + 0.25, 0.36, 0.025, 0.45, rgb('#e5e8e0'), MAT.cloth);
      return;
    }
    case 'hospital': {
      // Steel Hospital Gurney with white pillow, blood-red medical cross & stainless IV drip pole
      b.box(x + 0.06, 0, y + 0.06, 0.88, 0.82, 0.88, rgb('#6a7c7a'), MAT.metal);
      b.box(x + 0.03, 0.82, y + 0.03, 0.94, 0.18, 0.94, rgb('#cfd8d6'), MAT.cloth);
      b.box(x + 0.1, 0.98, y + 0.1, 0.32, 0.07, 0.56, rgb('#edf2f0'), MAT.cloth);
      b.box(x + 0.54, 1.0, y + 0.44, 0.26, 0.015, 0.1, rgb('#c22836'), MAT.glow, 0.65);
      b.box(x + 0.62, 1.0, y + 0.36, 0.1, 0.015, 0.26, rgb('#c22836'), MAT.glow, 0.65);
      b.cyl(x + 0.86, 0.95, y + 0.14, 0.022, 0.022, 0.58, 6, rgb('#b6c8c6'), MAT.metal);
      b.cyl(x + 0.86, 1.38, y + 0.14, 0.055, 0.045, 0.14, 6, rgb('#78f0d4'), MAT.glow, 0.75);
      return;
    }
    case 'arcade': {
      // Glowing Neon Pinball / Prize Counter
      b.box(x + 0.04, 0, y + 0.04, 0.92, 0.92, 0.92, rgb('#1c1434'), MAT.metal);
      b.box(x + 0.02, 0.92, y + 0.02, 0.96, 0.08, 0.96, rgb('#3cf2ff'), MAT.glow, 0.85);
      return;
    }
    case 'mansion': {
      // Crimson Velvet Ottoman / Antique Trunk
      b.box(x + 0.04, 0, y + 0.04, 0.92, 0.82, 0.92, rgb('#361c16'), MAT.wood);
      b.box(x + 0.03, 0.82, y + 0.03, 0.94, 0.18, 0.94, rgb('#6b1826'), MAT.cloth);
      b.box(x + 0.02, 0.42, y + 0.02, 0.96, 0.07, 0.96, rgb('#a88234'), MAT.metal);
      return;
    }
    case 'subway': {
      // Steel Metro Turnstile Block with glowing pass arrow
      b.box(x + 0.06, 0, y + 0.06, 0.88, 0.94, 0.88, rgb('#485460'), MAT.metal);
      b.box(x + 0.03, 0.92, y + 0.03, 0.94, 0.08, 0.94, rgb('#d4a626'), MAT.hazard);
      return;
    }
    default: {
      // Storeroom / Rainy Alley heavy cardboard shipping crates & reinforced barrels
      const card = mulc(rgb('#8c6b47'), 0.88 + n * 0.24);
      b.box(x + 0.05, 0, y + 0.05, 0.9, 0.94, 0.9, card, MAT.wood);
      b.box(x + 0.03, 0.92, y + 0.03, 0.94, 0.08, 0.94, mulc(card, 0.8), MAT.wood);
      b.box(x + 0.44, 0.02, y + 0.04, 0.12, 0.98, 0.92, rgb('#d9ccb2'), MAT.cloth);
      return;
    }
  }
}
