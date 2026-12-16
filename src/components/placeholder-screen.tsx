import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { spacing, type } from '@/design/tokens';
import { useTokens } from '@/design/use-tokens';

type Props = {
  title: string;
  description: string;
};

/** Vorläufiger Screen mit Large Title – wird in den folgenden Phasen ersetzt. */
export function PlaceholderScreen({ title, description }: Props) {
  const { colors } = useTokens();
  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.bg }]} edges={['top']}>
      <ScrollView contentContainerStyle={styles.content}>
        <Text accessibilityRole="header" style={[type.largeTitle, { color: colors.text }]}>
          {title}
        </Text>
        <View style={[styles.card, { backgroundColor: colors.fill }]}>
          <Text style={[type.body, { color: colors.textSecondary }]}>{description}</Text>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  content: { padding: spacing.page, gap: spacing.md },
  card: { borderRadius: 12, padding: spacing.md },
});
