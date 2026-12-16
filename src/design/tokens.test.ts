import { minTouch, size, spacing } from './tokens';

describe('Größen-Tokens', () => {
  it.each(['cookButton', 'startButton', 'pill', 'iconButton'] as const)(
    '%s erfüllt die Mindest-Tippfläche von 44 pt',
    (key) => {
      expect(size[key]).toBeGreaterThanOrEqual(minTouch);
    },
  );

  it('Kochmodus-Knöpfe sind größer als normale Knöpfe (mehlige Finger)', () => {
    expect(size.cookButton).toBeGreaterThan(size.startButton);
  });

  it('Abstände liegen auf dem 4-pt-Raster', () => {
    for (const value of Object.values(spacing)) {
      expect(value % 4).toBe(0);
    }
  });
});
