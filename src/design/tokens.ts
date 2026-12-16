/**
 * Design-Tokens aus DESIGN.md (Richtung A · Klar).
 * Farben, Typografie, Abstände und Radien leben nur hier – Screens greifen über useTokens() zu.
 */

export const palette = {
  light: {
    bg: '#FFFFFF',
    fill: '#F2F2F7',
    text: '#1C1C1E',
    textSecondary: '#6C6C70',
    textTertiary: '#3A3A3C',
    separator: '#D8D8DE',
    accent: '#C2410C',
    onAccent: '#FFFFFF',
    accentSoft: '#FFF1E8',
    track: '#E5E5EA',
    photoPlaceholder: '#F4E4D4',
  },
  dark: {
    bg: '#000000',
    fill: '#1C1C1E',
    text: '#FFFFFF',
    textSecondary: '#AEAEB2',
    textTertiary: '#D1D1D6',
    separator: '#38383A',
    accent: '#FF9F0A',
    onAccent: '#000000',
    accentSoft: '#2C1C08',
    track: '#3A3A3C',
    photoPlaceholder: '#2C2219',
  },
} as const;

export type ColorScheme = keyof typeof palette;
export type Colors = { [K in keyof (typeof palette)['light']]: string };

/** Textpaare, die mindestens 4,5:1 Kontrast haben müssen (siehe contrast.test.ts). */
export const textPairs: readonly [fg: keyof Colors, bg: keyof Colors][] = [
  ['text', 'bg'],
  ['text', 'fill'],
  ['textSecondary', 'bg'],
  ['textSecondary', 'fill'],
  ['textTertiary', 'bg'],
  ['onAccent', 'accent'],
  ['accent', 'bg'],
  ['accent', 'accentSoft'],
  ['text', 'accentSoft'],
];

/** Bedienelemente, die sich mit mindestens 3:1 abheben müssen (WCAG 1.4.11). */
export const controlPairs: readonly [fg: keyof Colors, bg: keyof Colors][] = [
  ['accent', 'bg'],
  ['accent', 'track'],
];

export const spacing = {
  xxs: 4,
  xs: 8,
  sm: 12,
  md: 16,
  lg: 20,
  xl: 24,
  /** Seitenrand */
  page: 20,
} as const;

export const radius = {
  list: 12,
  button: 16,
  cookButton: 20,
  pill: 999,
} as const;

/** Mindestgröße für Tippflächen (Apple HIG). */
export const minTouch = 44;

/**
 * Typografie: Systemschrift (SF Pro). Größen sind die Default-Werte der iOS-Text-Styles;
 * mit allowFontScaling (Standard in RN) skaliert Dynamic Type automatisch.
 */
export const type = {
  largeTitle: { fontSize: 34, lineHeight: 41, fontWeight: '700', letterSpacing: -0.4 },
  title3: { fontSize: 20, lineHeight: 25, fontWeight: '700' },
  headline: { fontSize: 17, lineHeight: 22, fontWeight: '600' },
  body: { fontSize: 17, lineHeight: 22, fontWeight: '400' },
  cookBody: { fontSize: 20, lineHeight: 28, fontWeight: '400' },
  subheadline: { fontSize: 15, lineHeight: 20, fontWeight: '400' },
  footnote: { fontSize: 13, lineHeight: 18, fontWeight: '400' },
  kicker: { fontSize: 13, lineHeight: 18, fontWeight: '600', letterSpacing: 0.6, textTransform: 'uppercase' },
  button: { fontSize: 18, lineHeight: 22, fontWeight: '600' },
  cookButton: { fontSize: 20, lineHeight: 24, fontWeight: '600' },
} as const;
