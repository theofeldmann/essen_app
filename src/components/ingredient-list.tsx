import { Fragment } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { hairline, radius, spacing, type } from '@/design/tokens';
import { useTokens } from '@/design/use-tokens';
import type { Ingredient } from '@/lib/recipe-types';
import { formatIngredient } from '@/lib/scaling';

/** Gruppierte Zutatenliste (Menge Semibold links, Name rechts). */
export function IngredientList({
  ingredients,
  factor,
  showGroups = true,
  emptyText,
}: {
  ingredients: Ingredient[];
  factor: number;
  showGroups?: boolean;
  emptyText?: string;
}) {
  const { colors } = useTokens();
  if (ingredients.length === 0) {
    return (
      <View style={[styles.box, { backgroundColor: colors.fill }]}>
        <Text style={[type.body, styles.row, { color: colors.textSecondary }]}>{emptyText ?? 'Keine Zutaten'}</Text>
      </View>
    );
  }

  // In Gruppen zerlegen, Reihenfolge beibehalten
  const groups: { name?: string; items: Ingredient[] }[] = [];
  for (const ing of ingredients) {
    const key = showGroups ? ing.group : undefined;
    const last = groups[groups.length - 1];
    if (last && last.name === key) last.items.push(ing);
    else groups.push({ name: key, items: [ing] });
  }

  return (
    <View style={{ gap: spacing.md }}>
      {groups.map((g, gi) => (
        <View key={gi} style={{ gap: spacing.xs }}>
          {g.name ? (
            <Text accessibilityRole="header" style={[type.footnote, styles.groupTitle, { color: colors.textSecondary }]}>
              {g.name}
            </Text>
          ) : null}
          <View style={[styles.box, { backgroundColor: colors.fill }]}>
            {g.items.map((ing, i) => {
              const f = formatIngredient(ing, factor);
              return (
                <Fragment key={ing.id}>
                  {i > 0 ? <View style={[styles.sep, { backgroundColor: colors.separator }]} /> : null}
                  <View style={styles.row} accessible accessibilityLabel={`${f.amount} ${f.name}`.trim()}>
                    <Text style={[type.headline, styles.amount, { color: colors.text }]}>{f.amount}</Text>
                    <Text style={[type.body, styles.name, { color: colors.text }]}>{f.name}</Text>
                  </View>
                </Fragment>
              );
            })}
          </View>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { borderRadius: radius.list, overflow: 'hidden' },
  groupTitle: { textTransform: 'uppercase', letterSpacing: 0.4, paddingHorizontal: spacing.md },
  row: { flexDirection: 'row', gap: spacing.sm, paddingVertical: 11, paddingHorizontal: spacing.md, minHeight: 44, alignItems: 'baseline' },
  amount: { width: 88 },
  name: { flex: 1 },
  sep: { height: hairline, marginLeft: spacing.md },
});
