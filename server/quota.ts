/** Tag in Deutschland, z. B. „2026-12-22“ (das schwedische Format schreibt ihn genau so). */
export function berlinDay(now: Date): string {
  return new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Berlin' }).format(now);
}

const KEEP_MS = 3 * 24 * 60 * 60 * 1000;
const ATTEMPTS = 30;

/**
 * Bucht einen Scan, solange das Tageslimit nicht erreicht ist (true = darf scannen).
 * Gespeichert wird nur eine Zahl pro Tag. Die Prüfung auf den gelesenen Stand sorgt dafür,
 * dass gleichzeitige Anfragen das Limit nicht überlisten.
 */
export async function reserveScan(kv: Deno.Kv, dailyLimit: number, now = new Date()): Promise<boolean> {
  const key = ['scans', berlinDay(now)];
  for (let i = 0; i < ATTEMPTS; i++) {
    const entry = await kv.get<number>(key);
    const used = entry.value ?? 0;
    if (!(used < dailyLimit)) return false;
    const { ok } = await kv.atomic().check(entry).set(key, used + 1, { expireIn: KEEP_MS }).commit();
    if (ok) return true;
    await new Promise((resolve) => setTimeout(resolve, Math.random() * 20 * (i + 1)));
  }
  throw new Error('Tageszähler überlastet');
}

/** Tageslimit aus der Einstellung. Unsinn darf den Schutz nicht abschalten. */
export function parseLimit(value: string | undefined, fallback = 30): number {
  if (value === undefined || !/^\d{1,4}$/.test(value)) return fallback;
  return Number(value);
}
