import { useEffect, useState } from 'react';
import { audio } from '../../game/audio/audio';
import { REWARDED_AD_TOKENS, SURVIVAL_TIPS, grantRewardedAdTokens, tryNativeRewardedAd } from '../../systems/play/playServices';
import { Btn } from './ui';

/**
 * Optional Rewarded Token Supply Modal:
 * - On Google Play Capacitor Android with AdMob configured: opens native Rewarded Video Ad.
 * - On Web / Debug APK: plays a sleek 5-second interactive Tactical Survival Briefing and grants +3 Tokens.
 */
export function RewardedAdModal({
  onRewarded,
  onClose,
}: {
  onRewarded: () => void;
  onClose: () => void;
}) {
  const [phase, setPhase] = useState('checking' as 'checking' | 'playing' | 'ready');
  const [secs, setSecs] = useState(5);
  const [tip] = useState(() => SURVIVAL_TIPS[Math.floor(Math.random() * SURVIVAL_TIPS.length)]);

  useEffect(() => {
    let alive = true;
    tryNativeRewardedAd().then((res) => {
      if (!alive) return;
      if (res === 'granted') {
        if (grantRewardedAdTokens()) audio.play('streak-claim');
        onRewarded();
      } else if (res === 'dismissed') {
        onClose();
      } else {
        setPhase('playing');
      }
    });
    return () => { alive = false; };
  }, [onClose, onRewarded]);

  useEffect(() => {
    if (phase !== 'playing') return;
    if (secs <= 0) { setPhase('ready'); return; }
    const t = window.setTimeout(() => setSecs((s: number) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [phase, secs]);

  const claim = () => {
    if (grantRewardedAdTokens()) audio.play('streak-claim');
    onRewarded();
  };

  return (
    <div className="overlay" role="dialog" aria-label="Rewarded supply drop">
      <div className="panel stack center rewardedModal">
        <small className="muted">OPTIONAL SUPPLY DROP · PLAY REWARDS</small>
        <h2>🎬 +{REWARDED_AD_TOKENS} FREE ⚡ TOKENS</h2>
        <div className="rewardTipCard">
          <b>SURVIVAL BRIEFING</b>
          <p>{tip}</p>
        </div>
        {phase === 'checking' && <p className="muted">Connecting to Play Rewards...</p>}
        {phase === 'playing' && (
          <>
            <div className="rewardBar"><i style={{ width: `${Math.round(((5 - secs) / 5) * 100)}%` }} /></div>
            <p className="muted">Reward unlocks in <b>{secs}s</b>...</p>
          </>
        )}
        {phase === 'ready' && (
          <Btn kind="primary" onClick={claim}>⚡ CLAIM +{REWARDED_AD_TOKENS} TOKENS NOW</Btn>
        )}
        <Btn kind="ghost" onClick={onClose}>{phase === 'ready' ? 'CLOSE' : 'CANCEL'}</Btn>
      </div>
    </div>
  );
}
