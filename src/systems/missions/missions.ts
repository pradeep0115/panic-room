// 3 deterministic rotating Daily Missions per UTC calendar day, awarding Coins.
import { getSave, updateSave } from '../save/save';

export type MissionKind = 'clears' | 'shards' | 'nearmiss' | 'dashes' | 'nodeath' | 'endless';

export interface MissionDef {
  id: string;
  kind: MissionKind;
  title: string;
  target: number;
  reward: number;
}

export interface MissionState {
  date: string;
  progress: Record<string, number>;
  claimed: Record<string, boolean>;
}

const POOL: Omit<MissionDef, 'id'>[] = [
  { kind: 'clears', title: 'Escape 2 rooms', target: 2, reward: 100 },
  { kind: 'shards', title: 'Collect 3 shards', target: 3, reward: 120 },
  { kind: 'nearmiss', title: 'Land 4 Near-Miss dodges', target: 4, reward: 140 },
  { kind: 'dashes', title: 'Use Tactical Dash 10 times', target: 10, reward: 90 },
  { kind: 'nodeath', title: 'Clear 1 room without dying', target: 1, reward: 160 },
  { kind: 'endless', title: 'Survive 2 Endless rooms', target: 2, reward: 150 },
  { kind: 'clears', title: 'Escape 4 rooms', target: 4, reward: 180 },
  { kind: 'nearmiss', title: 'Land 8 Near-Miss dodges', target: 8, reward: 200 },
];

export function todayKey(now = Date.now()): string {
  const d = new Date(now);
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`;
}

function dayHash(key: string): number {
  let h = 2166136261;
  for (let i = 0; i < key.length; i++) {
    h ^= key.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h;
}

/** Deterministic 3 distinct-kind missions for the given UTC day. */
export function missionsForDate(date = todayKey()): MissionDef[] {
  let h = dayHash(date);
  const picked: MissionDef[] = [];
  const usedKinds = new Set<MissionKind>();
  for (let tries = 0; tries < 40 && picked.length < 3; tries++) {
    h = (Math.imul(h, 1664525) + 1013904223) >>> 0;
    const cand = POOL[h % POOL.length];
    if (usedKinds.has(cand.kind)) continue;
    usedKinds.add(cand.kind);
    picked.push({ ...cand, id: `${date}:${cand.kind}:${cand.target}` });
  }
  return picked;
}

/** Record incremental mission progress across matching active missions for today. */
export function recordMissionProgress(deltas: Partial<Record<MissionKind, number>>, now = Date.now()): void {
  const date = todayKey(now);
  const active = missionsForDate(date);
  const relevant = active.filter((m) => (deltas[m.kind] ?? 0) > 0);
  if (!relevant.length) return;
  updateSave((d) => {
    if (d.missions.date !== date) d.missions = { date, progress: {}, claimed: {} };
    for (const m of relevant) {
      const prev = d.missions.progress[m.id] ?? 0;
      d.missions.progress[m.id] = Math.min(m.target, prev + (deltas[m.kind] ?? 0));
    }
  });
}

/** Claim coin reward for a completed daily mission. Returns coins granted (0 if ineligible). */
export function claimMission(missionId: string, now = Date.now()): number {
  const date = todayKey(now);
  const m = missionsForDate(date).find((x) => x.id === missionId);
  if (!m) return 0;
  const s = getSave();
  if (s.missions.date !== date) return 0;
  if (s.missions.claimed[missionId]) return 0;
  if ((s.missions.progress[missionId] ?? 0) < m.target) return 0;
  updateSave((d) => {
    if (d.missions.date !== date || d.missions.claimed[missionId]) return;
    d.missions.claimed[missionId] = true;
    d.coins += m.reward;
  });
  return m.reward;
}
