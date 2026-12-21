/** Datenmodell der Rezepte (deckt sich mit den Supabase-Tabellen recipes/ingredients/steps). */

export type IllustrationKey =
  | 'zimtschnecken'
  | 'topf'
  | 'pfanne'
  | 'kuchen'
  | 'schuessel'
  | 'brot';

export type Ingredient = {
  id: string;
  /** null = ohne Mengenangabe („nach Geschmack“) */
  amount: number | null;
  /** z. B. „g“, „ml“, „EL“; null = Stückzahl */
  unit: string | null;
  name: string;
  note?: string;
  /** false bei „1 Prise“, „nach Geschmack“ usw. */
  scalable: boolean;
  /** Zwischenüberschrift, z. B. „Teig“, „Füllung“ */
  group?: string;
};

export type Step = {
  id: string;
  title?: string;
  body: string;
  timerSeconds?: number;
  /** Zutaten, die in diesem Schritt gebraucht werden */
  ingredientIds: string[];
};

export type Recipe = {
  id: string;
  title: string;
  intro?: string;
  /** z. B. „Backen“, „Hauptgericht“ */
  category?: string;
  servings: number;
  /** z. B. „Stück“, „Portionen“ */
  servingsUnit: string;
  totalMinutes?: number;
  illustration: IllustrationKey;
  /** builtin = fest in der App, own = im Browser angelegt */
  source: 'builtin' | 'own';
  ingredients: Ingredient[];
  steps: Step[];
  updatedAt?: string;
};
