import { type ReactNode } from 'react';
import { Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { colors } from '@/theme/tokens';
import { Text } from './text';
import { Icon } from './icon';

interface HeaderProps {
  title?: string;
  subtitle?: string;
  back?: boolean;
  right?: ReactNode;
  bordered?: boolean;
  background?: string;
}

/** Custom white top bar matching the Figma screens (title + optional back + right accessory). */
export function Header({ title, subtitle, back, right, bordered = true, background = colors.card }: HeaderProps) {
  const insets = useSafeAreaInsets();
  return (
    <View
      style={{
        paddingTop: insets.top + 8,
        paddingBottom: 14,
        paddingHorizontal: 20,
        backgroundColor: background,
        borderBottomWidth: bordered ? 1 : 0,
        borderBottomColor: colors.border,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
      }}
    >
      {back ? (
        <Pressable
          onPress={() => router.back()}
          hitSlop={8}
          style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: colors.tintSlate, alignItems: 'center', justifyContent: 'center' }}
        >
          <Icon name="chevron-left" size={22} color={colors.textPrimary} />
        </Pressable>
      ) : null}
      <View style={{ flex: 1 }}>
        {title ? <Text variant="h1">{title}</Text> : null}
        {subtitle ? <Text variant="body">{subtitle}</Text> : null}
      </View>
      {right}
    </View>
  );
}
