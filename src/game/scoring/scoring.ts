import type { LevelDef } from '../levels/types';

export interface RunResult {
  levelId: string;
  time: number;
  deaths: number;
  shards: number;
  shardsTotal: number;
  score: number;
  stars: 1 | 2 | 3;
}

/**
 * Local score. Thresholds are first-pass values, NOT tuned by human playtesting yet
 * (see docs/TEST_PLAN.md). Everything is derived from time, deaths, collectibles and
 * level difficulty, so it cannot be inflated by re-opening levels.
 */
export function scoreRun(level: LevelDef, time: number, deaths: number, shards: number, shardsTotal: number, comboBonus = 0): RunResult {
  const base = 800 + level.difficulty * 200;
  const slack = Math.max(1, level.timeTarget);
  const timeBonus = Math.round(600 * Math.max(0, 1 - Math.max(0, time - slack * 0.5) / (slack * 2)));
  const score = Math.max(100, base + timeBonus + shards * 150 + Math.max(0, Math.round(comboBonus)) - deaths * 60);
  let stars: 1 | 2 | 3 = 1;
  if (time <= slack * 1.6 && deaths <= 6) stars = 2;
  if (time <= slack && deaths <= 3) stars = 3;
  return { levelId: level.id, time, deaths, shards, shardsTotal, score, stars };
}
