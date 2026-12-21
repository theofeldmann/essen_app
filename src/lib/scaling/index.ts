import type { Ingredient } from '@/lib/recipe-types';

type UnitKind = 'weight' | 'volume' | 'bigWeight' | 'bigVolume' | 'spoon' | 'count';

const UNIT_KINDS: Record<string, UnitKind> = {
  g: 'weight',
  mg: 'weight',
  ml: 'volume',
  cl: 'volume',
  kg: 'bigWeight',
  l: 'bigVolume',
  el: 'spoon',
  tl: 'spoon',
  msp: 'spoon',
  tasse: 'spoon',
  tassen: 'spoon',
};

export function unitKind(unit: string | null): UnitKind {
  if (!unit) return 'count';
  return UNIT_KINDS[unit.trim().toLowerCase().replace(/\.$/, '')] ?? 'count';
}

function roundTo(value: number, step: number): number {
  return Math.round(value / step) * step;
}

/** Rundet eine umgerechnete Menge so, wie man in der Küche abmisst. */
export function roundForUnit(value: number, unit: string | null): number {
  if (value <= 0) return 0;
  switch (unitKind(unit)) {
    case 'weight':
    case 'volume':
      if (value >= 1000) return roundTo(value, 10);
      if (value >= 100) return roundTo(value, 5);
      if (value >= 10) return roundTo(value, 1);
      return Math.max(0.5, roundTo(value, 0.5));
    case 'bigWeight':
    case 'bigVolume':
      return Math.max(0.05, roundTo(value, 0.05));
    case 'spoon':
      return Math.max(0.25, roundTo(value, 0.25));
    case 'count':
      return Math.max(0.5, roundTo(value, 0.5));
  }
}

const FRACTIONS: Record<string, string> = { '0.25': '¼', '0.5': '½', '0.75': '¾' };

/** Zahl im deutschen Format; Viertel/Halbe als Bruchzeichen (z. B. 1½). */
export function formatNumber(value: number, useFractions: boolean): string {
  const whole = Math.floor(value + 1e-9);
  const rest = Math.round((value - whole) * 100) / 100;
  if (useFractions && rest > 0) {
    const glyph = FRACTIONS[String(rest)];
    if (glyph) return whole === 0 ? glyph : `${whole}${glyph}`;
  }
  const rounded = Math.round(value * 100) / 100;
  return String(rounded).replace('.', ',');
}

// Kein \b: ß zählt in JS-Regex nicht als Wortzeichen.
const EGG = /^(eier|ei|eigelbe?|eiweiße?)(?=$|[\s,(])/i;

export type FormattedIngredient = { amount: string; name: string };

/**
 * Menge einer Zutat für einen Umrechnungsfaktor anzeigen.
 * Nicht skalierbare Zutaten und Zutaten ohne Menge bleiben unverändert.
 */
export function formatIngredient(ingredient: Ingredient, factor: number): FormattedIngredient {
  const name = ingredient.note ? `${ingredient.name}, ${ingredient.note}` : ingredient.name;
  if (ingredient.amount === null) {
    return { amount: ingredient.unit ?? '', name };
  }
  const raw = ingredient.scalable ? ingredient.amount * factor : ingredient.amount;
  const kind = unitKind(ingredient.unit);
  const value = ingredient.scalable ? roundForUnit(raw, ingredient.unit) : raw;
  const unit = ingredient.unit ? ` ${ingredient.unit}` : '';

  // Halbe Eier ergeben keinen Sinn: „1–2 Eier“ statt „1½ Eier“.
  if (kind === 'count' && EGG.test(ingredient.name) && value % 1 !== 0) {
    const low = Math.floor(value);
    const high = Math.ceil(value);
    return { amount: low === 0 ? `${high}${unit}` : `${low}–${high}${unit}`, name };
  }

  const useFractions = kind === 'spoon' || kind === 'count';
  return { amount: `${formatNumber(value, useFractions)}${unit}`, name };
}

/** Faktor zwischen gewünschten und im Rezept angegebenen Portionen. */
export function scaleFactor(recipeServings: number, wantedServings: number): number {
  if (recipeServings <= 0 || wantedServings <= 0) return 1;
  return wantedServings / recipeServings;
}

/** Sinnvolle Schritte für den Portionen-Stepper. */
export function nextServings(current: number, direction: 1 | -1): number {
  // Ab 8 in Zweierschritten; abwärts erst oberhalb von 8, damit 8 → 7 → 6 geht.
  const step = (direction === 1 ? current >= 8 : current > 8) ? 2 : 1;
  const next = current + direction * step;
  return Math.min(100, Math.max(1, next));
}
