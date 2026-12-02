import type { WorldDef } from './types';

export type Palette = WorldDef['palette'];

/** Palettes of the eight generated worlds. */
export const PAL: Record<string, Palette> = {
  sewers: { floor: '#2f4a3c', floor2: '#28402f', wall: '#1c2a26', accent: '#7dff9a', danger: '#ff4a3b', fog: '#07120d' },
  frost: { floor: '#5a7a92', floor2: '#4c6a80', wall: '#24323f', accent: '#8be9ff', danger: '#ff4a6a', fog: '#0a1520' },
  neon: { floor: '#2a1a4a', floor2: '#231540', wall: '#170f2e', accent: '#ff4fd8', danger: '#ffe14d', fog: '#0c0616' },
  dunes: { floor: '#8a6a3a', floor2: '#7a5c30', wall: '#4a3520', accent: '#ffc857', danger: '#ff3b3b', fog: '#1a1208' },
  reactor: { floor: '#3a3f33', floor2: '#32372c', wall: '#20241a', accent: '#b7ff3c', danger: '#ff5a1f', fog: '#0c1006' },
  carnival: { floor: '#6a2a3a', floor2: '#5c2332', wall: '#2e1420', accent: '#ffd24d', danger: '#3bd6ff', fog: '#14070d' },
  void: { floor: '#2a2a40', floor2: '#222238', wall: '#121224', accent: '#9d8cff', danger: '#ff3b6a', fog: '#05050c' },
  ward: { floor: '#4d6a66', floor2: '#425c58', wall: '#1e2c2c', accent: '#9bffe4', danger: '#ff3b5c', fog: '#071010' },
  inferno: { floor: '#5a2a1a', floor2: '#4c2216', wall: '#2a120c', accent: '#ff8a3d', danger: '#ffef5a', fog: '#140603' },
};

/** Player-selectable colour themes (Settings > Graphics). 'auto' = each world's own palette. */
export interface Theme { id: string; name: string; palette: Palette | null }
export const THEMES: Theme[] = [
  { id: 'auto', name: 'Auto (per world)', palette: null },
  { id: 'facility', name: 'Facility', palette: { floor: '#3b4452', floor2: '#333b48', wall: '#252b36', accent: '#4de1ff', danger: '#ff3b4a', fog: '#080c14' } },
  { id: 'mansion', name: 'Mansion', palette: { floor: '#4a3328', floor2: '#40291f', wall: '#2c2030', accent: '#ffb347', danger: '#ff3b4a', fog: '#140a10' } },
  { id: 'sewers', name: 'Sewers', palette: PAL.sewers },
  { id: 'frost', name: 'Frost', palette: PAL.frost },
  { id: 'neon', name: 'Neon', palette: PAL.neon },
  { id: 'dunes', name: 'Tomb', palette: PAL.dunes },
  { id: 'reactor', name: 'Reactor', palette: PAL.reactor },
  { id: 'carnival', name: 'Carnival', palette: PAL.carnival },
  { id: 'void', name: 'Void', palette: PAL.void },
  { id: 'inferno', name: 'Inferno', palette: PAL.inferno },
  { id: 'ward', name: 'Ward', palette: PAL.ward },
  { id: 'mono', name: 'Monochrome', palette: { floor: '#5a5a5e', floor2: '#4e4e52', wall: '#2a2a2e', accent: '#f2f2f2', danger: '#ffffff', fog: '#08080a' } },
  { id: 'blood', name: 'Blood', palette: { floor: '#4a1a1e', floor2: '#3e1418', wall: '#220a0e', accent: '#ff5a64', danger: '#ffd0d0', fog: '#100305' } },
  { id: 'sunset', name: 'Sunset', palette: { floor: '#7a4a5a', floor2: '#6a3f4f', wall: '#3a2438', accent: '#ffa45c', danger: '#ff4f7a', fog: '#1a0c1a' } },
  { id: 'midnight', name: 'Midnight', palette: { floor: '#1f2f55', floor2: '#1a2748', wall: '#0e1630', accent: '#6ea8ff', danger: '#ff5a5a', fog: '#04060f' } },
];
export const THEME_IDS = THEMES.map((t) => t.id);
export const getTheme = (id: string): Theme => THEMES.find((t) => t.id === id) ?? THEMES[0];
