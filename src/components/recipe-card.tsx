import { Link } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Illustration } from '@/components/illustration';
import { radius, spacing, type } from '@/design/tokens';
import { useTokens } from '@/design/use-tokens';
import { formatDuration } from '@/features/cook/cook-state';
import type { Recipe } from '@/lib/recipe-types';
import { recipeMeta } from '@/lib/search';

export function RecipeCard({ recipe }: { recipe: Recipe }) {
  const { colors } = useTokens();
  const meta = recipeMeta(recipe, formatDuration);
  return (
    <Link href={{ pathname: '/recipe/[id]', params: { id: recipe.id } }} asChild>
      <Pressable
        accessibilityRole="link"
        accessibilityLabel={`${recipe.title}. ${meta}`}
        style={({ pressed }) => [styles.card, { opacity: pressed ? 0.8 : 1 }]}>
        <Illustration name={recipe.illustration} style={styles.image} />
        <View style={styles.text}>
          <Text style={[type.headline, styles.title, { color: colors.text }]} numberOfLines={2}>
            {recipe.title}
          </Text>
          <Text style={[type.subheadline, { color: colors.textSecondary }]} numberOfLines={1}>
            {recipe.source === 'own' ? `Eigenes Rezept · ${meta}` : meta}
          </Text>
        </View>
      </Pressable>
    </Link>
  );
}

const styles = StyleSheet.create({
  card: { gap: spacing.xs },
  image: { height: 180, borderRadius: radius.button },
  text: { gap: 2, paddingHorizontal: 2 },
  title: { fontSize: 18, lineHeight: 23 },
});
