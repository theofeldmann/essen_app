import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View, type ScrollViewInstance } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Chip, Field, Toggle } from '@/components/form';
import { Illustration, ILLUSTRATION_KEYS, ILLUSTRATION_LABELS } from '@/components/illustration';
import { NotFound } from '@/components/not-found';
import { Button, Centered, IconButton, SectionHeader } from '@/components/ui';
import { hairline, minTouch, radius, spacing, type } from '@/design/tokens';
import { useTokens } from '@/design/use-tokens';
import {
  draftToRecipe,
  emptyDraft,
  emptyIngredient,
  emptyStep,
  moveItem,
  recipeToDraft,
  type Draft,
  type DraftIngredient,
  type DraftStep,
} from '@/features/editor/draft';
import type { ValidationIssue } from '@/features/editor/validate';
import { clearScanDraft, loadScanDraft, storeScanDraft } from '@/features/scan/scan-draft';
import { confirm } from '@/lib/confirm';
import { clearProgress } from '@/features/cook/cook-state';
import { deleteOwnRecipe, getOwnRecipes, getRecipe, isBuiltinId, saveOwnRecipe } from '@/lib/recipes-store';

export default function EditorRoute() {
  const { id, quelle } = useLocalSearchParams<{ id: string; quelle?: string }>();
  const [scan] = useState(() => (quelle === 'scan' ? loadScanDraft() : null));
  const isNew = !id || id === 'neu';
  const existing = isNew ? undefined : getRecipe(id);
  if (!isNew && !existing) return <NotFound />;
  if (isNew && scan) return <Editor key="scan" initial={scan.draft} isNew hints={scan.hints} fromScan />;
  return <Editor key={id ?? 'neu'} initial={existing ? recipeToDraft(existing) : emptyDraft()} isNew={isNew} />;
}

type EditorProps = {
  initial: Draft;
  isNew: boolean;
  /** Aus einem Scan: noch nicht gesichert, deshalb vor dem Schließen immer nachfragen */
  fromScan?: boolean;
  hints?: string[];
};

const NO_HINTS: string[] = [];

function Editor({ initial, isNew, fromScan = false, hints = NO_HINTS }: EditorProps) {
  const { colors, scheme } = useTokens();
  const insets = useSafeAreaInsets();
  const [draft, setDraft] = useState<Draft>(initial);
  const [issues, setIssues] = useState<ValidationIssue[]>([]);
  const scrollRef = useRef<ScrollViewInstance>(null);
  const red = scheme === 'dark' ? '#FF6961' : '#D70015';

  // Korrekturen am Scan gleich merken: Zurückwischen oder Neuladen soll sie nicht verlieren
  useEffect(() => {
    if (fromScan && draft !== initial) storeScanDraft({ draft, hints });
  }, [draft, fromScan, hints, initial]);

  const dirty = useMemo(() => JSON.stringify(draft) !== JSON.stringify(initial), [draft, initial]);
  const hasOwnCopy = getOwnRecipes().some((r) => r.id === draft.id);
  const builtin = isBuiltinId(draft.id);
  const errorFields = new Set(issues.map((i) => i.field));

  const set = <K extends keyof Draft>(key: K, value: Draft[K]) => setDraft((d) => ({ ...d, [key]: value }));
  const setIngredient = (idx: number, patch: Partial<DraftIngredient>) =>
    setDraft((d) => ({ ...d, ingredients: d.ingredients.map((x, i) => (i === idx ? { ...x, ...patch } : x)) }));
  const setStep = (idx: number, patch: Partial<DraftStep>) =>
    setDraft((d) => ({ ...d, steps: d.steps.map((x, i) => (i === idx ? { ...x, ...patch } : x)) }));

  /** Nach dem Sichern: neues Rezept öffnen; beim Bearbeiten zurück zur (aktualisierten) Rezeptseite. */
  const leave = (savedId?: string) => {
    if (fromScan) clearScanDraft();
    if (router.canGoBack() && !(savedId && isNew)) router.back();
    else if (savedId) router.replace({ pathname: '/recipe/[id]', params: { id: savedId } });
    else router.replace('/meine');
  };

  const cancel = async () => {
    const question = fromScan ? 'Gescanntes Rezept verwerfen?' : 'Änderungen verwerfen?';
    if ((dirty || fromScan) && !(await confirm(question, 'Deine Eingaben gehen verloren.', 'Verwerfen'))) return;
    leave();
  };

  const save = () => {
    const { recipe, issues: found } = draftToRecipe(draft);
    setIssues(found);
    if (found.length > 0) {
      scrollRef.current?.scrollTo({ y: 0, animated: true });
      return;
    }
    saveOwnRecipe(recipe);
    leave(recipe.id);
  };

  const remove = async () => {
    const ok = await confirm(
      builtin ? 'Änderungen zurücksetzen?' : 'Rezept löschen?',
      builtin ? 'Das Rezept wird wieder wie ursprünglich.' : `„${draft.title || 'Ohne Namen'}“ wird aus diesem Browser gelöscht.`,
      builtin ? 'Zurücksetzen' : 'Löschen',
    );
    if (!ok) return;
    deleteOwnRecipe(draft.id);
    clearProgress(draft.id);
    if (builtin) router.replace({ pathname: '/recipe/[id]', params: { id: draft.id } });
    else router.replace('/meine');
  };

  const namedIngredients = draft.ingredients.filter((i) => i.name.trim());

  return (
    <View style={[styles.flex, { backgroundColor: colors.bg, paddingTop: insets.top }]}>
      <Centered>
        <View style={[styles.header, { borderBottomColor: colors.separator }]}>
          <Pressable accessibilityRole="button" onPress={cancel} style={styles.headerBtn} hitSlop={6}>
            <Text style={[type.body, { color: colors.accent }]}>Abbrechen</Text>
          </Pressable>
          <Text accessibilityRole="header" style={[type.headline, { color: colors.text, flex: 1, textAlign: 'center' }]} numberOfLines={1}>
            {fromScan ? 'Rezept prüfen' : isNew ? 'Neues Rezept' : 'Bearbeiten'}
          </Text>
          <Pressable accessibilityRole="button" onPress={save} style={[styles.headerBtn, { alignItems: 'flex-end' }]} hitSlop={6}>
            <Text style={[type.headline, { color: colors.accent }]}>Sichern</Text>
          </Pressable>
        </View>
      </Centered>

      <ScrollView ref={scrollRef} keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingBottom: insets.bottom + 48 }}>
        <Centered style={styles.body}>
          {issues.length > 0 ? (
            <View style={[styles.errors, { borderColor: red }]} accessibilityRole="alert" accessibilityLiveRegion="assertive">
              <Text style={[type.headline, { color: red }]}>Bitte noch ergänzen:</Text>
              {issues.map((i, n) => (
                <Text key={n} style={[type.subheadline, { color: colors.text }]}>
                  • {i.message}
                </Text>
              ))}
            </View>
          ) : null}

          {fromScan ? (
            <View style={[styles.scanNote, { backgroundColor: colors.accentSoft }]}>
              <Text style={[type.headline, { color: colors.text }]}>Bitte kurz mit dem Original vergleichen</Text>
              <Text style={[type.subheadline, { color: colors.text }]}>
                Claude hat das Rezept ausgelesen und kann sich vertun, vor allem bei Mengen und Zeiten.
              </Text>
              {hints.map((hint, n) => (
                <Text key={n} style={[type.subheadline, { color: colors.text }]}>
                  • {hint}
                </Text>
              ))}
            </View>
          ) : null}

          {/* Allgemein */}
          <Field label="Name" value={draft.title} onChangeText={(v) => set('title', v)} placeholder="z. B. Omas Linsensuppe" error={errorFields.has('title')} />
          <Field label="Kategorie" value={draft.category} onChangeText={(v) => set('category', v)} placeholder="z. B. Suppe, Backen, Hauptgericht" />
          <Field label="Kurzbeschreibung (optional)" value={draft.intro} onChangeText={(v) => set('intro', v)} multiline />
          <View style={styles.row}>
            <Field
              label="Anzahl"
              value={draft.servingsText}
              onChangeText={(v) => set('servingsText', v)}
              inputMode="numeric"
              flex={1}
              error={errorFields.has('servings')}
            />
            <Field label="Einheit" value={draft.servingsUnit} onChangeText={(v) => set('servingsUnit', v)} placeholder="Portionen" flex={1.4} />
            <Field
              label="Zeit gesamt (Min)"
              value={draft.minutesText}
              onChangeText={(v) => set('minutesText', v)}
              inputMode="numeric"
              flex={1.4}
              error={errorFields.has('minutes')}
            />
          </View>

          {/* Bild */}
          <SectionHeader title="Bild" />
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: spacing.sm }}>
            {ILLUSTRATION_KEYS.map((key) => {
              const selected = draft.illustration === key;
              return (
                <Pressable
                  key={key}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: selected }}
                  aria-checked={selected}
                  accessibilityLabel={`Bild: ${ILLUSTRATION_LABELS[key]}`}
                  onPress={() => set('illustration', key)}
                  style={[styles.thumb, { borderColor: selected ? colors.accent : 'transparent' }]}>
                  <Illustration name={key} style={styles.thumbImg} />
                </Pressable>
              );
            })}
          </ScrollView>

          {/* Zutaten */}
          <SectionHeader title="Zutaten" />
          {draft.ingredients.map((ing, idx) => (
            <View key={ing.id} style={[styles.card, { backgroundColor: colors.fill }]}>
              <View style={styles.row}>
                <Field
                  label="Menge"
                  value={ing.amountText}
                  onChangeText={(v) => setIngredient(idx, { amountText: v })}
                  placeholder="250"
                  flex={1}
                  style={{ backgroundColor: colors.bg }}
                  error={errorFields.has(`ingredients.${idx}.amount`)}
                />
                <Field
                  label="Einheit"
                  value={ing.unit}
                  onChangeText={(v) => setIngredient(idx, { unit: v })}
                  placeholder="g"
                  flex={1}
                  style={{ backgroundColor: colors.bg }}
                  autoCapitalize="none"
                />
                <Field
                  label="Zutat"
                  value={ing.name}
                  onChangeText={(v) => setIngredient(idx, { name: v })}
                  placeholder="Mehl"
                  flex={2.4}
                  style={{ backgroundColor: colors.bg }}
                  error={errorFields.has(`ingredients.${idx}.name`)}
                />
              </View>
              <View style={[styles.row, { alignItems: 'flex-end' }]}>
                <Field
                  label="Gruppe (optional)"
                  value={ing.group}
                  onChangeText={(v) => setIngredient(idx, { group: v })}
                  placeholder="z. B. Teig"
                  flex={1}
                  style={{ backgroundColor: colors.bg }}
                />
                <Toggle
                  label="umrechnen"
                  a11yLabel={`${ing.name.trim() || `Zutat ${idx + 1}`} mit Portionen umrechnen`}
                  value={ing.scalable} onChange={(v) => setIngredient(idx, { scalable: v })} />
                <IconButton
                  icon="trash"
                  label={`Zutat ${ing.name || idx + 1} entfernen`}
                  variant="plain"
                  onPress={() =>
                    setDraft((d) => ({
                      ...d,
                      ingredients: d.ingredients.filter((x) => x.id !== ing.id),
                      steps: d.steps.map((s) => ({ ...s, ingredientIds: s.ingredientIds.filter((x) => x !== ing.id) })),
                    }))
                  }
                />
              </View>
            </View>
          ))}
          <Button
            title="Zutat hinzufügen"
            icon="plus"
            variant="secondary"
            height={minTouch}
            onPress={() =>
              setDraft((d) => ({ ...d, ingredients: [...d.ingredients, emptyIngredient(d.ingredients.at(-1)?.group ?? '')] }))
            }
          />

          {/* Schritte */}
          <SectionHeader title="Schritte" />
          {draft.steps.map((step, idx) => (
            <View key={step.id} style={[styles.card, { backgroundColor: colors.fill }]}>
              <View style={[styles.row, { alignItems: 'center' }]}>
                <Text style={[type.headline, { color: colors.text, flex: 1 }]}>Schritt {idx + 1}</Text>
                <IconButton
                  icon="chevron.up"
                  label={`Schritt ${idx + 1} nach oben`}
                  variant="plain"
                  disabled={idx === 0}
                  style={{ opacity: idx === 0 ? 0.3 : 1 }}
                  onPress={() => set('steps', moveItem(draft.steps, idx, idx - 1))}
                />
                <IconButton
                  icon="chevron.down"
                  label={`Schritt ${idx + 1} nach unten`}
                  variant="plain"
                  disabled={idx === draft.steps.length - 1}
                  style={{ opacity: idx === draft.steps.length - 1 ? 0.3 : 1 }}
                  onPress={() => set('steps', moveItem(draft.steps, idx, idx + 1))}
                />
                <IconButton
                  icon="trash"
                  label={`Schritt ${idx + 1} entfernen`}
                  variant="plain"
                  disabled={draft.steps.length === 1}
                  style={{ opacity: draft.steps.length === 1 ? 0.3 : 1 }}
                  onPress={() => set('steps', draft.steps.filter((s) => s.id !== step.id))}
                />
              </View>
              <Field
                label="Überschrift (optional)"
                value={step.title}
                onChangeText={(v) => setStep(idx, { title: v })}
                placeholder="z. B. Teig kneten"
                style={{ backgroundColor: colors.bg }}
              />
              <Field
                label="Was ist zu tun?"
                value={step.body}
                onChangeText={(v) => setStep(idx, { body: v })}
                multiline
                style={{ backgroundColor: colors.bg }}
                error={errorFields.has(`steps.${idx}.body`)}
              />
              <Field
                label="Timer in Minuten (optional)"
                value={step.timerText}
                onChangeText={(v) => setStep(idx, { timerText: v })}
                inputMode="decimal"
                placeholder="z. B. 10"
                style={{ backgroundColor: colors.bg, maxWidth: 160 }}
                error={errorFields.has(`steps.${idx}.timer`)}
              />
              <Text style={[type.footnote, { color: colors.textSecondary }]}>Zutaten für diesen Schritt (antippen)</Text>
              {namedIngredients.length === 0 ? (
                <Text style={[type.subheadline, { color: colors.textSecondary }]}>Erst oben Zutaten eintragen.</Text>
              ) : (
                <View style={styles.chips}>
                  {namedIngredients.map((ing) => {
                    const selected = step.ingredientIds.includes(ing.id);
                    const label = [ing.amountText, ing.unit, ing.name].filter((x) => x.trim()).join(' ');
                    return (
                      <Chip
                        key={ing.id}
                        label={label}
                        selected={selected}
                        onPress={() =>
                          setStep(idx, {
                            ingredientIds: selected
                              ? step.ingredientIds.filter((x) => x !== ing.id)
                              : // in Rezept-Reihenfolge halten
                                draft.ingredients.map((x) => x.id).filter((x) => x === ing.id || step.ingredientIds.includes(x)),
                          })
                        }
                      />
                    );
                  })}
                </View>
              )}
            </View>
          ))}
          <Button
            title="Schritt hinzufügen"
            icon="plus"
            variant="secondary"
            height={minTouch}
            onPress={() => set('steps', [...draft.steps, emptyStep()])}
          />

          <View style={[styles.hairline, { backgroundColor: colors.separator }]} />
          <Button title="Rezept sichern" icon="checkmark" onPress={save} />
          {!isNew && (hasOwnCopy || !builtin) ? (
            <Button
              title={builtin ? 'Meine Änderungen zurücksetzen' : 'Rezept löschen'}
              icon="trash"
              variant="destructive"
              height={minTouch}
              onPress={remove}
            />
          ) : null}
          {builtin && !hasOwnCopy ? (
            <Text style={[type.footnote, { color: colors.textSecondary, textAlign: 'center' }]}>
              Deine Änderungen werden als eigene Fassung in diesem Browser gespeichert.
            </Text>
          ) : null}
        </Centered>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.md,
    minHeight: 52,
    borderBottomWidth: hairline,
  },
  headerBtn: { minWidth: 88, minHeight: minTouch, justifyContent: 'center' },
  body: { paddingHorizontal: spacing.page, paddingTop: spacing.lg, gap: spacing.md },
  row: { flexDirection: 'row', gap: spacing.xs },
  errors: { borderWidth: 1.5, borderRadius: radius.list, padding: spacing.md, gap: 4 },
  scanNote: { borderRadius: radius.list, padding: spacing.md, gap: spacing.xs },
  thumb: { borderWidth: 3, borderRadius: radius.list + 3, padding: 2 },
  thumbImg: { width: 120, height: 90, borderRadius: radius.list },
  card: { borderRadius: radius.list, padding: spacing.sm, gap: spacing.sm },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
  hairline: { height: hairline, marginVertical: spacing.sm },
});
