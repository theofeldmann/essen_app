import { zimtschnecken } from '@/data/recipes/zimtschnecken';
import { memoryStore, setStoreForTests } from '@/lib/storage';

import {
  clampIndex,
  clearProgress,
  formatClock,
  formatDuration,
  formatTimerLabel,
  hasStarted,
  isLastStep,
  loadProgress,
  nextIndex,
  prevIndex,
  remainingSeconds,
  saveProgress,
  stepIngredients,
} from './cook-state';

beforeEach(() => setStoreForTests(memoryStore()));
afterAll(() => setStoreForTests(null));

describe('Schritt-Navigation', () => {
  it('bleibt innerhalb der Schritte', () => {
    expect(nextIndex(0, 5)).toBe(1);
    expect(nextIndex(4, 5)).toBe(4);
    expect(prevIndex(0, 5)).toBe(0);
    expect(prevIndex(3, 5)).toBe(2);
    expect(clampIndex(99, 5)).toBe(4);
    expect(clampIndex(-2, 5)).toBe(0);
    expect(clampIndex(3, 0)).toBe(0);
  });

  it('erkennt den letzten Schritt', () => {
    expect(isLastStep(4, 5)).toBe(true);
    expect(isLastStep(3, 5)).toBe(false);
  });

  it('liefert nur die Zutaten des Schritts, in Rezept-Reihenfolge', () => {
    const step = zimtschnecken.steps[2];
    expect(stepIngredients(zimtschnecken, step).map((i) => i.id)).toEqual([
      'butter-fuellung',
      'brauner-zucker',
      'zimt',
    ]);
    expect(stepIngredients(zimtschnecken, zimtschnecken.steps[1])).toEqual([]);
  });
});

describe('Fortschritt speichern', () => {
  const now = 1_800_000_000_000;

  it('stellt Schritt, Portionen und Timer nach dem Neuladen wieder her', () => {
    saveProgress('zimtschnecken', { stepIndex: 3, servings: 6, timers: { s4: now + 60_000 } }, now);
    const p = loadProgress(zimtschnecken, now + 1000);
    expect(p).toEqual({ stepIndex: 3, servings: 6, timers: { s4: now + 60_000 }, alarmed: [], updatedAt: now });
  });

  it('klemmt einen zu großen Index (Rezept wurde gekürzt)', () => {
    saveProgress('zimtschnecken', { stepIndex: 40, servings: 12, timers: {} }, now);
    expect(loadProgress(zimtschnecken, now)?.stepIndex).toBe(4);
  });

  it('vergisst alten Fortschritt nach 12 Stunden', () => {
    saveProgress('zimtschnecken', { stepIndex: 2, servings: 12, timers: {} }, now);
    expect(loadProgress(zimtschnecken, now + 13 * 3600_000)).toBeNull();
  });

  it('ignoriert kaputte Daten und kann gelöscht werden', () => {
    expect(loadProgress(zimtschnecken, now)).toBeNull();
    saveProgress('zimtschnecken', { stepIndex: 1, servings: 0, timers: {} }, now);
    expect(loadProgress(zimtschnecken, now)?.servings).toBe(12);
    clearProgress('zimtschnecken');
    expect(loadProgress(zimtschnecken, now)).toBeNull();
  });
});

describe('Weiterkochen', () => {
  it('gilt als angefangen bei Schritt > 1 oder gestelltem Timer', () => {
    expect(hasStarted(null)).toBe(false);
    expect(hasStarted({ stepIndex: 0, servings: 12, timers: {}, updatedAt: 0 })).toBe(false);
    expect(hasStarted({ stepIndex: 0, servings: 12, timers: { s1: 5 }, updatedAt: 0 })).toBe(true);
    expect(hasStarted({ stepIndex: 2, servings: 12, timers: {}, updatedAt: 0 })).toBe(true);
  });

  it('merkt sich gemeldete Timer über das Neuladen', () => {
    saveProgress('zimtschnecken', { stepIndex: 0, servings: 12, timers: { s1: 1 }, alarmed: ['s1'] }, 1000);
    expect(loadProgress(zimtschnecken, 2000)?.alarmed).toEqual(['s1']);
  });
});

describe('Timer', () => {
  it('berechnet die Restzeit aus der Endzeit (übersteht Neuladen)', () => {
    const endsAt = 10_000_000 + 90_000;
    expect(remainingSeconds(endsAt, 10_000_000)).toBe(90);
    expect(remainingSeconds(endsAt, 10_000_000 + 89_500)).toBe(1);
    expect(remainingSeconds(endsAt, 10_000_000 + 200_000)).toBe(0);
  });

  it('formatiert die Uhr', () => {
    expect(formatClock(0)).toBe('0:00');
    expect(formatClock(65)).toBe('1:05');
    expect(formatClock(1320)).toBe('22:00');
    expect(formatClock(3600)).toBe('1:00:00');
    expect(formatClock(3725)).toBe('1:02:05');
  });

  it('formatiert Dauern', () => {
    expect(formatDuration(600)).toBe('10 Min');
    expect(formatDuration(3600)).toBe('1 h');
    expect(formatDuration(6600)).toBe('1 h 50 Min');
    expect(formatTimerLabel(600)).toBe('10 Min');
    expect(formatTimerLabel(150)).toBe('2:30 Min');
  });
});
