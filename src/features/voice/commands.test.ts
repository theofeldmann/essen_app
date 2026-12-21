import { parseCommand } from './commands';

describe('Sprachbefehle', () => {
  it.each([
    ['weiter', 'next'],
    ['Nächster Schritt', 'next'],
    ['fertig', 'next'],
    ['zurück', 'back'],
    ['geh mal zurück bitte', 'back'],
    ['Timer starten', 'timer'],
    ['starte den Wecker', 'timer'],
    ['vorlesen', 'read'],
    ['lies das nochmal', 'read'],
    ['welche Zutaten', 'ingredients'],
    ['stopp', 'stop'],
  ])('„%s“ → %s', (text, cmd) => {
    expect(parseCommand(text)).toBe(cmd);
  });

  it('nimmt bei mehreren Befehlen den zuletzt gesagten', () => {
    expect(parseCommand('weiter nein zurück')).toBe('back');
    expect(parseCommand('zurück ach doch weiter')).toBe('next');
  });

  it('ignoriert Unbekanntes und Teilwörter', () => {
    expect(parseCommand('')).toBeNull();
    expect(parseCommand('das riecht gut')).toBeNull();
    expect(parseCommand('weiterhin')).toBeNull();
    expect(parseCommand('Fertiggericht')).toBeNull();
  });
});
