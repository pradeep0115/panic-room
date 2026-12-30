// Living Facility AI ("OVERSEER // SECTOR WATCH"): reactive, darkly sarcastic intercom transmissions
// triggered by live player actions, trap pranks, near-misses, EMP disruptions, and Stalker hunts.

export type OverseerTrigger =
  | 'enter'
  | 'horror'
  | 'daily'
  | 'endless'
  | 'fake'
  | 'reverse'
  | 'panic'
  | 'camera'
  | 'stalker'
  | 'emp'
  | 'emp_stalker'
  | 'nearmiss'
  | 'mine'
  | 'warp'
  | 'overdrive'
  | 'anomaly'
  | 'hide'
  | 'house'
  | 'stalker_search'
  | 'boss'
  | 'fuse'
  | 'floor_up'
  | 'death'
  | 'win'
  | 'pb';

export interface OverseerTransmission {
  id: number;
  tag: string;
  line: string;
  mood: 'cold' | 'mock' | 'alert' | 'impressed';
  ms: number;
}

const LINES: Record<OverseerTrigger, { mood: OverseerTransmission['mood']; lines: string[] }> = {
  enter: {
    mood: 'cold',
    lines: [
      'Chamber sealed. Let us see how long you last.',
      'Biometrics online. Try not to stain the concrete.',
      'Test chamber active. Every floor tile has a secret.',
      'Security grid calibrated. Proceed when ready, Subject.',
      'Observation deck live. Do make this entertaining.',
    ],
  },
  horror: {
    mood: 'alert',
    lines: [
      'Power rerouted to containment. Keep your flashlight steady.',
      'WARNING: Apex Stalker loose in this sector. Watch your noise.',
      'Dashing echoes down dark halls. It hears everything.',
      'Lights offline. Remember — EMP buys you four seconds.',
    ],
  },
  daily: {
    mood: 'cold',
    lines: [
      'Daily Gauntlet initialized. Global telemetry recording.',
      'Today’s test parameters are live. Claim the #1 slot.',
      'All subjects run the exact same chamber today. No excuses.',
    ],
  },
  endless: {
    mood: 'alert',
    lines: [
      'Endless Protocol engaged. One life. Escalating lethal speed.',
      'No respawns here, Subject. Let us measure your ceiling.',
      'Chamber velocity increasing. Survival probability dropping.',
    ],
  },
  fake: {
    mood: 'mock',
    lines: [
      'Did you really believe that door was real? Adorable.',
      'False exit triggered. Hope looks hilarious on sensors.',
      'Nothing in this facility is what it seems, Subject.',
      'That was a decoy. Try listening for the real portal.',
    ],
  },
  reverse: {
    mood: 'mock',
    lines: [
      'Inverting motor cortex. Left is right now — good luck.',
      'Neural jammer active. Try not to sprint into a laser.',
      'Controls scrambled. Watching your brain rewire is priceless.',
    ],
  },
  panic: {
    mood: 'alert',
    lines: [
      'LOCKDOWN INITIATED. Floor purge active — MOVE!',
      'Blast doors sealing! Outrun the collapse or stay forever.',
      'Emergency purge started. Your exit window is shrinking.',
    ],
  },
  camera: {
    mood: 'alert',
    lines: [
      'Visual lock on Sector Cam. Dispatching hunter unit.',
      'Camera spotted you. Dash out of view or pop your EMP.',
      'Smile for security — your position has been broadcast.',
    ],
  },
  stalker: {
    mood: 'alert',
    lines: [
      'Stalker acquired target. Running won’t save you forever.',
      'Hunter engaged! Break line of sight or fry it with EMP.',
      'Heart rate spiking. Something obsidian is right behind you.',
    ],
  },
  emp: {
    mood: 'impressed',
    lines: [
      'Unauthorized EMP surge! Security grid temporarily offline.',
      'Hey — stop short-circuiting my expensive traps!',
      'Grid disrupted. You have two seconds before reboot.',
    ],
  },
  emp_stalker: {
    mood: 'impressed',
    lines: [
      'CRITICAL: You just fried a four-million-credit Stalker!',
      'Hunter unit stunned! Rebooting predator protocol in 4s...',
      'Direct EMP hit on the Stalker. Okay, that was impressive.',
    ],
  },
  nearmiss: {
    mood: 'impressed',
    lines: [
      'Millimeters from vaporization. Adrenaline spike logged.',
      'Razor-thin dodge. Are you actually enjoying this?',
      'Impressive reflexes, Subject. Escalating threat metrics.',
      'Combo surge detected. You are faster than the last batch.',
    ],
  },
  mine: {
    mood: 'alert',
    lines: [
      'Proximity mine triggered! Dash out of the blast ring!',
      'Boom in 0.8 seconds. Hope you brought fast boots.',
      'Explosive tripped — lure the Stalker into it if you dare.',
    ],
  },
  warp: {
    mood: 'mock',
    lines: [
      'Thought you found a shortcut? Enjoy the trip backward.',
      'Hidden warp trap sprung. Back into the dark you go.',
      'Spatial ambush triggered. Don’t trust a single floorboard.',
      'Dragged right back where you started — and the Stalker heard you.',
    ],
  },
  hide: {
    mood: 'cold',
    lines: [
      'Safe locker sealed. Hold your breath — footsteps right outside.',
      'Hiding in a metal box? Smart. Wait for the red beam to pass.',
      'Heart rate spiking inside the locker. Don’t move a muscle.',
    ],
  },
  house: {
    mood: 'cold',
    lines: [
      'Wrong house? Keep searching — only one building holds the real lift.',
      'Door creaked open. Something inside already heard you enter.',
      'Every building hides either a Safe Locker, a decoy, or your way out.',
    ],
  },
  stalker_search: {
    mood: 'impressed',
    lines: [
      'The Stalker lost your scent outside the locker. Move while you can.',
      'It walked away. Don’t stay hidden forever — search the other houses.',
    ],
  },
  overdrive: {
    mood: 'impressed',
    lines: [
      'OVERDRIVE MODE! Subject is breaking containment limits!',
      'Adrenaline maxed — 2x score surge & hyper-dash active!',
      'Critical speed anomaly! Stop making my traps look slow!',
    ],
  },
  anomaly: {
    mood: 'alert',
    lines: [
      'CHAOS ANOMALY DETECTED! Facility physics destabilizing!',
      'Reactor surge! Brace for live floor mutation!',
      'Warning: Containment reality glitch in progress!',
    ],
  },
  boss: {
    mood: 'alert',
    lines: [
      'SECTOR BOSS UNLEASHED. Flip the Power Breakers before it catches your scent.',
      'Apex threat detected on this floor. Restore circuit power to unlock the blast door.',
      'Milestone sector lockdown active. Two breakers stand between you and the elevator.',
    ],
  },
  fuse: {
    mood: 'impressed',
    lines: [
      'Power breaker engaged! Surge detected — that noise will draw the hunter.',
      'Circuit online. Flip the remaining breaker and run for the portal.',
      'Grid power rerouted! Exit blast door protocols responding.',
    ],
  },
  floor_up: {
    mood: 'cold',
    lines: [
      'Lift ascending. The next floor has far fewer survivors.',
      'Floor transfer engaged. Step through the gate when doors open.',
      'Elevating Subject to higher security clearance. Good luck.',
    ],
  },
  death: {
    mood: 'mock',
    lines: [
      'Cleanup crew to sector floor. Resetting Subject.',
      'Predictable outcome. Reconstructing test vessel...',
      'Tip: Try jumping, dashing, or not standing in lasers.',
      'Mortality logged. Again — this time with awareness.',
      'That looked expensive. Good thing you are replaceable.',
    ],
  },
  win: {
    mood: 'impressed',
    lines: [
      'Chamber breached. Do not celebrate — the next is worse.',
      'You escaped. Statistically improbable, mildly irritating.',
      'Exit portal cleared. Updating global threat dossier.',
    ],
  },
  pb: {
    mood: 'impressed',
    lines: [
      'NEW PERSONAL RECORD. Who trained you, Subject?',
      'Speedrun benchmark shattered. Security team notified.',
      'Zero hesitation. New sector record logged on file.',
    ],
  },
};

const TAGS: Record<OverseerTransmission['mood'], string> = {
  cold: 'OVERSEER // SECTOR WATCH',
  mock: 'OVERSEER // OBSERVATION',
  alert: 'OVERSEER // RED ALERT',
  impressed: 'OVERSEER // ANOMALY LOG',
};

let seq = 1;
const lastUsed = new Map<OverseerTrigger, number>();
const lastIdx = new Map<OverseerTrigger, number>();

export function resetOverseerCooldowns() {
  lastUsed.clear();
}

export function pickOverseerLine(trigger: OverseerTrigger, nowMs = Date.now()): OverseerTransmission | null {
  const minGap = trigger === 'nearmiss' ? 8500 : trigger === 'camera' ? 7000 : trigger === 'death' ? 5000 : 2800;
  const prev = lastUsed.get(trigger) ?? 0;
  if (nowMs - prev < minGap) return null;
  lastUsed.set(trigger, nowMs);

  const pool = LINES[trigger];
  const prevI = lastIdx.get(trigger) ?? -1;
  let idx = Math.floor(Math.random() * pool.lines.length);
  if (pool.lines.length > 1 && idx === prevI) idx = (idx + 1) % pool.lines.length;
  lastIdx.set(trigger, idx);

  return {
    id: seq++,
    tag: TAGS[pool.mood],
    line: pool.lines[idx],
    mood: pool.mood,
    ms: trigger === 'win' || trigger === 'pb' ? 3200 : 3400,
  };
}
