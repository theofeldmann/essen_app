/** Tageszähler des Rezept-Scans, ohne Abhängigkeit vom Speicher (Anbindung: blob.ts). */

/** Tag in Deutschland, z. B. „2026-12-22“ (das schwedische Format schreibt ihn genau so). */
export function berlinDay(now: Date): string {
  return new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Berlin' }).format(now);
}

export type CounterStore = {
  /** Aktueller Inhalt samt Versionskennung; null = es gibt noch keinen. */
  read: (signal: AbortSignal) => Promise<{ text: string; version: string } | null>;
  /** Schreibt nur, wenn seit version niemand geschrieben hat (null = noch nichts da). false = jemand war schneller. */
  write: (text: string, version: string | null, signal: AbortSignal) => Promise<boolean>;
};

const ATTEMPTS = 20;

/**
 * Bucht einen Scan, solange das Tageslimit nicht erreicht ist (true = darf scannen).
 * Gespeichert wird nur eine Zeile, z. B. „2026-12-22 7“. Weil nur auf den gelesenen Stand
 * geschrieben wird, können gleichzeitige Anfragen das Limit nicht überlisten.
 */
export async function reserveScan(
  store: CounterStore,
  dailyLimit: number,
  signal: AbortSignal,
  now = new Date(),
): Promise<boolean> {
  const today = berlinDay(now);
  for (let i = 0; i < ATTEMPTS && !signal.aborted; i++) {
    const entry = await store.read(signal);
    // Unlesbarer Stand: lieber nicht scannen, als bei null anzufangen
    const seen = entry && /^(\d{4}-\d{2}-\d{2}) (\d{1,6})$/.exec(entry.text);
    if (entry && !seen) throw new Error('Tageszähler unlesbar');
    // Um Mitternacht kann eine andere Instanz schon beim nächsten Tag sein: nie zurückspringen
    const current = seen && seen[1] >= today ? { day: seen[1], used: Number(seen[2]) } : { day: today, used: 0 };
    if (current.used >= dailyLimit) return false;
    if (await store.write(`${current.day} ${current.used + 1}`, entry?.version ?? null, signal)) return true;
    await new Promise((resolve) => setTimeout(resolve, Math.random() * 20 * (i + 1)));
  }
  throw new Error('Tageszähler überlastet');
}

/** Mehr passt nicht sicher in die 2.000 kostenlosen Schreibvorgänge im Monat. */
export const MAX_DAILY_LIMIT = 50;

/** Tageslimit aus der Einstellung. Unsinn darf den Schutz nicht abschalten. */
export function parseLimit(value: string | undefined, fallback = 30): number {
  if (value === undefined || !/^\d{1,4}$/.test(value)) return fallback;
  return Math.min(Number(value), MAX_DAILY_LIMIT);
}

/** Wartet höchstens ms auf das Ergebnis und bricht die Arbeit dann über signal ab. */
export async function within<T>(ms: number, work: (signal: AbortSignal) => Promise<T>): Promise<T> {
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      reject(new Error('Zeit abgelaufen'));
      controller.abort();
    }, ms);
  });
  try {
    return await Promise.race([work(controller.signal), late]);
  } finally {
    clearTimeout(timer);
  }
}
