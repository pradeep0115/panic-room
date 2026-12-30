import type { Deco, LevelDef, WorldDef } from './types';
import { GEN_LEVELS } from './generated';
import { expandWithHouses } from './compounds';
import { PAL } from './themes';

const ch = (rows: string[], x: number, y: number) => rows[y]?.[x] ?? '.';
const hash = (a: number, b: number) => ((a * 73856093) ^ (b * 19349663)) >>> 0;

/** Which kinds of set-dressing each world favours (purely visual). */
const STYLE: Record<string, { wallN: ('sign' | 'vent' | 'pipe' | 'monitor' | 'locker' | 'door' | 'panel' | 'lamp')[]; floorN: ('light' | 'stain' | 'debris' | 'drip' | 'steam' | 'puddle' | 'spark' | 'cable' | 'grate' | 'drain')[]; lv?: number }> = {
  sewers: { wallN: ['pipe', 'vent', 'pipe', 'panel'], floorN: ['drip', 'puddle', 'steam', 'drain', 'stain'] },
  frost: { wallN: ['locker', 'locker', 'vent', 'panel'], floorN: ['light', 'steam', 'stain', 'grate'] },
  neon: { wallN: ['sign', 'monitor', 'monitor', 'sign'], floorN: ['light', 'cable', 'spark', 'light'], lv: 3 },
  dunes: { wallN: ['sign', 'lamp', 'door', 'sign'], floorN: ['debris', 'stain', 'debris', 'light'], lv: 4 },
  reactor: { wallN: ['pipe', 'panel', 'monitor', 'vent'], floorN: ['steam', 'spark', 'cable', 'grate'] },
  carnival: { wallN: ['sign', 'lamp', 'sign', 'door'], floorN: ['light', 'debris', 'cable', 'light'], lv: 4 },
  void: { wallN: ['panel', 'monitor'], floorN: ['light', 'spark', 'drip', 'stain'], lv: 3 },
  ward: { wallN: ['panel', 'locker', 'monitor', 'door'], floorN: ['light', 'stain', 'grate', 'drip'] },
  inferno: { wallN: ['pipe', 'lamp', 'vent', 'panel'], floorN: ['steam', 'spark', 'debris', 'light'], lv: 4 },
};

export function themedDeco(world: string, rows: string[]): Deco[] {
  const st = STYLE[world]; const out: Deco[] = [];
  for (let y = 0; y < rows.length; y++) for (let x = 0; x < rows[y].length; x++) {
    const c = ch(rows, x, y);
    const open = (q: string) => q !== 'W' && q !== 'M' && q !== '.';
    if (c === 'W' && open(ch(rows, x, y + 1))) {
      const k = hash(x, y) % 9; if (k < st.wallN.length && k < 4) out.push({ k: st.wallN[k], x, y, f: 'y', v: (hash(y, x) % 4) });
    }
    if (c === 'W' && open(ch(rows, x + 1, y)) && ch(rows, x + 1, y) !== 'W') {
      const k = hash(x + 5, y) % 12; if (k < st.wallN.length) out.push({ k: st.wallN[k], x, y, f: 'x', v: (hash(y, x) % 4) });
    }
    if (c === '#' || c === 'S') {
      const k = hash(x, y + 9) % 37;
      if (k < st.floorN.length) {
        const kind = st.floorN[k];
        if (kind === 'light') out.push({ k: 'light', x, y, v: st.lv ?? 0 });
        else out.push({ k: kind, x: x + 0.5, y: y + 0.5, v: 0.4 });
      }
    }
  }
  return out;
}

const META: Record<string, { name: string; tagline: string; intro: string }> = {
  sewers: { name: 'The Sewer Tunnels', tagline: 'Something is down here with you.', intro: 'Drains, plates and damp surprises under the city.' },
  frost: { name: 'The Frozen Morgue', tagline: 'Cold storage. Warm company.', intro: 'Beams sweep the drawers. The floor is slick with ideas.' },
  neon: { name: 'Neon Arcade', tagline: 'Insert coin to continue dying.', intro: 'Flipped controls and flashing lights. Cabinets that watch.' },
  dunes: { name: 'The Buried Temple', tagline: 'The sand keeps score.', intro: 'Crumbling floors and swinging blades in an old tomb.' },
  reactor: { name: 'Reactor Core', tagline: 'Safe was a long time ago.', intro: 'Spinning machinery and faulty controls.' },
  carnival: { name: 'Midnight Carnival', tagline: 'The prizes bite.', intro: 'Pressure plates, crates and a very patient clown.' },
  void: { name: 'The Hollow Deep', tagline: 'No floor. Floor-shaped promises.', intro: 'Gaps, beams and controls that lie.' },
  ward: { name: 'The Silent Ward', tagline: 'Please remain calm.', intro: 'Beams, flickering controls and floors that give way, down a long clinical hall.' },
  inferno: { name: 'The Ember Vault', tagline: 'The furnace never cools.', intro: 'Blades, plates, crumbling slag and beams, all at once.' },
};

export const GENERATED_WORLDS: WorldDef[] = ['sewers','frost','neon','dunes','reactor','carnival','void','inferno','ward'].map((id, wi) => {
  const levels: LevelDef[] = GEN_LEVELS.filter((l) => l.world === id)
    .sort((a, b) => a.index - b.index)
    .map((l, li) => {
      const expanded = expandWithHouses(l, wi * 10 + li);
      return { ...expanded, deco: themedDeco(id, expanded.rows) };
    });
  return { id, ...META[id], reward: 'Bragging rights', palette: PAL[id], playable: levels.length > 0, levels };
});
