import { zimtschnecken } from '@/data/recipes/zimtschnecken';

import { draftToRecipe, emptyDraft, moveItem, recipeToDraft } from './draft';

describe('Editor-Entwurf', () => {
  it('Rezept → Entwurf → Rezept bleibt gleich (bis auf Notiz im Namen)', () => {
    const { recipe, issues } = draftToRecipe(recipeToDraft(zimtschnecken));
    expect(issues).toEqual([]);
    expect(recipe.steps).toEqual(zimtschnecken.steps);
    expect(recipe.servings).toBe(12);
    expect(recipe.totalMinutes).toBe(110);
    expect(recipe.ingredients[0]).toEqual({
      id: 'milch',
      amount: 250,
      unit: 'ml',
      name: 'Milch, lauwarm',
      scalable: true,
      group: 'Teig',
    });
    expect(recipe.source).toBe('own');
  });

  it('ein leerer Entwurf ist nicht speicherbar', () => {
    const fields = draftToRecipe(emptyDraft()).issues.map((i) => i.field);
    expect(fields).toEqual(expect.arrayContaining(['title', 'steps.0.body']));
  });

  it('überspringt leere Zutatenzeilen und entfernt Verweise darauf', () => {
    const d = emptyDraft();
    d.title = 'Test';
    d.steps[0].body = 'Alles mischen';
    d.steps[0].ingredientIds = [d.ingredients[0].id];
    const { recipe, issues } = draftToRecipe(d);
    expect(issues).toEqual([]);
    expect(recipe.ingredients).toEqual([]);
    expect(recipe.steps[0].ingredientIds).toEqual([]);
  });

  it('meldet unverständliche Mengen und Timer', () => {
    const d = emptyDraft();
    d.title = 'Test';
    d.steps[0].body = 'x';
    d.steps[0].timerText = 'zehn';
    d.ingredients[0] = { ...d.ingredients[0], name: 'Mehl', amountText: 'viel' };
    const fields = draftToRecipe(d).issues.map((i) => i.field);
    expect(fields).toEqual(['ingredients.0.amount', 'steps.0.timer']);
  });

  it('ordnet Fehler der richtigen Karte zu, auch hinter leeren Zeilen', () => {
    const d = emptyDraft();
    d.title = 'Test';
    d.steps[0].body = 'x';
    d.ingredients = [
      { ...d.ingredients[0] }, // leer
      { ...d.ingredients[0], id: 'b', name: 'Mehl', amountText: 'abc' },
      { ...d.ingredients[0], id: 'c', name: '', amountText: '5' },
    ];
    const issues = draftToRecipe(d).issues;
    expect(issues.map((i) => i.field)).toEqual(['ingredients.1.amount', 'ingredients.2.name']);
    expect(issues[0].message).toMatch(/^Zutat 2:/);
    expect(issues[1].message).toMatch(/^Zutat 3/);
  });

  it('verschiebt Einträge', () => {
    expect(moveItem([1, 2, 3], 0, 1)).toEqual([2, 1, 3]);
    expect(moveItem([1, 2, 3], 2, 3)).toEqual([1, 2, 3]);
    expect(moveItem([1, 2, 3], 0, -1)).toEqual([1, 2, 3]);
  });
});
