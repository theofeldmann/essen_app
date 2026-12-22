import { ILLUSTRATION_KEYS } from '@/components/illustration';
import { LIMITS } from '@/features/editor/validate';

import { ILLUSTRATIONS, OUTPUT_SCHEMA, sanitizeScan, SCAN_LIMITS } from '../../../supabase/functions/scan-recipe/recipe';
import { pancakes } from './scan-fixture';

describe('sanitizeScan', () => {
  it('übernimmt ein sauberes Rezept und verknüpft Zutaten mit Schritten', () => {
    const r = sanitizeScan(pancakes)!;
    expect(r).toMatchObject({ title: 'Pfannkuchen', servings: 4, servingsUnit: 'Stück', totalMinutes: 45, illustration: 'pfanne' });
    expect(r.ingredients[1]).toEqual({ amount: 2, unit: '', name: 'Eier, 2–3 laut Rezept', group: '', scalable: true });
    expect(r.ingredients[3]).toMatchObject({ amount: null, name: 'Salz', scalable: false });
    expect(r.steps[0].ingredients).toEqual([0, 1, 2, 3]);
    expect(r.steps[1].timerSeconds).toBe(1200);
    expect(r.hints).toEqual(['Temperatur der Pfanne ist verdeckt']);
  });

  it.each([null, 'text', [], {}, { lesbar: false }, { ...pancakes, lesbar: 'ja' }, { ...pancakes, zutaten: [], schritte: [] }])(
    'lehnt Unbrauchbares ab (%#)',
    (raw) => expect(sanitizeScan(raw)).toBeNull(),
  );

  it('erfindet keine Portionen, sondern weist darauf hin', () => {
    const r = sanitizeScan({ ...pancakes, portionen: null })!;
    expect(r.servings).toBeNull();
    expect(r.hints[0]).toMatch(/Portionen/);
  });

  it('verwirft unmögliche Zahlen, tote Verweise und Steuerzeichen', () => {
    const r = sanitizeScan({
      ...pancakes,
      portionen: 5000,
      gesamtminuten: -3,
      bild: 'pizza',
      titel: ' Pfann\u0000kuchen\n\u202eböse ',
      zutaten: [
        { nr: 1, menge: -5, name: 'Mehl' },
        { nr: 2, menge: Infinity, name: '  ' },
        { nr: 7, menge: '3', name: 'Ei' },
      ],
      schritte: [{ text: 'Los', timer_minuten: 99999, zutaten: [7, 2, 99, 'x', null] }, { text: ' ' }, 'quatsch'],
      unklar: 'kein Array',
    })!;
    expect(r).toMatchObject({ title: 'Pfann kuchen böse', servings: null, totalMinutes: null, illustration: 'topf' });
    expect(r.ingredients.map((i) => [i.name, i.amount])).toEqual([['Mehl', null], ['Ei', null]]);
    expect(r.steps).toEqual([{ title: '', body: 'Los', timerSeconds: null, ingredients: [1] }]);
    expect(r.hints).toEqual([
      '„Mehl“: Menge prüfen.',
      'Schritt 1: Kein Timer übernommen (99999 Min, möglich sind höchstens 24 Stunden).',
      'Die Anzahl 5000 geht nicht (möglich sind 1 bis 100). Bitte Anzahl und Mengen anpassen.',
      'Gesamtzeit nicht übernommen (-3 Min).',
    ]);
  });

  it('lässt halb Gelesenes stehen und weist darauf hin', () => {
    const r = sanitizeScan({
      ...pancakes,
      portionen: 2.5,
      zutaten: [{ nr: 1, menge: 0.5, einheit: 'l', name: '' }],
      schritte: [{ titel: 'Backen', text: '', timer_minuten: 20, zutaten: [1] }],
      unklar: [],
    })!;
    expect(r.ingredients).toEqual([{ amount: 0.5, unit: 'l', name: '', group: '', scalable: true }]);
    expect(r.steps).toEqual([{ title: 'Backen', body: '', timerSeconds: 1200, ingredients: [0] }]);
    expect(r.hints).toEqual([
      'Zutat 1: Der Name fehlt (erkannt: 0,5 l).',
      'Schritt 1: Die Beschreibung fehlt.',
      'Im Rezept stehen 2,5 Portionen, eingetragen ist die gerundete Zahl.',
    ]);
  });

  it('kürzt auf die Grenzen und sagt es', () => {
    const r = sanitizeScan({
      ...pancakes,
      zutaten: Array.from({ length: 100 }, (_, i) => ({ nr: i + 1, menge: 1, name: 'x'.repeat(500) })),
      schritte: Array.from({ length: 70 }, () => ({ text: 'y'.repeat(3000), zutaten: [90] })),
    })!;
    expect(r.ingredients).toHaveLength(LIMITS.ingredients);
    expect(r.ingredients[0].name).toHaveLength(LIMITS.ingredientName);
    expect(r.steps).toHaveLength(LIMITS.steps);
    expect(r.steps[0]).toMatchObject({ ingredients: [] });
    expect(r.steps[0].body).toHaveLength(LIMITS.stepBody);
    expect(r.hints.join(' ')).toMatch(/80 Zutaten.*Schritt 1 war zu lang.*60 Schritte/);
  });
});

it('Grenzen und Zeichnungen passen zur App', () => {
  expect(SCAN_LIMITS).toMatchObject(LIMITS);
  expect([...ILLUSTRATIONS].sort()).toEqual([...ILLUSTRATION_KEYS].sort());
});

it('Schema hält die Regeln der Claude API ein (alles Pflicht, nichts Zusätzliches, höchstens 16 Mehrfachtypen)', () => {
  let unions = 0;
  const visit = (node: unknown) => {
    if (typeof node !== 'object' || node === null) return;
    const n = node as Record<string, unknown>;
    if (Array.isArray(n.type)) unions += 1;
    if (n.type === 'object') {
      expect(n.additionalProperties).toBe(false);
      expect(n.required).toEqual(Object.keys(n.properties as object));
    }
    Object.values(n).forEach(visit);
  };
  visit(OUTPUT_SCHEMA);
  expect(unions).toBeLessThanOrEqual(16);
});
