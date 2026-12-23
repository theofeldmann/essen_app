/**
 * Ablauf des Rezept-Scans ohne Abhängigkeit von Anbieter oder SDK, damit er sich testen lässt.
 * Reihenfolge: Herkunft → Einrichtung → Zugangscode → Eingabe → Tageslimit → Claude → Prüfung.
 * Es wird nichts gespeichert und nichts vom Inhalt protokolliert.
 */
import { sanitizeScan, SCAN_LIMITS, type ScanResult } from './recipe.ts';

export type ScanErrorCode =
  | 'forbidden_origin'
  | 'method'
  | 'not_configured'
  | 'bad_code'
  | 'too_many_tries'
  | 'bad_input'
  | 'too_large'
  | 'daily_limit'
  | 'unreadable'
  | 'too_long'
  | 'key_invalid'
  | 'no_credit'
  | 'busy'
  | 'timeout'
  | 'failed';

const STATUS: Record<ScanErrorCode, number> = {
  forbidden_origin: 403,
  method: 405,
  not_configured: 503,
  bad_code: 401,
  too_many_tries: 429,
  bad_input: 400,
  too_large: 413,
  daily_limit: 429,
  unreadable: 422,
  too_long: 422,
  key_invalid: 502,
  no_credit: 502,
  busy: 503,
  timeout: 504,
  failed: 502,
};

export class ScanError extends Error {
  code: ScanErrorCode;
  constructor(code: ScanErrorCode) {
    super(code);
    this.code = code;
  }
}

export type ImageType = 'image/jpeg' | 'image/png' | 'image/webp';
export type ScanInput = { images: { type: ImageType; data: string }[]; text: string };

export type ScanDeps = {
  allowedOrigins: string[];
  /** Mindestens MIN_CODE_LENGTH Zeichen, sonst bleibt der Scan aus. */
  accessCode: string | undefined;
  /** Alle übrigen Geheimnisse vorhanden? */
  configured: boolean;
  /** Bucht einen Scan; false = Tageslimit erreicht. */
  reserve: () => Promise<boolean>;
  /** Fragt Claude; wirft ScanError. signal: Die App hat abgebrochen. */
  read: (input: ScanInput, signal: AbortSignal) => Promise<unknown>;
  now?: () => number;
  /** Abstand der Lebenszeichen, während Claude liest. */
  aliveMs?: number;
  log?: (message: string) => void;
};

export const MIN_CODE_LENGTH = 16;
const MAX_TRIES = 10;
const TRY_WINDOW_MS = 10 * 60 * 1000;

async function sameSecret(a: string, b: string): Promise<boolean> {
  const digest = async (s: string) => new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)));
  const [x, y] = [await digest(a), await digest(b)];
  let diff = 0;
  for (let i = 0; i < x.length; i++) diff |= x[i] ^ y[i];
  return diff === 0;
}

function decodeHeader(value: string | null): string {
  try {
    return decodeURIComponent(value ?? '').trim();
  } catch {
    return '';
  }
}

/** Liest den Body und bricht ab, sobald er zu groß wird (auch bei falscher Content-Length). */
async function readBody(req: Request): Promise<string> {
  if (Number(req.headers.get('content-length') ?? 0) > SCAN_LIMITS.bodyBytes) throw new ScanError('too_large');
  if (!req.body) throw new ScanError('bad_input');
  const reader = req.body.getReader();
  const decoder = new TextDecoder();
  let size = 0;
  let out = '';
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return out + decoder.decode();
    size += value.byteLength;
    if (size > SCAN_LIMITS.bodyBytes) {
      await reader.cancel();
      throw new ScanError('too_large');
    }
    out += decoder.decode(value, { stream: true });
  }
}

/** Bildtyp aus den ersten Bytes, nicht aus der Angabe des Absenders. */
function sniff(base64: string): ImageType | null {
  if (base64.startsWith('/9j/')) return 'image/jpeg';
  if (base64.startsWith('iVBORw0KGgo')) return 'image/png';
  if (base64.startsWith('UklGR')) {
    return atob(base64.slice(0, 16)).slice(8, 12) === 'WEBP' ? 'image/webp' : null;
  }
  return null;
}

export function parseInput(body: string): ScanInput {
  let json: unknown;
  try {
    json = JSON.parse(body);
  } catch {
    throw new ScanError('bad_input');
  }
  if (typeof json !== 'object' || json === null) throw new ScanError('bad_input');
  const { images = [], text = '' } = json as { images?: unknown; text?: unknown };
  if (!Array.isArray(images) || typeof text !== 'string') throw new ScanError('bad_input');
  if (images.length > SCAN_LIMITS.images || text.length > SCAN_LIMITS.textChars) throw new ScanError('too_large');

  const parsed = images.map((data) => {
    if (typeof data !== 'string') throw new ScanError('bad_input');
    if (data.length > SCAN_LIMITS.imageChars) throw new ScanError('too_large');
    const type = data.length >= 16 && data.length % 4 === 0 && /^[A-Za-z0-9+/]+={0,2}$/.test(data) ? sniff(data) : null;
    if (!type) throw new ScanError('bad_input');
    return { type, data };
  });
  if (parsed.length === 0 && !text.trim()) throw new ScanError('bad_input');
  return { images: parsed, text: text.trim() };
}

export function createHandler(deps: ScanDeps): (req: Request) => Promise<Response> {
  const now = deps.now ?? Date.now;
  const log = deps.log ?? (() => {});
  // Bremst Code-Raten pro Adresse. Nur im Speicher dieser Instanz; den eigentlichen Schutz
  // gibt die Mindestlänge des Codes.
  const tries = new Map<string, { count: number; until: number }>();

  const checkCode = async (req: Request) => {
    const ip = (req.headers.get('x-forwarded-for') ?? '').split(',')[0].trim() || 'unbekannt';
    const seen = tries.get(ip);
    const active = seen && seen.until > now() ? seen : undefined;
    if (active && active.count >= MAX_TRIES) throw new ScanError('too_many_tries');
    // Vor dem ersten await zählen, sonst rutschen gleichzeitige Versuche durch
    if (tries.size > 1000) tries.clear();
    tries.set(ip, { count: (active?.count ?? 0) + 1, until: active?.until ?? now() + TRY_WINDOW_MS });
    if (await sameSecret(decodeHeader(req.headers.get('x-access-code')), deps.accessCode ?? '')) {
      tries.delete(ip);
      return;
    }
    throw new ScanError('bad_code');
  };

  const prepare = async (req: Request): Promise<ScanInput> => {
    if (req.method !== 'POST') throw new ScanError('method');
    if (!deps.configured || (deps.accessCode ?? '').length < MIN_CODE_LENGTH) throw new ScanError('not_configured');
    await checkCode(req);
    const input = parseInput(await readBody(req));
    if (!(await deps.reserve())) throw new ScanError('daily_limit');
    return input;
  };

  const errorCode = (e: unknown): ScanErrorCode => {
    if (e instanceof ScanError) return e.code;
    log(`unerwarteter Fehler: ${e instanceof Error ? e.name : 'unbekannt'}`);
    return 'failed';
  };

  const scan = async (input: ScanInput, signal: AbortSignal): Promise<{ recipe: ScanResult } | { error: ScanErrorCode }> => {
    try {
      const recipe = sanitizeScan(await deps.read(input, signal));
      return recipe ? { recipe } : { error: 'unreadable' };
    } catch (e) {
      return { error: errorCode(e) };
    }
  };

  /**
   * Eine Verbindung, auf der lange nichts kommt, kann unterwegs gekappt werden. Deshalb gehen bis zum
   * Ergebnis Leerzeichen raus, die JSON.parse überliest. Der Status steht dann schon auf 200,
   * Fehler von Claude stehen darum nur im Inhalt ({ error }).
   */
  const answer = (input: ScanInput, reqSignal: AbortSignal): ReadableStream<Uint8Array> => {
    const encoder = new TextEncoder();
    const gone = new AbortController();
    let timer: ReturnType<typeof setInterval> | undefined;
    return new ReadableStream<Uint8Array>({
      async start(controller) {
        controller.enqueue(encoder.encode(' '));
        timer = setInterval(() => controller.enqueue(encoder.encode(' ')), deps.aliveMs ?? 3000);
        const result = await scan(input, AbortSignal.any([gone.signal, reqSignal]));
        clearInterval(timer);
        if (gone.signal.aborted) return;
        controller.enqueue(encoder.encode(JSON.stringify(result)));
        controller.close();
      },
      cancel() {
        clearInterval(timer);
        gone.abort();
      },
    });
  };

  return async (req) => {
    const origin = req.headers.get('origin') ?? '';
    const headers: Record<string, string> = {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      Vary: 'Origin',
    };
    const fail = (code: ScanErrorCode) =>
      new Response(JSON.stringify({ error: code }), { status: STATUS[code], headers });

    if (!deps.allowedOrigins.includes(origin)) return fail('forbidden_origin');
    headers['Access-Control-Allow-Origin'] = origin;
    if (req.method === 'OPTIONS') {
      return new Response(null, {
        status: 204,
        headers: {
          ...headers,
          'Access-Control-Allow-Methods': 'POST',
          'Access-Control-Allow-Headers': 'content-type, x-access-code',
          'Access-Control-Max-Age': '3600',
        },
      });
    }
    try {
      return new Response(answer(await prepare(req), req.signal), { status: 200, headers });
    } catch (e) {
      return fail(errorCode(e));
    }
  };
}
