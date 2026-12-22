import { useSyncExternalStore } from 'react';

import { emptyIngredient, emptyStep, localId, type Draft } from '@/features/editor/draft';
import { formatNumber } from '@/lib/scaling';
import { getStore, readJson, writeJson } from '@/lib/storage';

import type { ScanResult } from '../../../supabase/functions/scan-recipe/recipe';

const DRAFT_KEY = 'schritt.scanDraft.v1';

/** Gescanntes Rezept, das im Editor geprüft wird, bevor es gesichert wird. */
export type ScanDraft = { draft: Draft; hints: string[] };

export function scanToDraft(scan: ScanResult): ScanDraft {
  const ingredients = scan.ingredients.map((i) => ({
    id: localId('i'),
    amountText: i.amount === null ? '' : formatNumber(i.amount, false),
    unit: i.unit,
    name: i.name,
    group: i.group,
    scalable: i.scalable,
  }));
  const steps = scan.steps.map((s) => ({
    id: localId('s'),
    title: s.title,
    body: s.body,
    timerText: s.timerSeconds === null ? '' : formatNumber(s.timerSeconds / 60, false),
    ingredientIds: s.ingredients.filter((i) => ingredients[i]).map((i) => ingredients[i].id),
  }));
  return {
    draft: {
      id: localId('r-'),
      title: scan.title,
      intro: scan.intro,
      category: scan.category,
      // Fehlt die Angabe, bleibt das Feld leer: Der Editor verlangt sie dann vor dem Sichern.
      servingsText: scan.servings === null ? '' : String(scan.servings),
      servingsUnit: scan.servingsUnit || 'Portionen',
      minutesText: scan.totalMinutes === null ? '' : String(scan.totalMinutes),
      illustration: scan.illustration,
      ingredients: ingredients.length ? ingredients : [emptyIngredient()],
      steps: steps.length ? steps : [emptyStep()],
    },
    hints: scan.hints,
  };
}

const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

/** Liegt noch ein ungesichertes gescanntes Rezept da? */
export function useHasScanDraft(): boolean {
  const has = () => loadScanDraft() !== null;
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    has,
    has,
  );
}

/** Bleibt bis zum Sichern oder Verwerfen gespeichert, damit ein Neuladen den Scan nicht kostet. */
export function storeScanDraft(value: ScanDraft): void {
  writeJson(DRAFT_KEY, value);
  emit();
}
export function loadScanDraft(): ScanDraft | null {
  const value = readJson<ScanDraft | null>(DRAFT_KEY, null);
  return value?.draft && Array.isArray(value.draft.ingredients) && Array.isArray(value.draft.steps) ? value : null;
}
export function clearScanDraft(): void {
  getStore().remove(DRAFT_KEY);
  emit();
}
