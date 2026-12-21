import type { Recipe } from '@/lib/recipe-types';

/** Beispielrezept, bis deine eigenen Rezepte da sind. */
export const zimtschnecken: Recipe = {
  id: 'zimtschnecken',
  title: 'Zimtschnecken',
  intro: 'Weicher Hefeteig, viel Zimt, ein Hauch Frischkäse obendrauf. Beispielrezept zum Ausprobieren des Kochmodus.',
  category: 'Backen',
  servings: 12,
  servingsUnit: 'Stück',
  totalMinutes: 110,
  illustration: 'zimtschnecken',
  source: 'builtin',
  ingredients: [
    { id: 'milch', amount: 250, unit: 'ml', name: 'Milch', note: 'lauwarm', scalable: true, group: 'Teig' },
    { id: 'hefe', amount: 7, unit: 'g', name: 'Trockenhefe', scalable: true, group: 'Teig' },
    { id: 'zucker-teig', amount: 50, unit: 'g', name: 'Zucker', scalable: true, group: 'Teig' },
    { id: 'mehl', amount: 500, unit: 'g', name: 'Mehl (Type 550)', scalable: true, group: 'Teig' },
    { id: 'ei', amount: 1, unit: null, name: 'Ei', scalable: true, group: 'Teig' },
    { id: 'butter-teig', amount: 60, unit: 'g', name: 'Butter', note: 'weich', scalable: true, group: 'Teig' },
    { id: 'salz', amount: 1, unit: 'Prise', name: 'Salz', scalable: false, group: 'Teig' },
    { id: 'butter-fuellung', amount: 80, unit: 'g', name: 'Butter', note: 'sehr weich', scalable: true, group: 'Füllung' },
    { id: 'brauner-zucker', amount: 100, unit: 'g', name: 'brauner Zucker', scalable: true, group: 'Füllung' },
    { id: 'zimt', amount: 2, unit: 'EL', name: 'Zimt', scalable: true, group: 'Füllung' },
    { id: 'frischkaese', amount: 100, unit: 'g', name: 'Frischkäse', scalable: true, group: 'Guss' },
    { id: 'puderzucker', amount: 60, unit: 'g', name: 'Puderzucker', scalable: true, group: 'Guss' },
  ],
  steps: [
    {
      id: 's1',
      title: 'Teig kneten',
      body: 'Hefe und Zucker in der lauwarmen Milch auflösen. Mit Mehl, Ei, weicher Butter und Salz etwa 10 Minuten zu einem glatten, weichen Teig kneten.',
      timerSeconds: 600,
      ingredientIds: ['milch', 'hefe', 'zucker-teig', 'mehl', 'ei', 'butter-teig', 'salz'],
    },
    {
      id: 's2',
      title: 'Gehen lassen',
      body: 'Den Teig abgedeckt an einem warmen Ort gehen lassen, bis er sich ungefähr verdoppelt hat.',
      timerSeconds: 3600,
      ingredientIds: [],
    },
    {
      id: 's3',
      title: 'Füllen und rollen',
      body: 'Teig zu einem Rechteck von etwa 40 × 30 cm ausrollen. Mit der weichen Butter bestreichen, Zucker und Zimt mischen und darüberstreuen. Von der langen Seite her aufrollen und in 12 Scheiben schneiden.',
      ingredientIds: ['butter-fuellung', 'brauner-zucker', 'zimt'],
    },
    {
      id: 's4',
      title: 'Backen',
      body: 'Schnecken mit etwas Abstand in eine gefettete Form setzen und im vorgeheizten Ofen bei 180 °C Ober-/Unterhitze goldbraun backen.',
      timerSeconds: 1320,
      ingredientIds: [],
    },
    {
      id: 's5',
      title: 'Guss',
      body: 'Frischkäse und Puderzucker glatt rühren und auf die noch warmen Schnecken streichen.',
      ingredientIds: ['frischkaese', 'puderzucker'],
    },
  ],
};
