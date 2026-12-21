import { type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View, type PressableProps, type StyleProp, type ViewStyle } from 'react-native';

import { Icon, type IconName } from '@/components/icon';
import { minTouch, radius, size, spacing, type } from '@/design/tokens';
import { useTokens } from '@/design/use-tokens';

/** Inhaltsbreite auf großen Bildschirmen begrenzen (App bleibt handy-förmig). */
export const MAX_WIDTH = 560;

export function Centered({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[styles.centered, style]}>{children}</View>;
}

type IconButtonProps = Omit<PressableProps, 'children' | 'style'> & {
  icon: IconName;
  label: string;
  /** solid = runder Knopf mit Fläche; overlay = weiß 92 % über Bildern; plain = nur Icon */
  variant?: 'solid' | 'overlay' | 'plain' | 'accent';
  selected?: boolean;
  style?: StyleProp<ViewStyle>;
};

export function IconButton({ icon, label, variant = 'solid', selected, style, ...rest }: IconButtonProps) {
  const { colors } = useTokens();
  const bg =
    variant === 'solid'
      ? colors.fill
      : variant === 'overlay'
        ? 'rgba(255,255,255,0.92)'
        : variant === 'accent'
          ? colors.accent
          : 'transparent';
  const fg = variant === 'overlay' ? '#1C1C1E' : variant === 'accent' ? colors.onAccent : selected ? colors.accent : colors.text;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={selected === undefined ? undefined : { selected }}
      aria-pressed={selected}
      hitSlop={4}
      style={({ pressed }) => [styles.iconButton, { backgroundColor: bg, opacity: pressed ? 0.6 : 1 }, style]}
      {...rest}>
      <Icon name={icon} size={22} color={fg} />
    </Pressable>
  );
}

type ButtonProps = Omit<PressableProps, 'children' | 'style'> & {
  title: string;
  icon?: IconName;
  variant?: 'primary' | 'secondary' | 'destructive';
  height?: number;
  style?: StyleProp<ViewStyle>;
};

export function Button({ title, icon, variant = 'primary', height = size.startButton, style, disabled, ...rest }: ButtonProps) {
  const { colors, scheme } = useTokens();
  const bg = variant === 'primary' ? colors.accent : colors.fill;
  const red = scheme === 'dark' ? '#FF6961' : '#D70015';
  const fg = variant === 'primary' ? colors.onAccent : variant === 'destructive' ? red : colors.accent;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: !!disabled }}
      disabled={disabled}
      style={({ pressed }) => [
        styles.button,
        { backgroundColor: bg, minHeight: height, opacity: disabled ? 0.4 : pressed ? 0.75 : 1 },
        style,
      ]}
      {...rest}>
      {icon ? <Icon name={icon} size={20} color={fg} /> : null}
      <Text style={[type.button, { color: fg }]} numberOfLines={1}>
        {title}
      </Text>
    </Pressable>
  );
}

export function SectionHeader({ title, right }: { title: string; right?: ReactNode }) {
  const { colors } = useTokens();
  return (
    <View style={styles.sectionHeader}>
      <Text accessibilityRole="header" aria-level={2} style={[type.title3, { color: colors.text, flex: 1 }]}>
        {title}
      </Text>
      {right}
    </View>
  );
}

/** Portionen-Stepper „− 12 Stück +“ */
export function Stepper({
  value,
  unit,
  onChange,
  next,
}: {
  value: number;
  unit: string;
  onChange: (v: number) => void;
  next: (v: number, dir: 1 | -1) => number;
}) {
  const { colors } = useTokens();
  return (
    <View style={[styles.stepper, { backgroundColor: colors.fill }]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Weniger Portionen"
        disabled={value <= 1}
        onPress={() => onChange(next(value, -1))}
        style={({ pressed }) => [styles.stepperBtn, { opacity: value <= 1 ? 0.35 : pressed ? 0.5 : 1 }]}>
        <Icon name="minus" size={20} color={colors.accent} />
      </Pressable>
      <Text
        accessibilityLiveRegion="polite"
        accessibilityLabel={`${value} ${unit}`}
        style={[type.headline, { color: colors.text, minWidth: 72, textAlign: 'center' }]}>
        {value} {unit}
      </Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Mehr Portionen"
        disabled={value >= 100}
        onPress={() => onChange(next(value, 1))}
        style={({ pressed }) => [styles.stepperBtn, { opacity: value >= 100 ? 0.35 : pressed ? 0.5 : 1 }]}>
        <Icon name="plus" size={20} color={colors.accent} />
      </Pressable>
    </View>
  );
}

export const styles = StyleSheet.create({
  centered: { width: '100%', maxWidth: MAX_WIDTH, alignSelf: 'center' },
  iconButton: {
    width: size.iconButton,
    height: size.iconButton,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  button: {
    flexDirection: 'row',
    gap: spacing.xs,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.button,
    paddingHorizontal: spacing.lg,
  },
  sectionHeader: { flexDirection: 'row', alignItems: 'center', minHeight: minTouch, gap: spacing.sm },
  stepper: { flexDirection: 'row', alignItems: 'center', borderRadius: radius.list },
  stepperBtn: { width: minTouch, height: minTouch, alignItems: 'center', justifyContent: 'center' },
});
