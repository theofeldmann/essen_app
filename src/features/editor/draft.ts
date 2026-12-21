import { formatNumber } from '@/lib/scaling';
import type { IllustrationKey, Ingredient, Recipe, Step } from '@/lib/recipe-types';

import { parseAmount, parseTimerMinutes, type ValidationIssue, validateRecipe } from './validate';

/** Editor-Zustand: Zahlen als Text, damit Eingaben wie „1/2“ oder „0,“ möglich sind. */
export type DraftIngredient = {
  id: string;
  amountText: string;
  unit: string;
  name: string;
  group: string;
  scalable: boolean;
};

export type DraftStep = {
  id: string;
  title: string;
  body: string;
  timerText: string;
  ingredientIds: string[];
};

export type Draft = {
  id: string;
  title: string;
  intro: string;
  category: string;
  servingsText: string;
  servingsUnit: string;
  minutesText: string;
  illustration: IllustrationKey;
  ingredients: DraftIngredient[];
  steps: DraftStep[];
};

let counter = 0;
export function localId(prefix: string): string {
  counter += 1;
  return `${prefix}${Date.now().toString(36)}${counter}${Math.random().toString(36).slice(2, 5)}`;
}

export function emptyDraft(): Draft {
  return {
    id: localId('r-'),
    title: '',
    intro: '',
    category: '',
    servingsText: '4',
    servingsUnit: 'Portionen',
    minutesText: '',
    illustration: 'topf',
    ingredients: [emptyIngredient()],
    steps: [emptyStep()],
  };
}

export function emptyIngredient(group = ''): DraftIngredient {
  return { id: localId('i'), amountText: '', unit: '', name: '', group, scalable: true };
}

export function emptyStep(): DraftStep {
  return { id: localId('s'), title: '', body: '', timerText: '', ingredientIds: [] };
}

function amountToText(amount: number | null): string {
  return amount === null ? '' : formatNumber(amount, false);
}

export function recipeToDraft(r: Recipe): Draft {
  return {
    id: r.id,
    title: r.title,
    intro: r.intro ?? '',
    category: r.category ?? '',
    servingsText: String(r.servings),
    servingsUnit: r.servingsUnit,
    minutesText: r.totalMinutes ? String(r.totalMinutes) : '',
    illustration: r.illustration,
    ingredients: r.ingredients.map((i) => ({
      id: i.id,
      amountText: amountToText(i.amount),
      unit: i.unit ?? '',
      name: i.name + (i.note ? `, ${i.note}` : ''),
      group: i.group ?? '',
      scalable: i.scalable,
    })),
    steps: r.steps.map((s) => ({
      id: s.id,
      title: s.title ?? '',
      body: s.body,
      timerText: s.timerSeconds ? formatNumber(s.timerSeconds / 60, false) : '',
      ingredientIds: [...s.ingredientIds],
    })),
  };
}

/** Wandelt den Entwurf in ein Rezept. Leere Zutatenzeilen werden übersprungen. */
export function draftToRecipe(d: Draft): { recipe: Recipe; issues: ValidationIssue[] } {
  const issues: ValidationIssue[] = [];
  // Leere Zeilen fallen weg; Fehler sollen aber auf die Karte im Editor zeigen (Entwurfs-Index)
  const keptIdx = d.ingredients
    .map((i, idx) => (i.name.trim() || i.amountText.trim() || i.unit.trim() ? idx : -1))
    .filter((idx) => idx >= 0);
  const kept = keptIdx.map((idx) => d.ingredients[idx]);
  const ingredients: Ingredient[] = kept.map((i, k) => {
    const idx = keptIdx[k];
    const amount = parseAmount(i.amountText);
    if (amount !== null && Number.isNaN(amount)) {
      issues.push({ field: `ingredients.${idx}.amount`, message: `Zutat ${idx + 1}: Menge „${i.amountText}“ verstehe ich nicht (z. B. 250, 0,5 oder 1/2).` });
    }
    const ing: Ingredient = {
      id: i.id,
      amount: amount === null || Number.isNaN(amount) ? null : amount,
      unit: i.unit.trim() || null,
      name: i.name.trim(),
      scalable: i.scalable,
    };
    if (i.group.trim()) ing.group = i.group.trim();
    return ing;
  });
  const keptIds = new Set(ingredients.map((i) => i.id));

  const steps: Step[] = d.steps.map((s, idx) => {
    const timer = parseTimerMinutes(s.timerText);
    if (timer !== undefined && Number.isNaN(timer)) {
      issues.push({ field: `steps.${idx}.timer`, message: `Schritt ${idx + 1}: Timer bitte in Minuten angeben (z. B. 10 oder 1,5).` });
    }
    const step: Step = {
      id: s.id,
      body: s.body.trim(),
      // Verweise auf leere/gelöschte Zeilen still entfernen
      ingredientIds: s.ingredientIds.filter((id) => keptIds.has(id)),
    };
    if (s.title.trim()) step.title = s.title.trim();
    if (timer !== undefined && !Number.isNaN(timer)) step.timerSeconds = timer;
    return step;
  });

  const servings = Number(d.servingsText.trim().replace(',', '.'));
  const minutes = d.minutesText.trim() ? Number(d.minutesText.trim().replace(',', '.')) : undefined;
  if (minutes !== undefined && (!Number.isFinite(minutes) || minutes <= 0 || minutes > 10000)) {
    issues.push({ field: 'minutes', message: 'Gesamtzeit bitte in Minuten (z. B. 45).' });
  }

  const recipe: Recipe = {
    id: d.id,
    title: d.title.trim(),
    servings: Number.isFinite(servings) ? servings : 0,
    servingsUnit: d.servingsUnit.trim() || 'Portionen',
    illustration: d.illustration,
    source: 'own',
    ingredients,
    steps,
  };
  if (d.intro.trim()) recipe.intro = d.intro.trim();
  if (d.category.trim()) recipe.category = d.category.trim();
  if (minutes !== undefined && Number.isFinite(minutes) && minutes > 0) recipe.totalMinutes = Math.round(minutes);

  const toDraftIndex = (issue: ValidationIssue): ValidationIssue => {
    const m = issue.field.match(/^ingredients\.(\d+)\.(.+)$/);
    if (!m) return issue;
    const idx = keptIdx[Number(m[1])];
    return {
      field: `ingredients.${idx}.${m[2]}`,
      message: issue.message.replace(/^Zutat \d+/, `Zutat ${idx + 1}`),
    };
  };
  return { recipe, issues: [...issues, ...validateRecipe(recipe).map(toDraftIndex)] };
}

export function moveItem<T>(list: T[], from: number, to: number): T[] {
  if (to < 0 || to >= list.length || from === to) return list;
  const next = [...list];
  const [item] = next.splice(from, 1);
  next.splice(to, 0, item);
  return next;
}
