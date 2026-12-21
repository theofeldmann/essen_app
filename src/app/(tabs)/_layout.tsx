import { NativeTabs } from 'expo-router/native-tabs';
import { DynamicColorIOS, Platform } from 'react-native';

import { palette } from '@/design/tokens';

const tint =
  Platform.OS === 'ios'
    ? DynamicColorIOS({ light: palette.light.accent, dark: palette.dark.accent })
    : palette.light.accent;

/** Native Tab-Leiste (iPhone/Android). Im Web gilt _layout.web.tsx. */
export default function TabLayout() {
  return (
    <NativeTabs tintColor={tint}>
      <NativeTabs.Trigger name="index">
        <NativeTabs.Trigger.Label>Rezepte</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf={{ default: 'book', selected: 'book.fill' }} md="menu_book" />
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="meine">
        <NativeTabs.Trigger.Label>Meine</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf={{ default: 'bookmark', selected: 'bookmark.fill' }} md="bookmark" />
      </NativeTabs.Trigger>
    </NativeTabs>
  );
}
