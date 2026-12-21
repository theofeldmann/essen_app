import { Pressable, StyleSheet, Text, TextInput, View, type TextInputProps } from 'react-native';

import { minTouch, radius, spacing, type } from '@/design/tokens';
import { useTokens } from '@/design/use-tokens';

type FieldProps = TextInputProps & { label: string; error?: boolean; flex?: number };

/** Eingabefeld mit sichtbarer Beschriftung (auch für VoiceOver). */
export function Field({ label, error, flex, style, multiline, ...rest }: FieldProps) {
  const { colors, scheme } = useTokens();
  const red = scheme === 'dark' ? '#FF6961' : '#D70015';
  return (
    <View style={[{ gap: 4 }, flex !== undefined ? { flex } : null]}>
      <Text style={[type.footnote, { color: error ? red : colors.textSecondary }]}>{label}</Text>
      <TextInput
        accessibilityLabel={label}
        placeholderTextColor={colors.textSecondary}
        multiline={multiline}
        style={[
          type.body,
          styles.input,
          {
            color: colors.text,
            backgroundColor: colors.fill,
            borderColor: error ? red : 'transparent',
            minHeight: multiline ? 96 : minTouch,
            textAlignVertical: multiline ? 'top' : 'center',
          },
          style,
        ]}
        {...rest}
      />
    </View>
  );
}

export function Chip({ label, selected, onPress }: { label: string; selected: boolean; onPress: () => void }) {
  const { colors } = useTokens();
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityState={{ checked: selected }}
      aria-checked={selected}
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [
        styles.chip,
        {
          backgroundColor: selected ? colors.accent : colors.bg,
          borderColor: selected ? colors.accent : colors.separator,
          opacity: pressed ? 0.7 : 1,
        },
      ]}>
      <Text style={[type.subheadline, { color: selected ? colors.onAccent : colors.text }]} numberOfLines={1}>
        {selected ? '✓ ' : ''}
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  input: {
    borderRadius: radius.list - 2,
    borderWidth: 1.5,
    paddingHorizontal: spacing.sm,
    paddingVertical: 10,
    outlineStyle: 'none',
  } as object,
  chip: {
    minHeight: minTouch,
    paddingHorizontal: spacing.sm,
    borderRadius: radius.pill,
    borderWidth: 1,
    justifyContent: 'center',
  },
});
