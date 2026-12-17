import { Tabs, useRouter } from 'expo-router';
import { View, Text, Pressable } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Home, Stock, Scan, Cart, More } from '@/components/ui/icons';
import { colors } from '@/constants/colors';
import { useLanguage } from '@/components/providers/LanguageProvider';
import { useShopPermissions } from '@/lib/billing-session';

function TabBarIcon({
  name,
  Icon,
  focused,
}: {
  name: string;
  Icon: typeof Home;
  focused: boolean;
}) {
  const color = focused ? colors.light.primary : colors.light.mutedForeground;
  return (
    <View className="items-center justify-center gap-1 pt-2">
      <Icon size={22} color={color} />
      <Text
        className="text-center text-[11px] font-medium"
        style={{ color }}
      >
        {name}
      </Text>
    </View>
  );
}

function CustomTabBar({ state, descriptors, navigation }: any) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { permissions } = useShopPermissions();
  return (
    <View
      className="flex-row items-end justify-between bg-card px-2 pt-2 border-t border-border"
      style={{ paddingBottom: insets.bottom + 12 }}
    >
      {state.routes.map((route: any, index: number) => {
        if (route.name === 'stock' && !permissions.canInventory) return null;
        if (route.name === 'cart' && !permissions.canBill) return null;
        if (route.name === 'scan' && !permissions.canBill && !permissions.canInventory) return null;
        const { options } = descriptors[route.key];
        const label = options.title ?? route.name;
        const isFocused = state.index === index;
        const isScan = route.name === 'scan';

        const onPress = () => {
          const event = navigation.emit({
            type: 'tabPress',
            target: route.key,
            canPreventDefault: true,
          });

          if (!isFocused && !event.defaultPrevented) {
            navigation.navigate(route.name);
          }
        };

        if (isScan) {
          return (
            <Pressable
              key={route.key}
              accessibilityRole="button"
              accessibilityLabel={label}
              onPress={() => router.push('/scan')}
              className="flex-1 items-center justify-center"
            >
              <View
                className="w-14 h-14 rounded-full items-center justify-center shadow-lg"
                style={{ backgroundColor: colors.light.primary, marginTop: -28 }}
              >
                <Scan size={26} color="#fff" />
              </View>
              <Text
                className="mt-1 text-center text-[11px]"
                style={{ color: isFocused ? colors.light.primary : colors.light.mutedForeground }}
              >{label}</Text>
            </Pressable>
          );
        }

        return (
          <Pressable
            key={route.key}
            accessibilityRole="tab"
            accessibilityState={{ selected: isFocused }}
            accessibilityLabel={label}
            onPress={onPress}
            className="flex-1 items-center justify-center"
          >
            {options.tabBarIcon
              ? options.tabBarIcon({ focused: isFocused, color: isFocused ? colors.light.primary : colors.light.mutedForeground, size: 22 })
              : <TabBarIcon name={label} Icon={Home} focused={isFocused} />}
          </Pressable>
        );
      })}
    </View>
  );
}

export default function TabsLayout() {
  const { t } = useLanguage();
  return (
    <Tabs
      tabBar={(props) => <CustomTabBar {...props} />}
      screenOptions={{
        headerShown: false,
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: t('Home'),
          tabBarIcon: ({ color, size, focused }) => (
            <TabBarIcon name={t('Home')} Icon={Home} focused={focused} />
          ),
        }}
      />
      <Tabs.Screen
        name="stock"
        options={{
          title: t('Stock'),
          tabBarIcon: ({ color, size, focused }) => (
            <TabBarIcon name={t('Stock')} Icon={Stock} focused={focused} />
          ),
        }}
      />
      <Tabs.Screen
        name="scan"
        options={{
          title: t('Scan'),
          tabBarIcon: ({ color, size }) => <Scan size={size} color={color as string} />,
        }}
      />
      <Tabs.Screen
        name="cart"
        options={{
          title: t('Cart'),
          tabBarIcon: ({ color, size, focused }) => (
            <TabBarIcon name={t('Cart')} Icon={Cart} focused={focused} />
          ),
        }}
      />
      <Tabs.Screen
        name="more"
        options={{
          title: t('More'),
          tabBarIcon: ({ color, size, focused }) => (
            <TabBarIcon name={t('More')} Icon={More} focused={focused} />
          ),
        }}
      />
    </Tabs>
  );
}
