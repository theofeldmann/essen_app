import { zimtschnecken } from '@/data/recipes/zimtschnecken';
import { memoryStore, readJson, setStoreForTests, writeJson } from '@/lib/storage';

import {
  deleteOwnRecipe,
  getAllRecipes,
  getOwnRecipes,
  getRecipe,
  resetOwnRecipesCache,
  saveOwnRecipe,
} from './recipes-store';

beforeEach(() => {
  setStoreForTests(memoryStore());
  resetOwnRecipesCache();
});
afterAll(() => setStoreForTests(null));

const own = () => ({ ...structuredClone(zimtschnecken), id: 'own-1', title: 'Mein Kuchen', source: 'own' as const });

describe('Rezept-Speicher', () => {
  it('enthält die eingebauten Rezepte', () => {
    expect(getRecipe('zimtschnecken')?.title).toBe('Zimtschnecken');
    expect(getOwnRecipes()).toEqual([]);
  });

  it('speichert, überschreibt und löscht eigene Rezepte dauerhaft', () => {
    saveOwnRecipe(own());
    expect(getAllRecipes()[0].id).toBe('own-1');

    saveOwnRecipe({ ...own(), title: 'Neuer Name' });
    expect(getOwnRecipes()).toHaveLength(1);

    resetOwnRecipesCache(); // wie nach dem Neuladen
    expect(getRecipe('own-1')?.title).toBe('Neuer Name');
    expect(getRecipe('own-1')?.source).toBe('own');

    deleteOwnRecipe('own-1');
    resetOwnRecipesCache();
    expect(getRecipe('own-1')).toBeUndefined();
  });

  it('übersteht kaputte Daten im Speicher', () => {
    writeJson('schritt.ownRecipes.v1', { kein: 'array' });
    expect(getOwnRecipes()).toEqual([]);
  });

  it('readJson fällt bei ungültigem JSON auf den Standard zurück', () => {
    const store = memoryStore();
    setStoreForTests(store);
    store.set('x', '{kaputt');
    expect(readJson('x', 7)).toBe(7);
  });
});

describe('eingebaute Rezepte anpassen', () => {
  it('eigene Fassung ersetzt das eingebaute Rezept, Löschen stellt es wieder her', () => {
    saveOwnRecipe({ ...structuredClone(zimtschnecken), title: 'Omas Zimtschnecken', source: 'own' });
    expect(getAllRecipes().filter((r) => r.id === 'zimtschnecken')).toHaveLength(1);
    expect(getRecipe('zimtschnecken')?.title).toBe('Omas Zimtschnecken');
    deleteOwnRecipe('zimtschnecken');
    expect(getRecipe('zimtschnecken')?.title).toBe('Zimtschnecken');
  });
});
