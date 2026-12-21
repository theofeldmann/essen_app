import { activateKeepAwakeAsync, deactivateKeepAwake, isAvailableAsync } from 'expo-keep-awake';
import { useEffect } from 'react';
import { AppState, Platform } from 'react-native';

const TAG = 'schritt-kochmodus';

/**
 * Hält den Bildschirm im Kochmodus an. Im Web gibt der Browser die Sperre frei,
 * sobald der Tab im Hintergrund war; deshalb beim Zurückkommen neu anfordern.
 * Fehler (z. B. Browser ohne Wake Lock) werden still ignoriert.
 */
export function useScreenAwake(): void {
  useEffect(() => {
    let active = true;
    const activate = async () => {
      try {
        if (active && (await isAvailableAsync())) await activateKeepAwakeAsync(TAG);
      } catch {
        // nicht unterstützt
      }
    };
    activate();

    let cleanupVisibility = () => {};
    if (Platform.OS === 'web' && typeof document !== 'undefined') {
      const onVisible = () => {
        if (document.visibilityState === 'visible') activate();
      };
      document.addEventListener('visibilitychange', onVisible);
      cleanupVisibility = () => document.removeEventListener('visibilitychange', onVisible);
    }
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') activate();
    });

    return () => {
      active = false;
      cleanupVisibility();
      sub.remove();
      deactivateKeepAwake(TAG).catch(() => {});
    };
  }, []);
}
