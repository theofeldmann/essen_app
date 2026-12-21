import * as Speech from 'expo-speech';
import { useCallback } from 'react';

import type { VoiceCommand } from './commands';

export type VoiceControl = {
  /** Kann dieses Gerät/dieser Browser Sprache erkennen? */
  supported: boolean;
  listening: boolean;
  error: string | null;
  speak: (text: string) => void;
};

/**
 * Native Fassung: Spracherkennung kommt erst mit der iPhone-App (Phase 6).
 * Vorlesen funktioniert schon. Web: use-voice-control.web.ts.
 */
export function useVoiceControl(_opts: {
  enabled: boolean;
  onCommand: (cmd: VoiceCommand, speak: (text: string) => void) => void;
}): VoiceControl {
  const speak = useCallback((text: string) => {
    Speech.stop();
    Speech.speak(text, { language: 'de-DE' });
  }, []);
  return { supported: false, listening: false, error: null, speak };
}
