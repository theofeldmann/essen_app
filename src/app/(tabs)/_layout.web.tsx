import { TabList, TabSlot, TabTrigger, Tabs, type TabTriggerSlotProps } from 'expo-router/ui';
import { type ComponentProps } from 'react';
import { Pressable, StyleSheet, Text } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon, type IconName } from '@/components/icon';
import { MAX_WIDTH } from '@/components/ui';
import { hairline, type } from '@/design/tokens';
import { useTokens } from '@/design/use-tokens';

/** Untere Tab-Leiste im iPhone-Stil fürs Web (NativeTabs zeigt im Web Tabs oben). */
export default function WebTabLayout() {
  const { colors } = useTokens();
  const insets = useSafeAreaInsets();
  return (
    <Tabs style={{ flex: 1, backgroundColor: colors.bg }}>
      <TabSlot style={{ flex: 1 }} />
      <TabList
        accessibilityRole="tablist"
        style={[
          styles.bar,
          {
            backgroundColor: colors.bg,
            borderTopColor: colors.separator,
            paddingBottom: Math.max(insets.bottom, 6),
          },
        ]}>
        <TabTrigger name="index" href="/" asChild>
          <TabButton icon="book" iconSelected="book.fill" label="Rezepte" />
        </TabTrigger>
        <TabTrigger name="meine" href="/meine" asChild>
          <TabButton icon="bookmark" iconSelected="bookmark.fill" label="Meine" />
        </TabTrigger>
      </TabList>
    </Tabs>
  );
}

type TabButtonProps = Omit<TabTriggerSlotProps, 'ref'> & {
  icon: IconName;
  iconSelected: IconName;
  label: string;
  ref?: ComponentProps<typeof Pressable>['ref'];
};

function TabButton({ icon, iconSelected, label, isFocused, ...props }: TabButtonProps) {
  const { colors } = useTokens();
  const color = isFocused ? colors.accent : colors.textSecondary;
  return (
    <Pressable
      {...props}
      accessibilityRole="tab"
      accessibilityLabel={label}
      accessibilityState={{ selected: !!isFocused }}
      style={styles.tab}>
      <Icon name={isFocused ? iconSelected : icon} size={26} color={color} />
      <Text style={[type.caption2, { color }]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    justifyContent: 'center',
    borderTopWidth: hairline,
    paddingTop: 6,
  },
  tab: {
    flex: 1,
    maxWidth: MAX_WIDTH / 2,
    minHeight: 49,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
});
