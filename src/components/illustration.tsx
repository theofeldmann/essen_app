import { View, type ViewStyle } from 'react-native';
import Svg, { Circle, Ellipse, G, Path, Rect } from 'react-native-svg';

import { useTokens } from '@/design/use-tokens';
import type { IllustrationKey } from '@/lib/recipe-types';

/**
 * Gezeichnete Rezept-Illustrationen: flach, warme Töne, Akzent #C2410C.
 * Hintergrund folgt Hell/Dunkel (photoPlaceholder), die Speisen bleiben farbig.
 */

const C = {
  accent: '#C2410C',
  accentDark: '#9A3412',
  dough: '#E3A869',
  doughDark: '#B86F33',
  cinnamon: '#7C3A12',
  cream: '#FFF8EE',
  plate: '#FFFFFF',
  plateShade: '#EADBCB',
  steel: '#5B5B63',
  steelDark: '#3A3A40',
  green: '#5E8C3A',
  greenLight: '#8DB255',
  tomato: '#D9481C',
  yolk: '#F6B21A',
  crust: '#B5651D',
  crumb: '#F3D7A6',
  berry: '#B4234A',
};

type Props = { name: IllustrationKey; style?: ViewStyle; label?: string };

export const ILLUSTRATION_LABELS: Record<IllustrationKey, string> = {
  zimtschnecken: 'Zimtschnecken',
  topf: 'Topf',
  pfanne: 'Pfanne',
  kuchen: 'Kuchen',
  schuessel: 'Schüssel',
  brot: 'Brot',
};

export const ILLUSTRATION_KEYS = Object.keys(ILLUSTRATION_LABELS) as IllustrationKey[];

export function Illustration({ name, style, label }: Props) {
  const { colors, scheme } = useTokens();
  const table = scheme === 'dark' ? '#3A2C20' : '#EBD3BC';
  return (
    <View
      style={[{ backgroundColor: colors.photoPlaceholder, overflow: 'hidden' }, style]}
      accessible={!!label}
      accessibilityRole={label ? 'image' : undefined}
      accessibilityLabel={label}>
      <Svg width="100%" height="100%" viewBox="0 0 400 300" preserveAspectRatio="xMidYMid slice">
        <Circle cx={330} cy={40} r={70} fill={table} opacity={0.6} />
        <Circle cx={60} cy={270} r={90} fill={table} opacity={0.6} />
        {DRAWINGS[name]()}
      </Svg>
    </View>
  );
}

/** Spirale aus Halbkreisen mit wachsendem Radius. */
function spiralPath(cx: number, cy: number, d: number, turns: number): string {
  let x = cx - d;
  let path = `M${x} ${cy}`;
  for (let i = 1; i <= turns; i++) {
    const r = d * i;
    const dx = (i % 2 === 1 ? 2 : -2) * r;
    path += ` a${r} ${r} 0 0 1 ${dx} 0`;
    x += dx;
  }
  return path;
}

function Spiral({ cx, cy, r }: { cx: number; cy: number; r: number }) {
  // Schnecke: Teigkreis mit Zimt-Spirale und Guss
  const s = r / 40;
  return (
    <G>
      <Ellipse cx={cx} cy={cy + 6 * s} rx={r} ry={r * 0.92} fill={C.doughDark} />
      <Circle cx={cx} cy={cy} r={r} fill={C.dough} />
      <Path d={spiralPath(cx, cy, r / 7, 5)} stroke={C.cinnamon} strokeWidth={4.5 * s} strokeLinecap="round" fill="none" />
      <Path
        d={`M${cx - r * 0.8} ${cy - r * 0.2} q${r * 0.3} ${-r * 0.35} ${r * 0.6} 0 t${r * 0.6} 0 t${r * 0.6} 0`}
        stroke={C.cream}
        strokeWidth={6 * s}
        strokeLinecap="round"
        fill="none"
      />
    </G>
  );
}

const DRAWINGS: Record<IllustrationKey, () => React.ReactNode> = {
  zimtschnecken: () => (
    <G>
      <Ellipse cx={200} cy={190} rx={165} ry={78} fill={C.plateShade} />
      <Ellipse cx={200} cy={182} rx={160} ry={74} fill={C.plate} />
      <Ellipse cx={200} cy={182} rx={122} ry={52} fill="none" stroke={C.plateShade} strokeWidth={3} />
      <Spiral cx={135} cy={170} r={46} />
      <Spiral cx={262} cy={168} r={46} />
      <Spiral cx={200} cy={205} r={50} />
      <G transform="rotate(-18 330 95)">
        <Rect x={285} y={88} width={92} height={13} rx={6} fill={C.cinnamon} />
        <Rect x={290} y={104} width={84} height={11} rx={5} fill={C.doughDark} />
      </G>
      <Circle cx={60} cy={80} r={5} fill={C.cinnamon} />
      <Circle cx={80} cy={60} r={3.5} fill={C.cinnamon} />
      <Circle cx={48} cy={110} r={3} fill={C.cinnamon} />
    </G>
  ),
  topf: () => (
    <G>
      <Path d="M150 70c-14-18 14-24 0-42M200 64c-14-18 14-24 0-42M250 70c-14-18 14-24 0-42" stroke={C.cream} strokeWidth={8} strokeLinecap="round" fill="none" />
      <Rect x={82} y={128} width={40} height={18} rx={9} fill={C.steelDark} />
      <Rect x={278} y={128} width={40} height={18} rx={9} fill={C.steelDark} />
      <Path d="M108 120h184v95a35 35 0 01-35 35H143a35 35 0 01-35-35v-95z" fill={C.accent} />
      <Rect x={108} y={150} width={184} height={14} fill={C.accentDark} />
      <Rect x={96} y={104} width={208} height={20} rx={10} fill={C.accentDark} />
      <Rect x={186} y={88} width={28} height={18} rx={8} fill={C.steelDark} />
      <Ellipse cx={200} cy={262} rx={120} ry={10} fill="#000" opacity={0.08} />
    </G>
  ),
  pfanne: () => (
    <G>
      <Rect x={268} y={152} width={120} height={20} rx={10} fill={C.steelDark} transform="rotate(-12 268 162)" />
      <Ellipse cx={175} cy={170} rx={130} ry={82} fill={C.steelDark} />
      <Ellipse cx={175} cy={164} rx={114} ry={68} fill={C.steel} />
      <Ellipse cx={140} cy={160} rx={42} ry={30} fill={C.cream} />
      <Circle cx={140} cy={158} r={15} fill={C.yolk} />
      <Ellipse cx={215} cy={182} rx={38} ry={26} fill={C.cream} />
      <Circle cx={215} cy={180} r={13} fill={C.yolk} />
      <Circle cx={200} cy={130} r={10} fill={C.tomato} />
      <Circle cx={232} cy={140} r={8} fill={C.tomato} />
      <Path d="M100 196q8-10 16 0M245 120q8-10 16 0M170 205q8-10 16 0" stroke={C.green} strokeWidth={5} strokeLinecap="round" fill="none" />
    </G>
  ),
  kuchen: () => (
    <G>
      <Ellipse cx={200} cy={225} rx={150} ry={40} fill={C.plateShade} />
      <Ellipse cx={200} cy={220} rx={145} ry={36} fill={C.plate} />
      <Path d="M90 210l210-60v48l-210 30z" fill={C.crumb} />
      <Path d="M90 210l210-60v14l-210 60z" fill={C.dough} />
      <Path d="M90 232l210-34" stroke={C.berry} strokeWidth={8} />
      <Path d="M90 196l210-60 0 14-210 60z" fill={C.cream} />
      <Path d="M90 196l160-110 50 50z" fill={C.cream} />
      <Path d="M90 196l160-110 50 50" stroke={C.plateShade} strokeWidth={2} fill="none" />
      <Circle cx={255} cy={110} r={14} fill={C.berry} />
      <Circle cx={232} cy={118} r={10} fill={C.berry} />
      <Path d="M258 96q6-14 18-14" stroke={C.green} strokeWidth={4} strokeLinecap="round" fill="none" />
    </G>
  ),
  schuessel: () => (
    <G>
      <Circle cx={150} cy={130} r={34} fill={C.greenLight} />
      <Circle cx={200} cy={115} r={38} fill={C.green} />
      <Circle cx={250} cy={130} r={34} fill={C.greenLight} />
      <Circle cx={175} cy={140} r={16} fill={C.tomato} />
      <Circle cx={232} cy={142} r={14} fill={C.tomato} />
      <Circle cx={205} cy={150} r={10} fill={C.yolk} />
      <Path d="M80 150h240a120 110 0 01-240 0z" fill={C.accent} />
      <Path d="M80 150h240" stroke={C.accentDark} strokeWidth={10} strokeLinecap="round" />
      <Path d="M110 190q90 30 180 0" stroke={C.accentDark} strokeWidth={6} fill="none" opacity={0.5} />
      <Ellipse cx={200} cy={262} rx={90} ry={9} fill="#000" opacity={0.08} />
    </G>
  ),
  brot: () => (
    <G>
      <Rect x={60} y={210} width={280} height={30} rx={8} fill={C.doughDark} opacity={0.5} />
      <Path d="M80 205c0-70 55-110 120-110s120 40 120 110z" fill={C.crust} />
      <Path d="M140 120q20 25 0 55M195 105q20 30 0 70M250 120q20 25 0 55" stroke={C.crumb} strokeWidth={8} strokeLinecap="round" fill="none" />
      <Path d="M300 200l18-44 34 14z" fill={C.crumb} />
      <Circle cx={70} cy={90} r={4} fill={C.crumb} />
      <Circle cx={95} cy={72} r={3} fill={C.crumb} />
    </G>
  ),
};
