import { useMemo, useSyncExternalStore } from 'react';

import { builtinRecipes } from '@/data/recipes';
import type { Recipe } from '@/lib/recipe-types';
import { readJson, writeJson } from '@/lib/storage';

const OWN_KEY = 'schritt.ownRecipes.v1';

type Listener = () => void;
const listeners = new Set<Listener>();
let ownCache: Recipe[] | null = null;

function own(): Recipe[] {
  if (ownCache === null) {
    const stored = readJson<Recipe[]>(OWN_KEY, []);
    ownCache = Array.isArray(stored) ? stored.map((r) => ({ ...r, source: 'own' as const })) : [];
  }
  return ownCache;
}

function emit(): void {
  for (const l of listeners) l();
}

function subscribe(listener: Listener): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function getOwnRecipes(): Recipe[] {
  return own();
}

/** Eigene zuerst; eigene Fassungen ersetzen eingebaute mit gleicher ID. */
function combine(ownList: Recipe[]): Recipe[] {
  const ids = new Set(ownList.map((r) => r.id));
  return [...ownList, ...builtinRecipes.filter((r) => !ids.has(r.id))];
}

export function getAllRecipes(): Recipe[] {
  return combine(own());
}

export function isBuiltinId(id: string): boolean {
  return builtinRecipes.some((r) => r.id === id);
}

export function getRecipe(id: string): Recipe | undefined {
  return own().find((r) => r.id === id) ?? builtinRecipes.find((r) => r.id === id);
}

export function saveOwnRecipe(recipe: Recipe): void {
  const next: Recipe = { ...recipe, source: 'own', updatedAt: new Date().toISOString() };
  const list = own().filter((r) => r.id !== recipe.id);
  ownCache = [next, ...list];
  writeJson(OWN_KEY, ownCache);
  emit();
}

export function deleteOwnRecipe(id: string): void {
  ownCache = own().filter((r) => r.id !== id);
  writeJson(OWN_KEY, ownCache);
  emit();
}

/** Nur für Tests */
export function resetOwnRecipesCache(): void {
  ownCache = null;
}

export function useOwnRecipes(): Recipe[] {
  return useSyncExternalStore(subscribe, own, own);
}

export function useRecipe(id: string | undefined): Recipe | undefined {
  const list = useOwnRecipes();
  if (!id) return undefined;
  return list.find((r) => r.id === id) ?? builtinRecipes.find((r) => r.id === id);
}

export function newId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

export function useAllRecipes(): Recipe[] {
  const ownList = useOwnRecipes();
  return useMemo(() => combine(ownList), [ownList]);
}
