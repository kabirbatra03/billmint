import { Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, shadow } from '@/theme/tokens';
import { Text } from '@/components/ui/text';
import { Icon } from '@/components/ui/icon';

const ICONS: Record<string, { icon: string; label: string; family?: 'feather' | 'mci' }> = {
  index: { icon: 'home', label: 'Home' },
  stock: { icon: 'package', label: 'Stock' },
  scan: { icon: 'maximize', label: 'Scan' },
  cart: { icon: 'shopping-cart', label: 'Cart' },
  more: { icon: 'more-horizontal', label: 'More' },
};

type TabBarLikeProps = {
  state: { index: number; routes: { key: string; name: string }[] };
  navigation: {
    emit: (e: { type: 'tabPress'; target: string; canPreventDefault: true }) => { defaultPrevented: boolean };
    navigate: (name: string) => void;
  };
};

export function TabBar({ state, navigation }: TabBarLikeProps) {
  const insets = useSafeAreaInsets();
  return (
    <View
      style={{
        flexDirection: 'row',
        backgroundColor: colors.card,
        borderTopWidth: 1,
        borderTopColor: colors.border,
        paddingBottom: insets.bottom,
        paddingTop: 8,
        paddingHorizontal: 8,
      }}
    >
      {state.routes.map((route, index) => {
        const meta = ICONS[route.name];
        if (!meta) return null;
        const focused = state.index === index;
        const isScan = route.name === 'scan';

        const onPress = () => {
          const event = navigation.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
          if (!focused && !event.defaultPrevented) navigation.navigate(route.name);
        };

        if (isScan) {
          return (
            <Pressable key={route.key} onPress={onPress} style={{ flex: 1, alignItems: 'center' }}>
              <View
                style={[
                  {
                    width: 56,
                    height: 56,
                    borderRadius: 28,
                    backgroundColor: colors.teal,
                    alignItems: 'center',
                    justifyContent: 'center',
                    marginTop: -24,
                    borderWidth: 4,
                    borderColor: colors.card,
                  },
                  shadow.raised,
                ]}
              >
                <Icon name="maximize" size={24} color={colors.white} />
              </View>
              <Text variant="caption" color={colors.teal} style={{ marginTop: 2, fontSize: 11 }}>
                Scan
              </Text>
            </Pressable>
          );
        }

        return (
          <Pressable key={route.key} onPress={onPress} style={{ flex: 1, alignItems: 'center', gap: 3, paddingTop: 4 }}>
            <Icon name={meta.icon} family={meta.family} size={22} color={focused ? colors.teal : colors.textTertiary} />
            <Text variant="caption" color={focused ? colors.teal : colors.textTertiary} style={{ fontSize: 11 }}>
              {meta.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}
