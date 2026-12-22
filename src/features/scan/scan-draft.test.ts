import { draftToRecipe } from '@/features/editor/draft';
import { memoryStore, setStoreForTests } from '@/lib/storage';

import { sanitizeScan } from '../../../supabase/functions/scan-recipe/recipe';
import { requestScan } from './api';
import { clearScanDraft, loadScanDraft, scanToDraft, storeScanDraft } from './scan-draft';
import { pancakes } from './scan-fixture';

beforeEach(() => setStoreForTests(memoryStore()));

it('macht aus dem Scan einen Entwurf, der sich direkt sichern lässt', () => {
  const { draft } = scanToDraft(sanitizeScan(pancakes)!);
  const { recipe, issues } = draftToRecipe(draft);
  expect(issues).toEqual([]);
  expect(recipe.ingredients[2]).toMatchObject({ amount: 0.5, unit: 'l', name: 'Milch' });
  expect(recipe.steps[0].ingredientIds).toEqual(recipe.ingredients.map((i) => i.id));
  expect(recipe.steps[1].timerSeconds).toBe(1200);
});

it('verlangt fehlende Portionen vor dem Sichern', () => {
  const { draft } = scanToDraft(sanitizeScan({ ...pancakes, portionen: null, schritte: [] })!);
  expect(draftToRecipe(draft).issues.map((i) => i.field)).toEqual(['servings', 'steps.0.body']);
});

it('verlangt fehlende Namen und Beschreibungen vor dem Sichern', () => {
  const { draft } = scanToDraft(
    sanitizeScan({ ...pancakes, zutaten: [{ nr: 1, menge: 200, einheit: 'g', name: '' }], schritte: [{ titel: 'Backen', text: '' }] })!,
  );
  expect(draftToRecipe(draft).issues.map((i) => i.field)).toEqual(['ingredients.0.name', 'steps.0.body']);
});

it('merkt sich den Entwurf bis zum Verwerfen', () => {
  expect(loadScanDraft()).toBeNull();
  const value = scanToDraft(sanitizeScan(pancakes)!);
  storeScanDraft(value);
  expect(loadScanDraft()).toEqual(value);
  clearScanDraft();
  expect(loadScanDraft()).toBeNull();
});

describe('requestScan', () => {
  const reply = (status: number, body: string) => {
    globalThis.fetch = jest.fn(async () => new Response(body, { status })) as unknown as typeof fetch;
  };
  const call = () => requestScan('https://x', 'grün', { images: [], text: 'x' }).catch((e) => e.reason);

  it.each([
    [401, '{"error":"bad_code"}', 'bad_code'],
    [502, '{"error":"toString"}', 'unreachable'],
    [540, '<html>', 'unreachable'],
    [200, '{}', 'failed'],
  ])('%i %s → %s', async (status, body, reason) => {
    reply(status, body);
    expect(await call()).toBe(reason);
  });

  it('meldet Netzfehler und Abbruch getrennt', async () => {
    globalThis.fetch = jest.fn(async () => { throw new TypeError('x'); }) as unknown as typeof fetch;
    expect(await call()).toBe('unreachable');
    const c = new AbortController();
    c.abort();
    await expect(requestScan('https://x', 'y', { images: [], text: '' }, c.signal)).rejects.toMatchObject({ reason: 'cancelled' });
  });
});
