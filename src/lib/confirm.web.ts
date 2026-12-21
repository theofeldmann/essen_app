/** Web: Browser-Dialog (Alert von react-native-web zeigt nichts an). */
export function confirm(title: string, message: string, _okLabel: string): Promise<boolean> {
  return Promise.resolve(typeof window === 'undefined' ? true : window.confirm(`${title}\n\n${message}`));
}
