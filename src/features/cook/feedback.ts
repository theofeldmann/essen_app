import * as Haptics from 'expo-haptics';

/** Native: Haptik. (Web: feedback.web.ts mit Ton und Vibration.) */
export function primeAlarm(): void {}

export function alarm(): void {
  Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
}

export function tapNext(): void {
  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
}

export function tapBack(): void {
  Haptics.selectionAsync().catch(() => {});
}
