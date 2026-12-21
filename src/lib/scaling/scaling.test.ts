import type { Ingredient } from '@/lib/recipe-types';

import { formatIngredient, formatNumber, nextServings, roundForUnit, scaleFactor } from './index';

const ing = (over: Partial<Ingredient>): Ingredient => ({
  id: 'x',
  amount: 1,
  unit: null,
  name: 'Zutat',
  scalable: true,
  ...over,
});

describe('formatNumber', () => {
  it('nutzt Bruchzeichen für Viertel und Halbe', () => {
    expect(formatNumber(0.5, true)).toBe('½');
    expect(formatNumber(1.5, true)).toBe('1½');
    expect(formatNumber(2.25, true)).toBe('2¼');
    expect(formatNumber(0.75, true)).toBe('¾');
  });
  it('nutzt Dezimalkomma ohne Brüche', () => {
    expect(formatNumber(1.5, false)).toBe('1,5');
    expect(formatNumber(250, false)).toBe('250');
  });
});

describe('roundForUnit', () => {
  it('rundet Gramm sinnvoll', () => {
    expect(roundForUnit(333.33, 'g')).toBe(335);
    expect(roundForUnit(1666.6, 'g')).toBe(1670);
    expect(roundForUnit(12.4, 'g')).toBe(12);
    expect(roundForUnit(3.3, 'g')).toBe(3.5);
  });
  it('rundet Löffel auf Viertel', () => {
    expect(roundForUnit(1.4, 'EL')).toBe(1.5);
    expect(roundForUnit(0.1, 'TL')).toBe(0.25);
  });
  it('rundet Stückzahlen auf Halbe', () => {
    expect(roundForUnit(2.3, null)).toBe(2.5);
    expect(roundForUnit(0.2, 'Stück')).toBe(0.5);
  });
});

describe('formatIngredient', () => {
  it('rechnet Gramm um', () => {
    expect(formatIngredient(ing({ amount: 500, unit: 'g', name: 'Mehl' }), 1.5)).toEqual({
      amount: '750 g',
      name: 'Mehl',
    });
  });
  it('lässt nicht skalierbare Zutaten unverändert', () => {
    expect(formatIngredient(ing({ amount: 1, unit: 'Prise', name: 'Salz', scalable: false }), 3).amount).toBe(
      '1 Prise',
    );
  });
  it('zeigt Zutaten ohne Menge ohne Zahl', () => {
    expect(formatIngredient(ing({ amount: null, unit: 'nach Geschmack', name: 'Pfeffer' }), 2)).toEqual({
      amount: 'nach Geschmack',
      name: 'Pfeffer',
    });
  });
  it('macht aus halben Eiern eine Spanne', () => {
    expect(formatIngredient(ing({ amount: 1, unit: null, name: 'Ei' }), 1.5).amount).toBe('1–2');
    expect(formatIngredient(ing({ amount: 3, unit: null, name: 'Eier' }), 0.5).amount).toBe('1–2');
    expect(formatIngredient(ing({ amount: 3, unit: null, name: 'Eiweiß' }), 0.5).amount).toBe('1–2');
    expect(formatIngredient(ing({ amount: 1, unit: null, name: 'Eigelb' }), 0.5).amount).toBe('1');
    // Kein Ei: „Eis“, „Eisbergsalat“ bleiben bei Brüchen
    expect(formatIngredient(ing({ amount: 1, unit: null, name: 'Eisbergsalat' }), 1.5).amount).toBe('1½');
  });
  it('zeigt Löffel mit Bruch', () => {
    expect(formatIngredient(ing({ amount: 1, unit: 'EL', name: 'Zimt' }), 1.5).amount).toBe('1½ EL');
  });
  it('hängt die Notiz an den Namen', () => {
    expect(formatIngredient(ing({ amount: 80, unit: 'g', name: 'Butter', note: 'weich' }), 1).name).toBe(
      'Butter, weich',
    );
  });
});

describe('Portionen', () => {
  it('berechnet den Faktor', () => {
    expect(scaleFactor(12, 6)).toBe(0.5);
    expect(scaleFactor(0, 6)).toBe(1);
  });
  it('zählt in sinnvollen Schritten und bleibt in Grenzen', () => {
    expect(nextServings(4, 1)).toBe(5);
    expect(nextServings(12, 1)).toBe(14);
    expect(nextServings(1, -1)).toBe(1);
    expect(nextServings(100, 1)).toBe(100);
  });
});
