import { router } from 'expo-router';
import { FlatList, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { LargeTitle } from '@/components/list-header';
import { RecipeCard } from '@/components/recipe-card';
import { Button, Centered, IconButton } from '@/components/ui';
import { radius, spacing, type } from '@/design/tokens';
import { useTokens } from '@/design/use-tokens';
import { scanAvailable } from '@/features/scan/config';
import { useHasScanDraft } from '@/features/scan/scan-draft';
import { useOwnRecipes } from '@/lib/recipes-store';

export default function MeineScreen() {
  const { colors } = useTokens();
  const own = useOwnRecipes();
  const create = () => router.push('/editor/neu');
  const hasScanDraft = useHasScanDraft();
  const resumeScan = () => router.push({ pathname: '/editor/[id]', params: { id: 'neu', quelle: 'scan' } });
  const scan = () => router.push('/scan');

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.bg }]} edges={['top', 'left', 'right']}>
      <FlatList
        data={own}
        keyExtractor={(r) => r.id}
        contentContainerStyle={styles.content}
        ListHeaderComponent={
          <Centered style={styles.header}>
            <LargeTitle
              title="Meine"
              right={
                own.length ? (
                  <>
                    {scanAvailable ? <IconButton icon="camera" label="Rezept scannen" onPress={scan} /> : null}
                    <IconButton icon="plus" label="Neues Rezept" onPress={create} />
                  </>
                ) : null
              }
            />
            <Text style={[type.subheadline, { color: colors.textSecondary }]}>
              Deine eigenen Rezepte. Sie bleiben in diesem Browser gespeichert.
            </Text>
            {hasScanDraft ? (
              <Button title="Scan weiter prüfen" icon="pencil" variant="secondary" onPress={resumeScan} style={{ marginTop: spacing.sm }} />
            ) : null}
          </Centered>
        }
        renderItem={({ item }) => (
          <Centered>
            <RecipeCard recipe={item} />
          </Centered>
        )}
        ItemSeparatorComponent={() => <View style={{ height: spacing.xl }} />}
        ListEmptyComponent={
          <Centered style={[styles.empty, { backgroundColor: colors.fill }]}>
            <Text style={[type.headline, { color: colors.text, textAlign: 'center' }]}>Noch keine eigenen Rezepte</Text>
            <Text style={[type.subheadline, { color: colors.textSecondary, textAlign: 'center' }]}>
              Leg dein erstes Rezept an: Zutaten, Schritte und Timer – danach kannst du es im Kochmodus kochen.
            </Text>
            <Button title="Neues Rezept" icon="plus" onPress={create} style={{ alignSelf: 'stretch' }} />
            {scanAvailable ? (
              <Button title="Rezept scannen" icon="camera" variant="secondary" onPress={scan} style={{ alignSelf: 'stretch' }} />
            ) : null}
          </Centered>
        }
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  content: { paddingHorizontal: spacing.page, paddingBottom: spacing.xl },
  header: { gap: spacing.xxs, marginBottom: spacing.lg },
  empty: { borderRadius: radius.list, padding: spacing.lg, gap: spacing.sm },
});
