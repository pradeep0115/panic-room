// Slow check (minutes): runs the look-ahead trap bot on EVERY level. Usage: npx tsx tests/levels.trap.ts [worldId]
import { ALL_LEVELS } from '../src/game/levels';
import { botPlayTraps } from './botlib';
const only = process.argv[2]; let bad = 0;
for (const l of ALL_LEVELS) { if (only && l.world !== only) continue; let won = false, r: any;
  for (let seed = 1; seed <= 5 && !won; seed++) { r = botPlayTraps(l, seed, 90, 25); won = r.won; }
  console.log(l.id, won ? 'WIN ' + r.time.toFixed(1) + 's deaths ' + r.deaths : 'FAIL ' + r.note); if (!won) bad++; }
console.log(bad ? bad + ' FAILED' : 'all levels beaten by the trap bot'); process.exit(bad ? 1 : 0);
