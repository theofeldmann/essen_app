export type VoiceCommand = 'next' | 'back' | 'timer' | 'read' | 'ingredients' | 'stop';

const RULES: [VoiceCommand, RegExp][] = [
  ['stop', /\b(stopp|stop|halt|ruhe)\b/],
  ['back', /\b(zurück|zuruck|vorherige[rn]?|davor)\b/],
  ['next', /\b(weiter|nächste[rn]?|naechste[rn]?|fertig|okay weiter)\b/],
  ['timer', /\b(timer|wecker|stoppuhr)\b/],
  ['read', /\b(vorlesen|lies|lesen|nochmal|noch mal|wiederhole[n]?)\b/],
  ['ingredients', /\b(zutaten|was brauche ich)\b/],
];

/**
 * Erkennt einen festen Befehl im zuletzt gesprochenen Satz.
 * Es zählt nur das letzte erkannte Wort, damit „weiter … zurück“ nicht doppelt schaltet.
 */
export function parseCommand(transcript: string): VoiceCommand | null {
  const text = transcript.toLowerCase().trim();
  if (!text) return null;
  let best: { cmd: VoiceCommand; pos: number } | null = null;
  for (const [cmd, re] of RULES) {
    const global = new RegExp(re.source, 'g');
    let m: RegExpExecArray | null;
    while ((m = global.exec(text)) !== null) {
      if (!best || m.index > best.pos) best = { cmd, pos: m.index };
    }
  }
  return best?.cmd ?? null;
}
