import { router } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/ui';
import { spacing, type } from '@/design/tokens';
import { useTokens } from '@/design/use-tokens';

export function NotFound({ text = 'Dieses Rezept gibt es nicht (mehr).' }: { text?: string }) {
  const { colors } = useTokens();
  return (
    <View style={[styles.wrap, { backgroundColor: colors.bg }]}>
      <Text accessibilityRole="header" style={[type.title3, { color: colors.text, textAlign: 'center' }]}>
        {text}
      </Text>
      <Button title="Zu den Rezepten" onPress={() => router.replace('/')} />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.lg, padding: spacing.page },
});
