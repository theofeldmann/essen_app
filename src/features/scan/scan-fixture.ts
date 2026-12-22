/** Beispielantwort von Claude für die Tests. */
export const pancakes = {
  lesbar: true,
  titel: 'Pfannkuchen',
  kurzbeschreibung: '',
  kategorie: 'Hauptgericht',
  portionen: 4,
  portionen_einheit: 'Stück',
  gesamtminuten: 45,
  bild: 'pfanne',
  zutaten: [
    { nr: 1, menge: 250, einheit: 'g', name: 'Mehl', hinweis: '', gruppe: '', umrechnen: true },
    { nr: 2, menge: 2, einheit: '', name: 'Eier', hinweis: '2–3 laut Rezept', gruppe: '', umrechnen: true },
    { nr: 3, menge: 0.5, einheit: 'l', name: 'Milch', hinweis: '', gruppe: '', umrechnen: true },
    { nr: 4, menge: null, einheit: '', name: 'Salz', hinweis: '', gruppe: '', umrechnen: false },
  ],
  schritte: [
    { titel: 'Teig rühren', text: 'Mehl, Eier, Milch und Salz glatt rühren.', timer_minuten: null, zutaten: [4, 1, 2, 3, 3] },
    { titel: 'Ruhen lassen', text: 'Den Teig 20 Minuten ruhen lassen.', timer_minuten: 20, zutaten: [] },
    { titel: 'Ausbacken', text: 'Portionsweise in der Pfanne goldbraun backen.', timer_minuten: null, zutaten: [] },
  ],
  unklar: ['Temperatur der Pfanne ist verdeckt'],
};
