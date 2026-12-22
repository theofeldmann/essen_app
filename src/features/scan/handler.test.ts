/** @jest-environment node */
import { createHandler, ScanError, type ScanDeps } from '../../../server/handler';
import { SCAN_LIMITS } from '../../../server/recipe';
import { pancakes } from './scan-fixture';

const ORIGIN = 'https://theofeldmann.github.io';
const CODE = 'grüne-gurken-kochen-gut';
const JPEG = '/9j/4AAQSkZJRgABAQAAAQ==';

const request = (body: unknown) =>
  new Request('https://scan.example/', {
    method: 'POST',
    headers: { origin: ORIGIN, 'x-access-code': encodeURIComponent(CODE) },
    body: JSON.stringify(body),
  });

function setup(over: Partial<ScanDeps> = {}) {
  const deps = {
    allowedOrigins: [ORIGIN],
    accessCode: CODE,
    configured: true,
    reserve: jest.fn(async () => true),
    read: jest.fn(async (): Promise<unknown> => pancakes),
    ...over,
  };
  const handle = createHandler(deps);
  const send = async (body: unknown, { code = CODE, origin = ORIGIN, method = 'POST', ip = '1.2.3.4' } = {}) => {
    const res = await handle(
      new Request('https://scan.example/', {
        method,
        headers: { origin, 'x-access-code': encodeURIComponent(code), 'x-forwarded-for': ip },
        body: method === 'POST' ? (typeof body === 'string' ? body : JSON.stringify(body)) : undefined,
      }),
    );
    return { status: res.status, headers: res.headers, json: res.status === 204 ? null : await res.json() };
  };
  return { ...deps, send };
}

it('liefert ein geprüftes Rezept', async () => {
  const s = setup();
  const res = await s.send({ images: [JPEG], text: ' Hallo ' });
  expect(res.status).toBe(200);
  expect(res.json.recipe.title).toBe('Pfannkuchen');
  expect(res.headers.get('access-control-allow-origin')).toBe(ORIGIN);
  expect(res.headers.get('cache-control')).toBe('no-store');
  expect(s.read).toHaveBeenCalledWith({ images: [{ type: 'image/jpeg', data: JPEG }], text: 'Hallo' }, expect.any(AbortSignal));
});

it('beantwortet die Voranfrage des Browsers nur für die eigene Seite', async () => {
  const s = setup();
  const ok = await s.send(null, { method: 'OPTIONS' });
  expect(ok.status).toBe(204);
  expect(ok.headers.get('access-control-allow-headers')).toContain('x-access-code');
  const no = await s.send(null, { method: 'OPTIONS', origin: 'https://evil.example' });
  expect(no.status).toBe(403);
  expect(no.headers.get('access-control-allow-origin')).toBeNull();
});

it('fragt Claude nie ohne richtigen Code, freies Limit und gültige Eingabe', async () => {
  const cases: [ReturnType<typeof setup>, unknown, object, number, string][] = [
    [setup(), { text: 'x' }, { code: 'falsch' }, 401, 'bad_code'],
    [setup(), { text: 'x' }, { code: '' }, 401, 'bad_code'],
    [setup(), { text: 'x' }, { method: 'GET' }, 405, 'method'],
    [setup({ accessCode: undefined }), { text: 'x' }, { code: '' }, 503, 'not_configured'],
    [setup({ accessCode: 'zu-kurz' }), { text: 'x' }, { code: 'zu-kurz' }, 503, 'not_configured'],
    [setup({ configured: false }), { text: 'x' }, {}, 503, 'not_configured'],
    [setup({ reserve: jest.fn(async () => false) }), { text: 'x' }, {}, 429, 'daily_limit'],
    [setup(), 'kein json', {}, 400, 'bad_input'],
    [setup(), null, {}, 400, 'bad_input'],
    [setup(), {}, {}, 400, 'bad_input'],
    [setup(), { images: 'x' }, {}, 400, 'bad_input'],
    [setup(), { images: ['PHN2Zz48L3N2Zz4gICAg'] }, {}, 400, 'bad_input'],
    [setup(), { images: [JPEG + '"}'] }, {}, 400, 'bad_input'],
    [setup(), { images: Array(5).fill(JPEG) }, {}, 413, 'too_large'],
    [setup(), { text: 'x'.repeat(SCAN_LIMITS.textChars + 1) }, {}, 413, 'too_large'],
    [setup(), 'x'.repeat(SCAN_LIMITS.bodyBytes + 1), {}, 413, 'too_large'],
  ];
  for (const [s, body, opts, status, error] of cases) {
    const res = await s.send(body, opts);
    expect([res.status, res.json]).toEqual([status, { error }]);
    expect(s.read).not.toHaveBeenCalled();
  }
});

it('zählt ungültige Anfragen nicht aufs Tageslimit', async () => {
  const s = setup();
  await s.send({ text: 'x' }, { code: 'falsch' });
  await s.send({});
  expect(s.reserve).not.toHaveBeenCalled();
});

it('sperrt nach zehn falschen Codes für zehn Minuten, aber nur diese Adresse', async () => {
  let time = 0;
  const s = setup({ now: () => time });
  for (let i = 0; i < 10; i++) expect((await s.send({}, { code: `nein${i}` })).status).toBe(401);
  expect((await s.send({ text: 'x' })).json).toEqual({ error: 'too_many_tries' });
  expect((await s.send({ text: 'x' }, { ip: '9.9.9.9' })).status).toBe(200);
  time = 10 * 60 * 1000 + 1;
  expect((await s.send({ text: 'x' })).status).toBe(200);
});

it('lässt auch gleichzeitig höchstens zehn falsche Codes prüfen', async () => {
  const s = setup();
  const all = await Promise.all(Array.from({ length: 100 }, (_, i) => s.send({}, { code: `nein${i}` })));
  expect(all.filter((r) => r.json.error === 'bad_code')).toHaveLength(10);
  expect((await s.send({ text: 'x' })).json).toEqual({ error: 'too_many_tries' });
});

it('gibt Fehler verständlich weiter und verrät keine Einzelheiten', async () => {
  const log = jest.fn();
  expect((await setup({ read: async () => ({ lesbar: false }) }).send({ text: 'x' })).json).toEqual({ error: 'unreadable' });
  expect((await setup({ read: async () => { throw new ScanError('no_credit'); } }).send({ text: 'x' })).json).toEqual({ error: 'no_credit' });
  const res = await setup({ log, read: async () => { throw new Error('geheim sk-123'); } }).send({ text: 'x' });
  expect(res.json).toEqual({ error: 'failed' });
  expect(JSON.stringify(log.mock.calls)).not.toContain('sk-123');
});

it('sendet Lebenszeichen, solange Claude liest', async () => {
  const handle = createHandler({
    ...setup({ read: () => new Promise((r) => setTimeout(() => r(pancakes), 120)) }),
    aliveMs: 20,
  });
  const res = await handle(request({ text: 'x' }));
  const body = await res.text();
  expect(body.length - body.trimStart().length).toBeGreaterThan(3);
  expect(JSON.parse(body).recipe.title).toBe('Pfannkuchen');
});

it('bricht Claude ab, wenn die App nicht mehr zuhört', async () => {
  let signal: AbortSignal | undefined;
  const handle = createHandler(setup({ read: (_input, s) => { signal = s; return new Promise(() => {}); } }));
  const res = await handle(request({ text: 'x' }));
  expect(signal?.aborted).toBe(false);
  await res.body?.cancel();
  expect(signal?.aborted).toBe(true);
});

it('bucht ohne funktionierenden Zähler keinen Scan', async () => {
  const s = setup({ reserve: async () => { throw new Error('KV weg'); } });
  const res = await s.send({ text: 'x' });
  expect([res.status, res.json]).toEqual([502, { error: 'failed' }]);
  expect(s.read).not.toHaveBeenCalled();
});
