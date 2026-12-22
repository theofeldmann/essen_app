import { type ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { spacing, type } from '@/design/tokens';
import { useTokens } from '@/design/use-tokens';

/** Large Title mit optionalem Knopf rechts. */
export function LargeTitle({ title, right }: { title: string; right?: ReactNode }) {
  const { colors } = useTokens();
  return (
    <View style={styles.row}>
      <Text accessibilityRole="header" aria-level={1} style={[type.largeTitle, { color: colors.text, flex: 1 }]}>
        {title}
      </Text>
      {right}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingTop: spacing.xs },
});
