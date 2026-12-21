import { zimtschnecken } from '@/data/recipes/zimtschnecken';
import { formatDuration } from '@/features/cook/cook-state';

import { recipeMeta, searchRecipes } from './search';

const other = { ...zimtschnecken, id: 'x', title: 'Käsespätzle', category: 'Hauptgericht', ingredients: [] };

describe('Suche', () => {
  it('findet über Titel, Kategorie und Zutaten, ohne Umlaute', () => {
    const list = [zimtschnecken, other];
    expect(searchRecipes(list, '')).toHaveLength(2);
    expect(searchRecipes(list, 'kasespatzle').map((r) => r.id)).toEqual(['x']);
    expect(searchRecipes(list, 'kase').map((r) => r.id)).toEqual(['zimtschnecken', 'x']); // Frischkäse
    expect(searchRecipes(list, 'ZIMT').map((r) => r.id)).toEqual(['zimtschnecken']);
    expect(searchRecipes(list, 'puderzucker backen').map((r) => r.id)).toEqual(['zimtschnecken']);
    expect(searchRecipes(list, 'puderzucker hauptgericht')).toEqual([]);
  });

  it('baut die Meta-Zeile', () => {
    expect(recipeMeta(zimtschnecken, formatDuration)).toBe('Backen · 1 h 50 Min · 5 Schritte');
  });
});
