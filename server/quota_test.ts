import { berlinDay, parseLimit, reserveScan } from './quota.ts';

function equal(actual: unknown, expected: unknown) {
  if (actual !== expected) throw new Error(`${actual} statt ${expected}`);
}

Deno.test('40 gleichzeitige Buchungen bei Limit 7: genau 7 gehen durch', async () => {
  const kv = await Deno.openKv(':memory:');
  const results = await Promise.all(Array.from({ length: 40 }, () => reserveScan(kv, 7)));
  equal(results.filter(Boolean).length, 7);
  equal(await reserveScan(kv, 7), false);
  kv.close();
});

Deno.test('am nächsten Tag (deutsche Zeit) geht es weiter', async () => {
  const kv = await Deno.openKv(':memory:');
  equal(await reserveScan(kv, 1, new Date('2026-12-22T22:59:00Z')), true);
  equal(await reserveScan(kv, 1, new Date('2026-12-22T22:59:30Z')), false);
  equal(await reserveScan(kv, 1, new Date('2026-12-22T23:00:00Z')), true);
  equal(await reserveScan(kv, 0), false);
  kv.close();
});

Deno.test('Tag und Limit', () => {
  equal(berlinDay(new Date('2026-07-01T22:30:00Z')), '2026-07-02');
  equal(parseLimit(undefined), 30);
  equal(parseLimit('5'), 5);
  equal(parseLimit('0'), 0);
  for (const wrong of ['viele', '-1', '1e9', 'Infinity', '']) equal(parseLimit(wrong), 30);
});
