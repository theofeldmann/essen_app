import type { Recipe } from '@/lib/recipe-types';

export type ValidationIssue = { field: string; message: string };

export const LIMITS = {
  title: 120,
  intro: 600,
  stepBody: 2000,
  ingredientName: 120,
  steps: 60,
  ingredients: 80,
  servingsMax: 100,
  timerMaxSeconds: 24 * 60 * 60,
} as const;

/** Prüft ein Rezept aus dem Editor. Leere Liste = speicherbar. */
export function validateRecipe(recipe: Recipe): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  const add = (field: string, message: string) => issues.push({ field, message });

  const title = recipe.title.trim();
  if (!title) add('title', 'Bitte gib dem Rezept einen Namen.');
  else if (title.length > LIMITS.title) add('title', `Der Name ist zu lang (höchstens ${LIMITS.title} Zeichen).`);

  if ((recipe.intro ?? '').length > LIMITS.intro) add('intro', `Die Beschreibung ist zu lang (höchstens ${LIMITS.intro} Zeichen).`);

  if (!Number.isInteger(recipe.servings) || recipe.servings < 1 || recipe.servings > LIMITS.servingsMax) {
    add('servings', `Portionen bitte zwischen 1 und ${LIMITS.servingsMax}.`);
  }

  if (recipe.ingredients.length > LIMITS.ingredients) add('ingredients', `Höchstens ${LIMITS.ingredients} Zutaten.`);
  recipe.ingredients.forEach((ing, i) => {
    const name = ing.name.trim();
    if (!name) add(`ingredients.${i}.name`, `Zutat ${i + 1} braucht einen Namen.`);
    else if (name.length > LIMITS.ingredientName) add(`ingredients.${i}.name`, `Zutat ${i + 1}: Name zu lang.`);
    if (ing.amount !== null && (!Number.isFinite(ing.amount) || ing.amount <= 0 || ing.amount > 100000)) {
      add(`ingredients.${i}.amount`, `Zutat ${i + 1}: Menge muss eine positive Zahl sein.`);
    }
  });

  const steps = recipe.steps;
  if (steps.length === 0) add('steps', 'Mindestens ein Schritt wird gebraucht.');
  if (steps.length > LIMITS.steps) add('steps', `Höchstens ${LIMITS.steps} Schritte.`);
  const ingredientIds = new Set(recipe.ingredients.map((i) => i.id));
  steps.forEach((step, i) => {
    const body = step.body.trim();
    if (!body) add(`steps.${i}.body`, `Schritt ${i + 1} braucht eine Beschreibung.`);
    else if (body.length > LIMITS.stepBody) add(`steps.${i}.body`, `Schritt ${i + 1}: Text zu lang.`);
    if (step.timerSeconds !== undefined) {
      const t = step.timerSeconds;
      if (!Number.isInteger(t) || t <= 0 || t > LIMITS.timerMaxSeconds) {
        add(`steps.${i}.timer`, `Schritt ${i + 1}: Timer zwischen 1 Sekunde und 24 Stunden.`);
      }
    }
    if (step.ingredientIds.some((id) => !ingredientIds.has(id))) {
      add(`steps.${i}.ingredients`, `Schritt ${i + 1} verweist auf eine gelöschte Zutat.`);
    }
  });

  return issues;
}

/**
 * Liest eine Mengenangabe aus dem Eingabefeld: „250“, „0,5“, „1/2“, „1 1/2“, „½“.
 * Leer → null (ohne Menge). Ungültig → NaN.
 */
export function parseAmount(input: string): number | null {
  const text = input.trim().replace(/\s+/g, ' ');
  if (!text) return null;
  const glyphs: Record<string, number> = { '¼': 0.25, '½': 0.5, '¾': 0.75, '⅓': 1 / 3, '⅔': 2 / 3 };
  const glyph = text.match(/^(\d+)?\s?([¼½¾⅓⅔])$/);
  if (glyph) return (glyph[1] ? Number(glyph[1]) : 0) + glyphs[glyph[2]];
  const mixed = text.match(/^(\d+) (\d+)\/(\d+)$/);
  if (mixed && Number(mixed[3]) > 0) return Number(mixed[1]) + Number(mixed[2]) / Number(mixed[3]);
  const frac = text.match(/^(\d+)\/(\d+)$/);
  if (frac && Number(frac[2]) > 0) return Number(frac[1]) / Number(frac[2]);
  if (/^\d+([.,]\d+)?$/.test(text)) return Number(text.replace(',', '.'));
  return NaN;
}

/** Minuten-Eingabe → Sekunden; leer → undefined; ungültig → NaN */
export function parseTimerMinutes(input: string): number | undefined {
  const text = input.trim();
  if (!text) return undefined;
  if (!/^\d+([.,]\d+)?$/.test(text)) return NaN;
  return Math.round(Number(text.replace(',', '.')) * 60);
}
