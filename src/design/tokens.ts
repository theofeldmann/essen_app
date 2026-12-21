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
    /** Rahmen von Eingabefeldern und Umschaltern (mind. 3:1 zu bg und fill) */
    controlOutline: '#86868B',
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
    controlOutline: '#8E8E93',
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
  ['controlOutline', 'bg'],
  ['controlOutline', 'fill'],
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

/** Haarlinie zwischen Abschnitten (DESIGN.md: separator, 0,5 pt). */
export const hairline = 0.5;

/** Rahmen des Timer-Knopfs in `accent`, damit er sich mit 3:1 abhebt (DESIGN.md Abschnitt 1). */
export const controlBorder = 1.5;

/** Feste Größen aus DESIGN.md (Abschnitt 3 und 4), in pt. */
export const size = {
  /** „Fertig“- und Zurück-Knopf im Kochmodus */
  cookButton: 64,
  /** „Kochen starten“ auf der Rezeptseite */
  startButton: 56,
  /** Pillen („Folgen“) und segmentierte Auswahl */
  pill: 44,
  /** Icon-Knöpfe (rund) */
  iconButton: 44,
  /** Avatar in der Autor-Zeile */
  avatar: 40,
} as const;

/** Bewegung (DESIGN.md Abschnitt 6). Bei „Bewegung reduzieren“ überblenden statt schieben. */
export const motion = {
  stepTransition: { durationMs: 250, damping: 20 },
  likePop: { scale: [1, 1.15, 1] as const },
} as const;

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
  caption2: { fontSize: 10, lineHeight: 13, fontWeight: '500' },
} as const;
