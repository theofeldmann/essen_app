// Mini-Server für den Rezept-Scan (Supabase Edge Function, verify_jwt = false:
// die Anmeldung ist der eigene Zugangscode, geprüft in handler.ts).
//
// Geheimnisse (nur im Supabase-Dashboard eintragen, nie im Code):
//   ANTHROPIC_API_KEY   Schlüssel aus der Claude Console
//   SCAN_ACCESS_CODE    selbst ausgedachter Code, mindestens 16 Zeichen
// Freiwillig: SCAN_DAILY_LIMIT (Standard 30), SCAN_MODEL, SCAN_ALLOWED_ORIGINS (mit Komma getrennt)
import Anthropic from 'npm:@anthropic-ai/sdk@1.23.0';
import { createClient } from 'npm:@supabase/supabase-js@2.120.1';

import { createHandler, ScanError, type ScanInput } from './handler.ts';
import { OUTPUT_SCHEMA, SYSTEM_PROMPT } from './recipe.ts';

const env = (name: string) => Deno.env.get(name)?.trim() || undefined;

const apiKey = env('ANTHROPIC_API_KEY');
const model = env('SCAN_MODEL') ?? 'claude-haiku-5-5';
const dailyLimit = Number(env('SCAN_DAILY_LIMIT') ?? 30);
const allowedOrigins = (env('SCAN_ALLOWED_ORIGINS') ?? 'https://theofeldmann.github.io').split(',').map((o) =>
  o.trim()
);

function databaseKey(): string | undefined {
  try {
    const key = JSON.parse(env('SUPABASE_SECRET_KEYS') ?? '{}').default;
    if (typeof key === 'string') return key;
  } catch {
    // alter Schlüssel als Ersatz
  }
  return env('SUPABASE_SERVICE_ROLE_KEY');
}

const url = env('SUPABASE_URL');
const key = databaseKey();
const database = url && key
  ? createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } })
  : null;
// Ohne Wiederholung, damit ein gebuchter Scan höchstens einen bezahlten Aufruf auslöst.
// 120 s: unter dem Zeitlimit der Edge Function (150 s) und dem der App (140 s).
const claude = apiKey ? new Anthropic({ apiKey, maxRetries: 0, timeout: 120_000 }) : null;

async function reserve(): Promise<boolean> {
  const { data, error } = await database!.rpc('reserve_scan', { daily_limit: dailyLimit });
  // Ohne funktionierenden Zähler lieber gar nicht scannen
  if (error) {
    console.error(`Tageszähler nicht erreichbar: ${error.code}`);
    throw new ScanError('failed');
  }
  return data === true;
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

Deno.serve(
  createHandler({
    allowedOrigins,
    accessCode: env('SCAN_ACCESS_CODE'),
    configured: !!claude && !!database,
    reserve,
    read,
    log: (m) => console.error(m),
  }),
);
