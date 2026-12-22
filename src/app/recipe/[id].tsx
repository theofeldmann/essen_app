import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Illustration } from '@/components/illustration';
import { IngredientList } from '@/components/ingredient-list';
import { NotFound } from '@/components/not-found';
import { Button, Centered, IconButton, SectionHeader, Stepper } from '@/components/ui';
import { hairline, radius, spacing, type } from '@/design/tokens';
import { useTokens } from '@/design/use-tokens';
import {
  clearProgress,
  formatDuration,
  formatTimerLabel,
  hasStarted,
  loadProgress,
  saveProgress,
  type CookProgress,
} from '@/features/cook/cook-state';
import { goBack } from '@/lib/navigation';
import { useRecipe } from '@/lib/recipes-store';
import { nextServings, scaleFactor } from '@/lib/scaling';
import { recipeMeta } from '@/lib/search';


export default function RecipeScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const recipe = useRecipe(id);
  const { colors } = useTokens();
  const insets = useSafeAreaInsets();
  const [servings, setServings] = useState<number | null>(null);
  const [progress, setProgress] = useState<CookProgress | null>(null);

  // Beim Zurückkehren aus dem Kochmodus Fortschritt neu lesen
  useFocusEffect(
    useCallback(() => {
      if (!recipe) return;
      const p = loadProgress(recipe);
      setProgress(p);
      if (p) setServings(p.servings);
    }, [recipe]),
  );

  if (!recipe) return <NotFound />;

  const current = servings ?? recipe.servings;
  const factor = scaleFactor(recipe.servings, current);
  const total = recipe.steps.length;

  const startCooking = (fresh: boolean) => {
    if (fresh || !progress) {
      saveProgress(recipe.id, { stepIndex: 0, servings: current, timers: {}, alarmed: [] });
    } else {
      saveProgress(recipe.id, { ...progress, servings: current });
    }
    router.push({ pathname: '/cook/[id]', params: { id: recipe.id } });
  };

  return (
    <View style={[styles.flex, { backgroundColor: colors.bg }]}>
      <ScrollView contentContainerStyle={{ paddingBottom: 140 + insets.bottom }}>
        <Centered>
          <View>
            <Illustration name={recipe.illustration} style={{ height: 300 + insets.top }} label={`Illustration: ${recipe.title}`} />
            <View style={[styles.overlay, { top: insets.top + spacing.xs }]}>
              <IconButton icon="chevron.left" label="Zurück" variant="overlay" onPress={goBack} />
              {recipe.source === 'own' ? (
                <IconButton
                  icon="pencil"
                  label="Rezept bearbeiten"
                  variant="overlay"
                  onPress={() => router.push({ pathname: '/editor/[id]', params: { id: recipe.id } })}
                />
              ) : null}
            </View>
          </View>

          <View style={styles.body}>
            <Text style={[type.kicker, { color: colors.accent }]}>{recipeMeta(recipe, formatDuration)}</Text>
            <Text accessibilityRole="header" aria-level={1} style={[type.largeTitle, { color: colors.text }]}>
              {recipe.title}
            </Text>
            {recipe.intro ? <Text style={[type.body, { color: colors.textTertiary }]}>{recipe.intro}</Text> : null}

            <View style={[styles.hairline, { backgroundColor: colors.separator }]} />

            <SectionHeader
              title="Zutaten"
              right={<Stepper value={current} unit={recipe.servingsUnit} onChange={setServings} next={nextServings} />}
            />
            <IngredientList ingredients={recipe.ingredients} factor={factor} />

            <View style={[styles.hairline, { backgroundColor: colors.separator }]} />

            <SectionHeader title="Schritte" />
            <View style={{ gap: spacing.md }}>
              {recipe.steps.map((s, i) => (
                <View key={s.id} style={styles.stepRow}>
                  <View style={[styles.stepNum, { backgroundColor: colors.accentSoft }]}>
                    <Text style={[type.headline, { color: colors.accent }]}>{i + 1}</Text>
                  </View>
                  <View style={{ flex: 1, gap: 2 }}>
                    {s.title ? <Text style={[type.headline, { color: colors.text }]}>{s.title}</Text> : null}
                    <Text style={[type.body, { color: colors.textSecondary }]}>{s.body}</Text>
                    {s.timerSeconds ? (
                      <Text style={[type.footnote, { color: colors.accent }]}>Timer {formatTimerLabel(s.timerSeconds)}</Text>
                    ) : null}
                  </View>
                </View>
              ))}
            </View>
          </View>
        </Centered>
      </ScrollView>

      <View
        style={[
          styles.footer,
          { backgroundColor: colors.bg, borderTopColor: colors.separator, paddingBottom: Math.max(insets.bottom, spacing.md) },
        ]}>
        <Centered style={{ gap: spacing.xs }}>
          {hasStarted(progress) && progress ? (
            <>
              <Button
                title={`Weiterkochen · Schritt ${progress.stepIndex + 1} von ${total}`}
                icon="play.fill"
                onPress={() => startCooking(false)}
              />
              <Button
                title="Von vorn beginnen"
                variant="secondary"
                height={44}
                onPress={() => {
                  clearProgress(recipe.id);
                  startCooking(true);
                }}
              />
            </>
          ) : (
            <Button title="Kochen starten" icon="play.fill" onPress={() => startCooking(true)} />
          )}
        </Centered>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  overlay: {
    position: 'absolute',
    left: spacing.md,
    right: spacing.md,
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  body: { paddingHorizontal: spacing.page, paddingTop: spacing.lg, gap: spacing.sm },
  hairline: { height: hairline, marginVertical: spacing.xs },
  stepRow: { flexDirection: 'row', gap: spacing.sm, alignItems: 'flex-start' },
  stepNum: { width: 32, height: 32, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  footer: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    paddingTop: spacing.sm,
    paddingHorizontal: spacing.page,
    borderTopWidth: hairline,
  },
});
