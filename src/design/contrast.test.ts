import { contrastRatio } from './contrast';
import { controlPairs, palette, textPairs, type ColorScheme } from './tokens';

describe('contrastRatio', () => {
  it('berechnet bekannte Werte', () => {
    expect(contrastRatio('#000000', '#FFFFFF')).toBeCloseTo(21, 1);
    expect(contrastRatio('#FFFFFF', '#FFFFFF')).toBeCloseTo(1, 5);
  });

  it('lehnt ungültige Farben ab', () => {
    expect(() => contrastRatio('red', '#FFFFFF')).toThrow();
  });
});

describe.each(['light', 'dark'] as ColorScheme[])('Design-Tokens (%s)', (scheme) => {
  const c = palette[scheme];

  it.each(textPairs)('Text %s auf %s hat mindestens 4,5:1', (fg, bg) => {
    expect(contrastRatio(c[fg], c[bg])).toBeGreaterThanOrEqual(4.5);
  });

  it.each(controlPairs)('Bedienelement %s auf %s hat mindestens 3:1', (fg, bg) => {
    expect(contrastRatio(c[fg], c[bg])).toBeGreaterThanOrEqual(3);
  });
});
