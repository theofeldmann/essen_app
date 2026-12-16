import { useColorScheme } from 'react-native';

import { palette, type ColorScheme, type Colors } from './tokens';

/** Liefert die Farben passend zur System-Einstellung (Hell/Dunkel). */
export function useTokens(): { scheme: ColorScheme; colors: Colors } {
  const scheme: ColorScheme = useColorScheme() === 'dark' ? 'dark' : 'light';
  return { scheme, colors: palette[scheme] };
}
