export type HapticPattern =
  | 'light'
  | 'medium'
  | 'heavy'
  | 'tick'
  | 'rhythmTap'
  | 'cardReveal'
  | 'accountFilled'
  | 'stagePulse'
  | 'confirm'
  | 'celebration'
  | 'error'
  | 'success';

const PATTERNS: Record<HapticPattern, number | number[]> = {
  light: 14,
  medium: 28,
  heavy: 42,
  tick: 12,
  rhythmTap: 22,
  cardReveal: 16,
  accountFilled: [20, 30, 26],
  stagePulse: [22, 40, 22],
  confirm: [24, 30, 36],
  celebration: [25, 35, 30, 40, 50],
  error: [45, 40, 45],
  success: [20, 40, 35],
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
