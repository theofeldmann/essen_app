import type { Recipe, Step } from '@/lib/recipe-types';
import { readJson, writeJson, getStore } from '@/lib/storage';

/** Gespeicherter Kochfortschritt: übersteht Neuladen, Anrufe und Tab-Wechsel. */
export type CookProgress = {
  stepIndex: number;
  servings: number;
  /** Endzeiten laufender Timer (ms seit 1970), je Schritt-ID */
  timers: Record<string, number>;
  /** Timer (Schritt-IDs), deren Alarm schon kam – damit Neuladen nicht erneut klingelt */
  alarmed?: string[];
  updatedAt: number;
};

const key = (recipeId: string) => `schritt.progress.v1.${recipeId}`;

/** Nach 12 Stunden gilt ein Fortschritt als vergessen. */
const STALE_MS = 12 * 60 * 60 * 1000;

export function loadProgress(recipe: Recipe, now = Date.now()): CookProgress | null {
  const p = readJson<CookProgress | null>(key(recipe.id), null);
  if (!p || typeof p.stepIndex !== 'number') return null;
  if (now - (p.updatedAt ?? 0) > STALE_MS) return null;
  return {
    stepIndex: clampIndex(p.stepIndex, recipe.steps.length),
    servings: p.servings > 0 ? p.servings : recipe.servings,
    timers: p.timers ?? {},
    alarmed: Array.isArray(p.alarmed) ? p.alarmed : [],
    updatedAt: p.updatedAt,
  };
}

export function saveProgress(recipeId: string, progress: Omit<CookProgress, 'updatedAt'>, now = Date.now()) {
  writeJson(key(recipeId), { ...progress, updatedAt: now });
}

/** Wurde schon gekocht (Schritt > 1 oder ein Timer gestellt)? Dann „Weiterkochen“ statt neu starten. */
export function hasStarted(p: CookProgress | null): boolean {
  return !!p && (p.stepIndex > 0 || Object.keys(p.timers).length > 0);
}

/** Beschriftung einer Timer-Dauer: „10 Min“, aber „2:30 Min“ bei krummen Minuten. */
export function formatTimerLabel(seconds: number): string {
  return seconds % 60 === 0 ? formatDuration(seconds) : `${formatClock(seconds)} Min`;
}

export function clearProgress(recipeId: string): void {
  getStore().remove(key(recipeId));
}

export function clampIndex(index: number, total: number): number {
  if (total <= 0) return 0;
  return Math.min(total - 1, Math.max(0, Math.round(index)));
}

export function nextIndex(index: number, total: number): number {
  return clampIndex(index + 1, total);
}

export function prevIndex(index: number, total: number): number {
  return clampIndex(index - 1, total);
}

export function isLastStep(index: number, total: number): boolean {
  return index >= total - 1;
}

export function stepIngredients(recipe: Recipe, step: Step) {
  const ids = new Set(step.ingredientIds);
  return recipe.ingredients.filter((i) => ids.has(i.id));
}

/** Verbleibende Sekunden eines Timers (nie negativ). */
export function remainingSeconds(endsAt: number, now = Date.now()): number {
  return Math.max(0, Math.ceil((endsAt - now) / 1000));
}

/** mm:ss bzw. h:mm:ss */
export function formatClock(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  const mm = String(m).padStart(h > 0 ? 2 : 1, '0');
  const ss = String(sec).padStart(2, '0');
  return h > 0 ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}

/** „25 Min“, „1 h 30 Min“ */
export function formatDuration(totalSeconds: number): string {
  const minutes = Math.round(totalSeconds / 60);
  if (minutes < 60) return `${minutes} Min`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m === 0 ? `${h} h` : `${h} h ${m} Min`;
}
