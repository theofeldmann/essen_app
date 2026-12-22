import * as Speech from 'expo-speech';
import { useCallback, useEffect, useRef, useState } from 'react';

import { parseCommand, type VoiceCommand } from './commands';
import type { VoiceControl } from './use-voice-control';

/** Minimal-Typen der Web Speech API (nicht in allen TS-DOM-Versionen enthalten). */
type RecognitionResultEvent = { resultIndex: number; results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> };
type RecognitionErrorEvent = { error: string };
type Recognition = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((e: RecognitionResultEvent) => void) | null;
  onend: (() => void) | null;
  onerror: ((e: RecognitionErrorEvent) => void) | null;
  start: () => void;
  abort: () => void;
};
type RecognitionCtor = new () => Recognition;

function getRecognitionCtor(): RecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as { SpeechRecognition?: RecognitionCtor; webkitSpeechRecognition?: RecognitionCtor };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

const ERRORS: Record<string, string> = {
  'not-allowed': 'Mikrofon nicht erlaubt. Bitte in den Browser-Einstellungen freigeben.',
  'service-not-allowed': 'Spracherkennung ist in diesem Browser gesperrt.',
  'audio-capture': 'Kein Mikrofon gefunden.',
  network: 'Spracherkennung braucht gerade eine Internetverbindung.',
};

/**
 * Hört im Kochmodus auf feste Befehle („weiter“, „zurück“, „Timer“, „vorlesen“, „Zutaten“).
 * Während des Vorlesens ist die Erkennung pausiert, damit die App sich nicht selbst hört.
 */
export function useVoiceControl({
  enabled,
  onCommand,
}: {
  enabled: boolean;
  onCommand: (cmd: VoiceCommand, speak: (text: string) => void) => void;
}): VoiceControl {
  const [supported] = useState(() => getRecognitionCtor() !== null);
  const [listening, setListening] = useState(false);
  // Fehler gehören zu einer Erkennungs-Sitzung; eine neue Sitzung startet ohne Fehler
  const [errorFor, setErrorFor] = useState<{ rec: Recognition; text: string | null } | null>(null);
  const [currentRec, setCurrentRec] = useState<Recognition | null>(null);
  const recRef = useRef<Recognition | null>(null);
  const speakingRef = useRef(false);
  const enabledRef = useRef(enabled);
  const onCommandRef = useRef(onCommand);
  const speakRef = useRef<(text: string) => void>(() => {});
  const fatalRef = useRef(false);

  useEffect(() => {
    onCommandRef.current = onCommand;
  }, [onCommand]);

  const startRecognition = useCallback(() => {
    const rec = recRef.current;
    if (!rec || speakingRef.current || !enabledRef.current || fatalRef.current) return;
    try {
      rec.start();
      setListening(true);
    } catch {
      // läuft schon
    }
  }, []);

  useEffect(() => {
    enabledRef.current = enabled;
    const Ctor = getRecognitionCtor();
    if (!enabled || !Ctor) return;
    fatalRef.current = false;
    const rec = new Ctor();
    rec.lang = 'de-DE';
    rec.continuous = true;
    rec.interimResults = false;
    rec.onresult = (e) => {
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const result = e.results[i];
        if (!result.isFinal) continue;
        const cmd = parseCommand(result[0]?.transcript ?? '');
        if (cmd) onCommandRef.current(cmd, speakRef.current);
      }
    };
    let retryDelay = 250;
    rec.onerror = (e) => {
      if (e.error === 'no-speech' || e.error === 'aborted') return;
      // ohne Netz nicht im Viertelsekundentakt neu versuchen
      if (e.error === 'network') retryDelay = 5000;
      setErrorFor({ rec, text: ERRORS[e.error] ?? null });
      if (ERRORS[e.error]) fatalRef.current = e.error !== 'network';
    };
    rec.onresult = ((orig) => (e: RecognitionResultEvent) => {
      retryDelay = 250;
      orig?.(e);
    })(rec.onresult);
    rec.onend = () => {
      setListening(false);
      // Browser beenden die Erkennung nach Stille: neu starten, solange aktiv
      if (recRef.current === rec) setTimeout(startRecognition, retryDelay);
      // nur diese eine Pause verlängern; ein erneuter Netzfehler setzt sie wieder
      retryDelay = 250;
    };
    recRef.current = rec;
    const startTimer = setTimeout(() => {
      setCurrentRec(rec);
      startRecognition();
    }, 0);
    return () => {
      clearTimeout(startTimer);
      recRef.current = null;
      rec.onend = null;
      rec.abort();
    };
  }, [enabled, startRecognition]);

  useEffect(() => () => void Speech.stop(), []);

  const speak = useCallback(
    (text: string) => {
      speakingRef.current = true;
      recRef.current?.abort();
      const resume = () => {
        speakingRef.current = false;
        setTimeout(startRecognition, 300);
      };
      Speech.stop();
      Speech.speak(text, { language: 'de-DE', onDone: resume, onStopped: resume, onError: resume });
    },
    [startRecognition],
  );
  useEffect(() => {
    speakRef.current = speak;
  }, [speak]);

  const error = errorFor && errorFor.rec === currentRec ? errorFor.text : null;
  return { supported, listening: enabled && listening, error: enabled ? error : null, speak };
}
