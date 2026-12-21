import * as Haptics from 'expo-haptics';

/** Native: Haptik. (Web: feedback.web.ts mit Ton und Vibration.) */
export function primeAlarm(): void {}

/** Native: Ton/Haptik brauchen keine vorherige Geste. */
export function alarmNeedsGesture(): boolean {
  return false;
}

export function alarm(): void {
  Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
}

export function tapNext(): void {
  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
}

export function tapBack(): void {
  Haptics.selectionAsync().catch(() => {});
}
