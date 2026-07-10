import { type ReactNode } from 'react';
import { ScrollView, View, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors } from '@/theme/tokens';

interface ScreenProps {
  children: ReactNode;
  scroll?: boolean;
  background?: string;
  contentStyle?: ViewStyle;
  /** Add bottom padding for the custom tab bar (tab screens). */
  tabBarInset?: boolean;
}

export const TAB_BAR_HEIGHT = 64;

export function Screen({ children, scroll = true, background = colors.pageBg, contentStyle, tabBarInset }: ScreenProps) {
  const insets = useSafeAreaInsets();
  const pb = (tabBarInset ? TAB_BAR_HEIGHT : 0) + insets.bottom + 16;

  if (!scroll) {
    return <View style={{ flex: 1, backgroundColor: background }}>{children}</View>;
  }
  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: background }}
      contentContainerStyle={[{ paddingBottom: pb }, contentStyle]}
      showsVerticalScrollIndicator={false}
    >
      {children}
    </ScrollView>
  );
}
