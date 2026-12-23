import { berlinDay, parseLimit, reserveScan, within, type CounterStore } from '../../../server/quota';

/** Speicher wie Vercel Blob: Schreiben klappt nur auf den Stand, der gelesen wurde. */
function memory(start: string | null = null) {
  let state = start === null ? null : { text: start, version: 'v0' };
  let writes = 0;
  const pause = () => new Promise((resolve) => setTimeout(resolve, Math.random() * 3));
  const store: CounterStore = {
    read: async () => {
      await pause();
      return state;
    },
    write: async (text, version) => {
      await pause();
      if ((state?.version ?? null) !== version) return false;
      state = { text, version: `v${++writes}` };
      return true;
    },
  };
  return { store, text: () => state?.text };
}
const signal = new AbortController().signal;
const noon = new Date('2026-12-22T11:00:00Z');

test('gleichzeitige Buchungen überlisten das Limit nicht', async () => {
  const { store, text } = memory();
  const results = await Promise.all(Array.from({ length: 12 }, () => reserveScan(store, 7, signal, noon)));
  expect(results.filter(Boolean)).toHaveLength(7);
  expect(await reserveScan(store, 7, signal, noon)).toBe(false);
  expect(text()).toBe('2026-12-22 7');
});

test('am nächsten Tag (deutsche Zeit) geht es weiter', async () => {
  const { store } = memory();
  expect(await reserveScan(store, 1, signal, new Date('2026-12-22T22:59:00Z'))).toBe(true);
  expect(await reserveScan(store, 1, signal, new Date('2026-12-22T22:59:30Z'))).toBe(false);
  expect(await reserveScan(store, 1, signal, new Date('2026-12-22T23:00:00Z'))).toBe(true);
  // Eine Instanz mit nachgehender Uhr setzt den neuen Tag nicht zurück
  expect(await reserveScan(store, 1, signal, new Date('2026-12-22T22:59:59Z'))).toBe(false);
});

test('Limit 0 schaltet den Scan ab', async () => {
  expect(await reserveScan(memory().store, 0, signal, noon)).toBe(false);
});

test.each(['', 'kaputt', '2026-12-22 -5', '2026-12-22 1e9'])('unlesbarer Stand „%s“ bricht ab', async (text) => {
  await expect(reserveScan(memory(text).store, 7, signal, noon)).rejects.toThrow('unlesbar');
});

test('Fehler des Speichers und Dauerkonflikte brechen ab', async () => {
  const { store } = memory();
  const broken = { ...store, read: () => Promise.reject(new Error('weg')) };
  await expect(reserveScan(broken, 7, signal, noon)).rejects.toThrow('weg');
  const busy = { ...store, write: async () => false };
  await expect(reserveScan(busy, 7, AbortSignal.abort(), noon)).rejects.toThrow('überlastet');
});

test('Tag und Limit', () => {
  expect(berlinDay(new Date('2026-07-01T22:30:00Z'))).toBe('2026-07-02');
  expect([undefined, '5', '0', '9999'].map((v) => parseLimit(v))).toEqual([30, 5, 0, 50]);
  for (const wrong of ['viele', '-1', '1e9', 'Infinity', '']) expect(parseLimit(wrong)).toBe(30);
});

test('wartet nicht endlos und bricht die Arbeit ab', async () => {
  expect(await within(1000, async () => 5)).toBe(5);
  let aborted = false;
  const endless = (s: AbortSignal) => new Promise<never>(() => s.addEventListener('abort', () => (aborted = true)));
  await expect(within(10, endless)).rejects.toThrow('Zeit abgelaufen');
  expect(aborted).toBe(true);
});
