import { Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, shadow } from '@/theme/tokens';
import { Text } from '@/components/ui/text';
import { Icon } from '@/components/ui/icon';
import { useCart } from '@/providers/cart-provider';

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
  const { count } = useCart();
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

        const badge = route.name === 'cart' && count > 0;

        return (
          <Pressable key={route.key} onPress={onPress} style={{ flex: 1, alignItems: 'center', gap: 3, paddingTop: 4 }}>
            <View>
              <Icon name={meta.icon} family={meta.family} size={22} color={focused ? colors.teal : colors.textTertiary} />
              {badge ? (
                <View style={{ position: 'absolute', top: -9, right: -14, minWidth: 20, height: 20, borderRadius: 10, paddingHorizontal: 5, backgroundColor: colors.orange, borderWidth: 2, borderColor: colors.card, alignItems: 'center', justifyContent: 'center' }}>
                  <Text variant="captionStrong" color={colors.white} style={{ fontSize: 11, lineHeight: 14 }}>
                    {count > 99 ? '99+' : count}
                  </Text>
                </View>
              ) : null}
            </View>
            <Text variant="caption" color={focused ? colors.teal : colors.textTertiary} style={{ fontSize: 11 }}>
              {meta.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}
