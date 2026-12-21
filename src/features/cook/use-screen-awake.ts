import { activateKeepAwakeAsync, deactivateKeepAwake, isAvailableAsync } from 'expo-keep-awake';
import { useEffect } from 'react';
import { AppState, Platform } from 'react-native';

const TAG = 'schritt-kochmodus';

/**
 * Hält den Bildschirm im Kochmodus an. Im Web gibt der Browser die Sperre frei,
 * sobald der Tab im Hintergrund war; deshalb beim Zurückkommen neu anfordern.
 * Pro Plattform nur ein Auslöser (Web: visibilitychange, nativ: AppState), damit nie
 * zwei Sperren gleichzeitig entstehen. Fehler (Browser ohne Wake Lock) werden ignoriert.
 */
export function useScreenAwake(): void {
  useEffect(() => {
    let active = true;
    let requesting = false;
    const activate = async () => {
      if (requesting) return;
      requesting = true;
      try {
        if (!(await isAvailableAsync()) || !active) return;
        // vorherige (vom Browser schon freigegebene) Sperre sauber abmelden
        await deactivateKeepAwake(TAG).catch(() => {});
        if (!active) return;
        await activateKeepAwakeAsync(TAG);
        // Bildschirm wurde währenddessen verlassen: gleich wieder freigeben
        if (!active) await deactivateKeepAwake(TAG).catch(() => {});
      } catch {
        // nicht unterstützt
      } finally {
        requesting = false;
      }
    };
    activate();

    let unsubscribe: () => void;
    if (Platform.OS === 'web') {
      const onVisible = () => {
        if (document.visibilityState === 'visible') activate();
      };
      document.addEventListener('visibilitychange', onVisible);
      unsubscribe = () => document.removeEventListener('visibilitychange', onVisible);
    } else {
      const sub = AppState.addEventListener('change', (s) => {
        if (s === 'active') activate();
      });
      unsubscribe = () => sub.remove();
    }

    return () => {
      active = false;
      unsubscribe();
      deactivateKeepAwake(TAG).catch(() => {});
    };
  }, []);
}
