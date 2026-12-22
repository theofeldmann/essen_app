// Mini-Server für den Rezept-Scan, läuft bei Deno Deploy (Einrichtung: README.md).
//
// Geheimnisse (nur bei Deno Deploy eintragen, nie im Code):
//   ANTHROPIC_API_KEY   Schlüssel aus der Claude Console
//   SCAN_ACCESS_CODE    selbst ausgedachter Code, mindestens 16 Zeichen
// Freiwillig: SCAN_DAILY_LIMIT (Standard 30), SCAN_MODEL, SCAN_ALLOWED_ORIGINS (mit Komma getrennt)
// Nur zum Testen auf dem eigenen Rechner: SCAN_LOCAL_KV=1 erlaubt einen lokalen Zähler
import Anthropic from '@anthropic-ai/sdk';

import { createHandler, MIN_CODE_LENGTH, ScanError, type ScanInput } from './handler.ts';
import { isSharedKv, parseLimit, reserveScan, within } from './quota.ts';
import { OUTPUT_SCHEMA, SYSTEM_PROMPT } from './recipe.ts';

const env = (name: string) => Deno.env.get(name)?.trim() || undefined;

const apiKey = env('ANTHROPIC_API_KEY');
const model = env('SCAN_MODEL') ?? 'claude-haiku-5-5';
const dailyLimit = parseLimit(env('SCAN_DAILY_LIMIT'));
const allowedOrigins = (env('SCAN_ALLOWED_ORIGINS') ?? 'https://theofeldmann.github.io').split(',').map((o) =>
  o.trim()
);

// Ohne Wiederholung, damit ein gebuchter Scan höchstens einen bezahlten Aufruf auslöst.
// 120 s: unter dem Zeitlimit der App (140 s).
const claude = apiKey ? new Anthropic({ apiKey, maxRetries: 0, timeout: 120_000 }) : null;

const counterReady = isSharedKv(env('DENO_KV_DEFAULT_PATH'), env('DENO_KV_PATH_PREFIX')) ||
  (env('SCAN_LOCAL_KV') === '1' && !env('DENO_DEPLOY'));
let database: Promise<Deno.Kv> | undefined;

// Ohne funktionierenden Zähler lieber gar nicht scannen: Jeder Fehler hier bricht den Scan ab.
async function reserve(): Promise<boolean> {
  try {
    const kv = await within(10_000, database ??= Deno.openKv());
    return await within(10_000, reserveScan(kv, dailyLimit));
  } catch (e) {
    // Alte Verbindung freigeben, damit keine verspätete Buchung mehr ankommt
    database?.then((kv) => kv.close()).catch(() => {});
    database = undefined;
    console.error(`Tageszähler nicht erreichbar: ${e instanceof Error ? e.name : 'unbekannt'}`);
    throw new ScanError('failed');
  }
}

function instruction({ images, text }: ScanInput): string {
  const lines = ['Lies dieses Rezept aus.'];
  if (images.length > 1) lines.push('Die Fotos sind die Seiten eines einzigen Rezepts, in dieser Reihenfolge.');
  if (text) lines.push(`Eingefügter Text:\n<rezepttext>\n${text}\n</rezepttext>`);
  return lines.join('\n');
}

async function read(input: ScanInput, signal: AbortSignal): Promise<unknown> {
  let message: Anthropic.Message;
  try {
    message = await claude!.messages.create(
      {
        model,
        max_tokens: 12_000,
        system: SYSTEM_PROMPT,
        output_config: { effort: 'low', format: { type: 'json_schema', schema: OUTPUT_SCHEMA } },
        messages: [
          {
            role: 'user',
            content: [
              ...input.images.map(({ type, data }) => ({
                type: 'image' as const,
                source: { type: 'base64' as const, media_type: type, data },
              })),
              { type: 'text' as const, text: instruction(input) },
            ],
          },
        ],
      },
      { signal },
    );
  } catch (e) {
    throw new ScanError(errorCode(e));
  }
  console.log(`Scan: ${message.stop_reason}, ${message.usage.input_tokens} rein, ${message.usage.output_tokens} raus`);
  if (message.stop_reason === 'max_tokens') throw new ScanError('too_long');
  if (message.stop_reason === 'refusal') throw new ScanError('unreadable');
  if (message.stop_reason !== 'end_turn') throw new ScanError('failed');
  const answer = message.content.findLast((block) => block.type === 'text');
  try {
    return JSON.parse(answer?.text ?? '');
  } catch {
    throw new ScanError('failed');
  }
}

function errorCode(e: unknown) {
  if (e instanceof Anthropic.APIUserAbortError) return 'failed'; // App hat abgebrochen, niemand liest die Antwort
  if (e instanceof Anthropic.APIConnectionTimeoutError) return 'timeout';
  if (e instanceof Anthropic.APIConnectionError) return 'busy';
  if (!(e instanceof Anthropic.APIError)) return 'failed';
  console.error(`Claude API: ${e.status} ${e.type ?? ''}`);
  if (e.status === 401 || e.status === 403) return 'key_invalid';
  if (e.status === 402 || e.type === 'billing_error' || /credit balance/i.test(e.message)) return 'no_credit';
  if (e.status === 429 || (e.status ?? 0) >= 500) return 'busy';
  return 'failed';
}

// Hilft beim Einrichten: sagt im Protokoll, was fehlt, aber nie die Werte
if (!claude) console.error('Es fehlt: ANTHROPIC_API_KEY');
if ((env('SCAN_ACCESS_CODE') ?? '').length < MIN_CODE_LENGTH) console.error(`Es fehlt: SCAN_ACCESS_CODE mit mindestens ${MIN_CODE_LENGTH} Zeichen`);
if (!counterReady) console.error('Es fehlt: eine zugewiesene Deno-KV-Datenbank');

Deno.serve(
  createHandler({
    allowedOrigins,
    accessCode: env('SCAN_ACCESS_CODE'),
    configured: !!claude && counterReady,
    reserve,
    read,
    log: (m) => console.error(m),
  }),
);
