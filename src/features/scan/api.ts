import { getStore } from '@/lib/storage';

import type { ScanErrorCode } from '../../../server/handler';
import { SCAN_LIMITS, type ScanResult } from '../../../server/recipe';

const CODE_KEY = 'schritt.scanCode.v1';
const TIMEOUT_MS = 140_000;

export function getAccessCode(): string {
  return getStore().get(CODE_KEY) ?? '';
}
export function setAccessCode(code: string): void {
  getStore().set(CODE_KEY, code);
}
export function clearAccessCode(): void {
  getStore().remove(CODE_KEY);
}

export type ScanFailure = ScanErrorCode | 'offline' | 'unreachable' | 'cancelled';

const MESSAGES: Record<ScanFailure, string> = {
  bad_code: 'Der Zugangscode stimmt nicht. Bitte gib ihn noch einmal ein.',
  too_many_tries: 'Zu viele falsche Versuche. Bitte warte zehn Minuten.',
  bad_input: 'Mit diesen Fotos konnte der Scan nichts anfangen. Bitte wähle andere Fotos.',
  too_large: 'Das ist zu viel auf einmal. Nimm weniger Fotos oder kürzeren Text.',
  daily_limit: 'Das Tageslimit für Scans ist erreicht. Morgen geht es weiter.',
  unreadable: 'Darauf war kein Rezept zu erkennen. Fotografiere es möglichst gerade, hell und scharf.',
  too_long: 'Das Rezept ist zu lang für einen Scan. Teile es auf zwei Scans auf.',
  key_invalid: 'Der Claude-Schlüssel auf dem Server ist ungültig oder abgelaufen.',
  no_credit: 'Das Guthaben bei Claude ist aufgebraucht. Lade es in der Claude Console auf.',
  busy: 'Claude ist gerade überlastet. Bitte versuch es gleich noch einmal.',
  not_configured: 'Der Scan-Server ist noch nicht fertig eingerichtet.',
  forbidden_origin: 'Der Scan ist nur auf der veröffentlichten Webseite erlaubt.',
  method: 'Beim Scannen ist etwas schiefgegangen. Bitte versuch es noch einmal.',
  failed: 'Beim Scannen ist etwas schiefgegangen. Bitte versuch es noch einmal.',
  offline: 'Du bist offline. Zum Scannen brauchst du Internet.',
  unreachable: 'Der Scan-Server antwortet nicht. Bitte versuch es gleich noch einmal.',
  timeout: 'Das hat zu lange gedauert. Nimm weniger Fotos auf einmal oder versuch es später noch einmal.',
  cancelled: 'Abgebrochen.',
};

export class ScanFailed extends Error {
  reason: ScanFailure;
  constructor(reason: ScanFailure) {
    super(MESSAGES[reason]);
    this.reason = reason;
  }
}

/** Schickt Fotos (Base64) und Text an den Mini-Server. Wirft ScanFailed. */
export async function requestScan(
  url: string,
  code: string,
  input: { images: string[]; text: string },
  signal?: AbortSignal,
): Promise<ScanResult> {
  const controller = new AbortController();
  const cancel = () => controller.abort();
  signal?.addEventListener('abort', cancel);
  const timer = setTimeout(cancel, TIMEOUT_MS);
  try {
    if (signal?.aborted) throw new ScanFailed('cancelled');
    const payload = JSON.stringify(input);
    // Vorher prüfen: Eine Absage von Vercel selbst käme hier nur als „Server antwortet nicht“ an
    if (new Blob([payload]).size > SCAN_LIMITS.bodyBytes) throw new ScanFailed('too_large');
    const res = await fetch(url, {
      method: 'POST',
      // Kopfzeilen vertragen keine Umlaute
      headers: { 'Content-Type': 'application/json', 'X-Access-Code': encodeURIComponent(code.trim()) },
      body: payload,
      signal: controller.signal,
    });
    const body = (await res.json().catch(() => {
      if (controller.signal.aborted) throw new ScanFailed(signal?.aborted ? 'cancelled' : 'timeout');
      return null;
    })) as { recipe?: ScanResult; error?: string } | null;
    if (res.ok && body?.recipe) return body.recipe;
    const known = body?.error && Object.hasOwn(MESSAGES, body.error) ? (body.error as ScanFailure) : null;
    throw new ScanFailed(known ?? (res.ok ? 'failed' : 'unreachable'));
  } catch (e) {
    if (e instanceof ScanFailed) throw e;
    if (signal?.aborted) throw new ScanFailed('cancelled');
    if (controller.signal.aborted) throw new ScanFailed('timeout');
    const online = (globalThis as { navigator?: { onLine?: boolean } }).navigator?.onLine;
    throw new ScanFailed(online === false ? 'offline' : 'unreachable');
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', cancel);
  }
}
