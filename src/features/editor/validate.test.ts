import { zimtschnecken } from '@/data/recipes/zimtschnecken';
import type { Recipe } from '@/lib/recipe-types';

import { parseAmount, parseTimerMinutes, validateRecipe } from './validate';

const base = (): Recipe => structuredClone(zimtschnecken);

describe('validateRecipe', () => {
  it('akzeptiert ein vollständiges Rezept', () => {
    expect(validateRecipe(base())).toEqual([]);
  });

  it('verlangt Namen, Schritte und Schritt-Text', () => {
    const r = base();
    r.title = '   ';
    r.steps = [];
    const fields = validateRecipe(r).map((i) => i.field);
    expect(fields).toEqual(expect.arrayContaining(['title', 'steps']));

    const r2 = base();
    r2.steps[1].body = '';
    expect(validateRecipe(r2).map((i) => i.field)).toContain('steps.1.body');
  });

  it('prüft Portionen, Mengen und Timer', () => {
    const r = base();
    r.servings = 0;
    r.ingredients[0].amount = -1;
    r.steps[0].timerSeconds = 0;
    const fields = validateRecipe(r).map((i) => i.field);
    expect(fields).toEqual(expect.arrayContaining(['servings', 'ingredients.0.amount', 'steps.0.timer']));
  });

  it('meldet Verweise auf gelöschte Zutaten', () => {
    const r = base();
    r.ingredients = r.ingredients.filter((i) => i.id !== 'zimt');
    expect(validateRecipe(r).map((i) => i.field)).toContain('steps.2.ingredients');
  });
});

describe('parseAmount', () => {
  it.each([
    ['250', 250],
    ['0,5', 0.5],
    ['1.5', 1.5],
    ['1/2', 0.5],
    ['1 1/2', 1.5],
    ['½', 0.5],
    ['2½', 2.5],
  ])('„%s“ → %s', (input, expected) => {
    expect(parseAmount(input)).toBeCloseTo(expected);
  });

  it('leer heißt ohne Menge, Unsinn ist ungültig', () => {
    expect(parseAmount('  ')).toBeNull();
    expect(parseAmount('etwas')).toBeNaN();
    expect(parseAmount('1/0')).toBeNaN();
  });
});

describe('parseTimerMinutes', () => {
  it('rechnet Minuten in Sekunden um', () => {
    expect(parseTimerMinutes('22')).toBe(1320);
    expect(parseTimerMinutes('1,5')).toBe(90);
    expect(parseTimerMinutes('')).toBeUndefined();
    expect(parseTimerMinutes('zehn')).toBeNaN();
  });
});
