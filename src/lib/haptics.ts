export type HapticPattern =
  | 'light'
  | 'medium'
  | 'heavy'
  | 'tick'
  | 'rhythmTap'
  | 'cardReveal'
  | 'accountFilled'
  | 'stagePulse'
  | 'celebration'
  | 'error'
  | 'success';

const PATTERNS: Record<HapticPattern, number | number[]> = {
  light: 12,
  medium: 24,
  heavy: 42,
  tick: 10,
  rhythmTap: [16, 30, 16],
  cardReveal: 14,
  accountFilled: [18, 30, 24],
  stagePulse: [20, 40, 20],
  celebration: [25, 45, 35, 45, 55],
  error: [40, 40, 40],
  success: [20, 30, 35],
};

export function triggerHaptic(pattern: HapticPattern): void {
  if (typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') {
    return;
  }
  try {
    navigator.vibrate(PATTERNS[pattern] ?? 15);
  } catch {
    // Graceful no-op on WebViews blocking vibrate
  }
}
