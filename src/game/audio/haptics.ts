// Optional vibration. Uses Capacitor native haptics when packaged for Android,
// otherwise the Web Vibration API where supported. Never required.
type Pattern = number | number[];

export const hapticsSupported = (): boolean => {
  const w = window as unknown as { Capacitor?: { Plugins?: { Haptics?: unknown } } };
  return !!w.Capacitor?.Plugins?.Haptics || typeof navigator.vibrate === 'function';
};

export function vibrate(pattern: Pattern, enabled: boolean, intensity: number) {
  if (!enabled) return;
  const scaled = Array.isArray(pattern) ? pattern.map((v, i) => (i % 2 === 0 ? Math.round(v * intensity) : v)) : Math.round(pattern * intensity);
  try {
    const cap = (window as unknown as { Capacitor?: { Plugins?: { Haptics?: { vibrate?: (o: { duration: number }) => void } } } }).Capacitor?.Plugins?.Haptics;
    if (cap?.vibrate) {
      const total = Array.isArray(scaled) ? scaled.reduce((a, b) => a + b, 0) : scaled;
      cap.vibrate({ duration: Math.min(400, total) });
      return;
    }
    if (typeof navigator.vibrate === 'function') navigator.vibrate(scaled);
  } catch {
    /* vibration is optional */
  }
}
