import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { FlatList, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Icon } from '@/components/icon';
import { LargeTitle } from '@/components/list-header';
import { RecipeCard } from '@/components/recipe-card';
import { Centered, IconButton } from '@/components/ui';
import { minTouch, radius, spacing, type } from '@/design/tokens';
import { useTokens } from '@/design/use-tokens';
import { useAllRecipes } from '@/lib/recipes-store';
import { searchRecipes } from '@/lib/search';

export default function RecipesScreen() {
  const { colors } = useTokens();
  const all = useAllRecipes();
  const [query, setQuery] = useState('');
  const results = useMemo(() => searchRecipes(all, query), [all, query]);

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.bg }]} edges={['top', 'left', 'right']}>
      <FlatList
        data={results}
        keyExtractor={(r) => r.id}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.content}
        ListHeaderComponent={
          <Centered style={styles.header}>
            <LargeTitle
              title="Rezepte"
              right={
                <IconButton icon="plus" label="Neues Rezept" onPress={() => router.push('/editor/neu')} />
              }
            />
            <View style={[styles.search, { backgroundColor: colors.fill, borderColor: colors.controlOutline }]}>
              <Icon name="magnifyingglass" size={18} color={colors.textSecondary} />
              <TextInput
                value={query}
                onChangeText={setQuery}
                placeholder="Suchen nach Rezept oder Zutat"
                placeholderTextColor={colors.textSecondary}
                accessibilityLabel="Rezepte durchsuchen"
                returnKeyType="search"
                autoCorrect={false}
                style={[type.body, styles.searchInput, { color: colors.text }]}
              />
              {query ? (
                <IconButton icon="xmark" label="Suche leeren" variant="plain" onPress={() => setQuery('')} style={styles.clear} />
              ) : null}
            </View>
          </Centered>
        }
        renderItem={({ item }) => (
          <Centered>
            <RecipeCard recipe={item} />
          </Centered>
        )}
        ItemSeparatorComponent={() => <View style={{ height: spacing.xl }} />}
        ListEmptyComponent={
          <Centered>
            <Text style={[type.body, { color: colors.textSecondary, textAlign: 'center', marginTop: spacing.xl }]}>
              Kein Rezept gefunden.
            </Text>
          </Centered>
        }
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  content: { paddingHorizontal: spacing.page, paddingBottom: spacing.xl },
  header: { gap: spacing.sm, marginBottom: spacing.lg },
  search: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    borderRadius: radius.list,
    paddingLeft: spacing.sm,
    minHeight: minTouch,
    borderWidth: 1,
  },
  searchInput: { flex: 1, paddingVertical: 10, outlineStyle: 'none' } as object,
  clear: { width: minTouch, height: minTouch },
});
