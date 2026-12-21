import type { Recipe } from '@/lib/recipe-types';

/** Kleinbuchstaben, Umlaute vereinfacht, damit „kase“ auch „Käse“ findet. */
export function normalize(text: string): string {
  return text
    .toLowerCase()
    .replace(/ä/g, 'a')
    .replace(/ö/g, 'o')
    .replace(/ü/g, 'u')
    .replace(/ß/g, 'ss')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

/** Sucht in Titel, Kategorie und Zutaten. Alle Suchwörter müssen vorkommen. */
export function searchRecipes(recipes: Recipe[], query: string): Recipe[] {
  const words = normalize(query).split(/\s+/).filter(Boolean);
  if (words.length === 0) return recipes;
  return recipes.filter((r) => {
    const hay = normalize([r.title, r.category ?? '', ...r.ingredients.map((i) => i.name)].join(' '));
    return words.every((w) => hay.includes(w));
  });
}

/** „Backen · 1 h 50 Min · 5 Schritte“ */
export function recipeMeta(recipe: Recipe, formatDuration: (s: number) => string): string {
  const parts: string[] = [];
  if (recipe.category) parts.push(recipe.category);
  if (recipe.totalMinutes) parts.push(formatDuration(recipe.totalMinutes * 60));
  parts.push(recipe.steps.length === 1 ? '1 Schritt' : `${recipe.steps.length} Schritte`);
  return parts.join(' · ');
}
