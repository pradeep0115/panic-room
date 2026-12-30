// Google Play Games Services (PGS) Bridge, Optional Rewarded Ad Token Refills,
// and 7-Day Consecutive Login Streak Calendar for Play Store & Web PWA retention.
import { getSave, updateSave, type SaveData } from '../save/save';
import { MAX_TOKENS, settle } from '../wallet/wallet';

export const REWARDED_AD_TOKENS = 3;
export const MAX_REWARDED_ADS_PER_DAY = 5;

export interface StreakDayDef {
  day: number;
  coins: number;
  tokens: number;
  bonusSkin?: string;
  label: string;
}

export const STREAK_REWARDS: StreakDayDef[] = [
  { day: 1, coins: 100, tokens: 2, label: '+100 ◈ · +2 ⚡' },
  { day: 2, coins: 150, tokens: 2, label: '+150 ◈ · +2 ⚡' },
  { day: 3, coins: 250, tokens: 3, label: '+250 ◈ · +3 ⚡' },
  { day: 4, coins: 350, tokens: 3, label: '+350 ◈ · +3 ⚡' },
  { day: 5, coins: 500, tokens: 4, label: '+500 ◈ · +4 ⚡' },
  { day: 6, coins: 750, tokens: 5, label: '+750 ◈ · +5 ⚡' },
  { day: 7, coins: 1500, tokens: MAX_TOKENS, bonusSkin: 'apex_gold', label: '+1500 ◈ · FULL ⚡ + GOLDEN APEX' },
];

export const SURVIVAL_TIPS: string[] = [
  'HIDE IN SAFE LOCKERS (E): Even if the Stalker is chasing you, diving into a green locker breaks line of sight and forces it into Search mode.',
  'BLIND SCREAMER BOSS (F10/F40/F70): Slow down or freeze when you hear echolocation clicks — sprinting & dashing alert it through walls!',
  'PHANTOM WRAITH BOSS (F20/F50/F80): Watch for violet phase-rift rings on the floor — it telegraphs its blink for 1.15s before materializing.',
  'EMP PULSE (F): Collecting any gold Shard instantly resets your EMP cooldown, letting you fry Stalkers, Hunter Drones & Lasers back-to-back!',
  'POWER BREAKERS: On every 10th Boss Floor, flip both glowing yellow Power Breakers to restore power and unlock the Escape Portal.',
];

export const PGS_ACHIEVEMENT_IDS: Record<string, string> = {
  'first-escape': 'pgs_ach_first_escape',
  'no-death': 'pgs_ach_no_death',
  'perfect': 'pgs_ach_perfect',
  'speed': 'pgs_ach_speed',
  'shard-hunter': 'pgs_ach_shard_hunter',
  'panic-master': 'pgs_ach_panic_master',
  'horror-survivor': 'pgs_ach_horror_survivor',
  'veteran': 'pgs_ach_veteran',
  'master': 'pgs_ach_master',
  'boss-slayer': 'pgs_ach_boss_slayer',
  'apex-conqueror': 'pgs_ach_apex_conqueror',
};

export const PGS_LEADERBOARD_IDS: Record<string, string> = {
  overall: 'pgs_lb_campaign_rank',
  daily: 'pgs_lb_daily_gauntlet',
  endless: 'pgs_lb_endless_tower',
};

export function utcDateStr(now = Date.now()): string {
  return new Date(now).toISOString().slice(0, 10);
}

function prevUtcDateStr(now = Date.now()): string {
  return new Date(now - 86_400_000).toISOString().slice(0, 10);
}

export function streakStatus(save: SaveData, now = Date.now()) {
  const today = utcDateStr(now);
  const yesterday = prevUtcDateStr(now);
  const claimedToday = save.lastStreakDate === today;
  const activeChain = save.lastStreakDate === today || save.lastStreakDate === yesterday;
  const currentDay = activeChain ? Math.max(1, ((Math.max(1, save.loginStreak) - 1) % 7) + 1) : 0;
  const nextDay = claimedToday ? currentDay : (activeChain ? ((save.loginStreak % 7) + 1) : 1);
  const nextReward = STREAK_REWARDS[nextDay - 1] ?? STREAK_REWARDS[0];
  return {
    claimedToday,
    canClaim: !claimedToday,
    currentDay,
    nextDay,
    totalStreak: activeChain ? save.loginStreak : 0,
    nextReward,
  };
}

/** Claim today's escalating 7-day login streak reward (coins + tokens + Day 7 Golden Apex skin). */
export function claimLoginStreak(now = Date.now()): { ok: boolean; reward?: StreakDayDef; day: number } {
  const cur = getSave();
  const st = streakStatus(cur, now);
  if (!st.canClaim) return { ok: false, day: st.currentDay };
  const today = utcDateStr(now);
  const reward = st.nextReward;
  updateSave((d) => {
    const yesterday = prevUtcDateStr(now);
    const consecutive = d.lastStreakDate === yesterday;
    d.loginStreak = consecutive ? d.loginStreak + 1 : 1;
    d.lastStreakDate = today;
    d.coins += reward.coins;
    const settled = settle(d.wallet, now);
    const nextTokens = Math.min(MAX_TOKENS, settled.tokens + reward.tokens);
    d.wallet = { tokens: nextTokens, at: nextTokens >= MAX_TOKENS ? now : settled.at };
    if (reward.bonusSkin) {
      const key = `skin:${reward.bonusSkin}`;
      if (!d.ownedCosmetics.includes(key)) d.ownedCosmetics.push(key);
    }
  });
  return { ok: true, reward, day: st.nextDay };
}

export function rewardedAdStatus(save: SaveData, now = Date.now()) {
  const today = utcDateStr(now);
  const used = save.rewardedAdsDate === today ? save.rewardedAdsCount : 0;
  const remaining = Math.max(0, MAX_REWARDED_ADS_PER_DAY - used);
  const w = settle(save.wallet, now);
  return {
    used,
    remaining,
    canWatch: remaining > 0 && w.tokens < MAX_TOKENS,
    tokensGrant: REWARDED_AD_TOKENS,
  };
}

/** Grants +3 tokens after completing an optional rewarded ad (or web sponsor preview). */
export function grantRewardedAdTokens(now = Date.now()): boolean {
  const cur = getSave();
  const st = rewardedAdStatus(cur, now);
  if (!st.canWatch) return false;
  const today = utcDateStr(now);
  updateSave((d) => {
    const settled = settle(d.wallet, now);
    const nextTokens = Math.min(MAX_TOKENS, settled.tokens + REWARDED_AD_TOKENS);
    d.wallet = { tokens: nextTokens, at: nextTokens >= MAX_TOKENS ? now : settled.at };
    d.rewardedAdsCount = d.rewardedAdsDate === today ? d.rewardedAdsCount + 1 : 1;
    d.rewardedAdsDate = today;
  });
  return true;
}

/** Detect native Capacitor Play Games / AdMob plugins when running inside Play Store Android APK/AAB. */
function capPlugins(): Record<string, any> | null {
  try {
    const cap = (window as unknown as { Capacitor?: { isNativePlatform?: () => boolean; Plugins?: Record<string, any> } }).Capacitor;
    if (cap?.isNativePlatform?.() && cap.Plugins) return cap.Plugins;
  } catch { /* web runtime */ }
  return null;
}

export function isNativePlayRuntime(): boolean {
  return !!capPlugins();
}

/** Attempt native AdMob rewarded video when running in Capacitor Android with AdMob configured; returns false to trigger built-in web/debug sponsor preview. */
export async function tryNativeRewardedAd(): Promise<'granted' | 'fallback' | 'dismissed'> {
  const plugins = capPlugins();
  if (!plugins?.AdMob?.showRewardVideoAd) return 'fallback';
  try {
    const res = await plugins.AdMob.showRewardVideoAd();
    return res?.amount > 0 ? 'granted' : 'dismissed';
  } catch {
    return 'fallback';
  }
}

/** Sign in / connect Google Play Games Services (native Capacitor plugin when installed, or D1 Cloud Profile link on Web). */
export async function connectPlayGames(): Promise<{ ok: boolean; mode: 'pgs' | 'cloud'; label: string }> {
  const plugins = capPlugins();
  if (plugins?.PlayGames?.signIn) {
    try {
      const res = await plugins.PlayGames.signIn();
      if (res?.isSignedIn !== false) {
        updateSave((d) => { d.pgsLinked = true; });
        return { ok: true, mode: 'pgs', label: res?.displayName ? `Play Games · ${res.displayName}` : 'Google Play Games Connected' };
      }
    } catch { /* fall through to cloud link */ }
  }
  updateSave((d) => { d.pgsLinked = true; });
  return { ok: true, mode: 'cloud', label: 'Play Profile Sync Active' };
}

/** Mirror unlocked achievements to Google Play Games Services when signed in on Android. */
export async function syncPlayAchievement(achId: string): Promise<void> {
  const pgsId = PGS_ACHIEVEMENT_IDS[achId];
  if (!pgsId || !getSave().pgsLinked) return;
  const plugins = capPlugins();
  try {
    await plugins?.PlayGames?.unlockAchievement?.({ achievementId: pgsId });
  } catch { /* optional native bridge */ }
}

/** Mirror leaderboard score to Google Play Games Services when signed in on Android. */
export async function syncPlayScore(board: string, score: number): Promise<void> {
  const lbId = PGS_LEADERBOARD_IDS[board];
  if (!lbId || !getSave().pgsLinked || score <= 0) return;
  const plugins = capPlugins();
  try {
    await plugins?.PlayGames?.submitScore?.({ leaderboardId: lbId, score: Math.round(score) });
  } catch { /* optional native bridge */ }
}
