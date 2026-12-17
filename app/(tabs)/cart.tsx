import { View, Text, Pressable } from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ScreenWrapper } from '@/components/ui/ScreenWrapper';
import { Button } from '@/components/ui/Button';
import { useCartStore } from '@/store/cartStore';
import { formatCurrency } from '@/constants/catalog';
import { Search, QrCode, Plus, Minus, X } from '@/components/ui/icons';
import { colors } from '@/constants/colors';
import { useShopPermissions } from '@/lib/billing-session';
import { useLanguage } from '@/components/providers/LanguageProvider';

function ActionButton({
  label,
  icon: Icon,
  color,
  onPress,
}: {
  label: string;
  icon: typeof QrCode;
  color: string;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      className="flex-1 flex-row items-center justify-center gap-2 rounded-2xl border border-dashed py-3 active:opacity-80"
      style={{ borderColor: color }}
    >
      <Icon size={18} color={color} />
      <Text className="text-sm font-semibold" style={{ color }}>
        {label}
      </Text>
    </Pressable>
  );
}

export default function CartScreen() {
  const { t } = useLanguage();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { permissions } = useShopPermissions();
  const { items, subtotal, total, updateQuantity, removeItem } = useCartStore();

  if (!permissions.canBill) {
    return (
      <ScreenWrapper className="bg-background">
        <View className="px-4 py-8">
          <View className="bg-card border border-border rounded-2xl p-5 gap-2">
            <Text className="text-base font-semibold text-foreground">{t('Billing access required')}</Text>
            <Text className="text-sm text-muted-foreground">
              {t('Ask your shop owner to enable Billing permission for your account.')}
            </Text>
          </View>
        </View>
      </ScreenWrapper>
    );
  }

  const itemCount = items.reduce((sum, item) => sum + item.quantity, 0);
  const productCount = items.length;

  return (
    <ScreenWrapper className="bg-background" contentClassName="pb-32">
      {/* Header */}
      <View className="px-4 pt-2 pb-4 flex-row items-start justify-between">
        <View>
          <Text className="text-2xl font-bold text-foreground">{t('Cart')}</Text>
          <Text className="text-sm text-muted-foreground">{t('{productCount} product · {itemCount} Items', { productCount, itemCount })}</Text>
        </View>
        <View className="items-end">
          <Text className="text-xs text-muted-foreground">{t('Subtotal')}</Text>
          <Text className="text-xl font-bold text-primary">{formatCurrency(subtotal())}</Text>
        </View>
      </View>

      {items.length === 0 ? (
        <View className="flex-1 items-center justify-center px-8">
          <View className="w-24 h-24 bg-muted rounded-full items-center justify-center mb-6">
            <Text className="text-5xl">🛒</Text>
          </View>
          <Text className="text-xl font-bold text-foreground mb-2">{t('Your cart is empty')}</Text>
          <Text className="text-muted-foreground text-center mb-8">{t('Scan a product, search inventory, or add a custom item to start billing.')}</Text>
          <View className="flex-row gap-3 w-full">
            <ActionButton label={t('Scan')} icon={QrCode} color={colors.light.primary} onPress={() => router.push('/scan')} />
            <ActionButton label={t('Search')} icon={Search} color={colors.light.primary} onPress={() => router.push('/scan/matches')} />
            <ActionButton label={t('Custom')} icon={Plus} color={colors.light.warning} onPress={() => router.push('/scan/quick-bill')} />
          </View>
        </View>
      ) : (
        <>
          <View className="px-4 gap-3">
            {items.map((item) => (
              <View key={item.id} className="bg-card border border-border rounded-2xl p-4">
                <View className="flex-row gap-3">
                  <View className="w-14 h-14 bg-muted rounded-2xl items-center justify-center">
                    <Text className="text-3xl">{item.image ?? '📦'}</Text>
                  </View>

                  <View className="flex-1 gap-1">
                    <View className="flex-row items-start justify-between">
                      <Text className="text-foreground font-semibold text-base flex-1" numberOfLines={1}>
                        {item.name}
                      </Text>
                      <Pressable onPress={() => removeItem(item.id)} className="ml-2 p-1">
                        <X size={18} color={colors.light.mutedForeground} />
                      </Pressable>
                    </View>

                    <View className="flex-row items-center gap-2">
                      {item.size && (
                        <View className="px-2 py-0.5 rounded-md bg-primary-light">
                          <Text className="text-xs font-semibold text-primary">{item.size}</Text>
                        </View>
                      )}
                      <Text className="text-xs text-muted-foreground">{t('{amount} each', { amount: formatCurrency(item.unitPrice) })}</Text>
                    </View>

                    <View className="flex-row items-center justify-between mt-3">
                      <View className="flex-row items-center gap-3">
                        <Pressable
                          onPress={() => updateQuantity(item.id, Math.max(1, item.quantity - 1))}
                          className="w-8 h-8 rounded-full bg-muted items-center justify-center active:opacity-80"
                        >
                          <Minus size={16} color={colors.light.foreground} />
                        </Pressable>
                        <Text className="text-foreground font-semibold w-6 text-center">{item.quantity}</Text>
                        <Pressable
                          onPress={() => updateQuantity(item.id, item.quantity + 1)}
                          className="w-8 h-8 rounded-full bg-primary items-center justify-center active:opacity-80"
                        >
                          <Plus size={16} color="#fff" />
                        </Pressable>
                      </View>
                      <Text className="text-foreground font-bold">{formatCurrency(item.total)}</Text>
                    </View>
                  </View>
                </View>
              </View>
            ))}
          </View>

          <View className="px-4 pt-4 flex-row gap-3">
            <ActionButton label={t('Scan')} icon={QrCode} color={colors.light.primary} onPress={() => router.push('/scan')} />
            <ActionButton label={t('Search')} icon={Search} color={colors.light.primary} onPress={() => router.push('/scan/matches')} />
            <ActionButton label={t('Custom')} icon={Plus} color={colors.light.warning} onPress={() => router.push('/scan/quick-bill')} />
          </View>
        </>
      )}

      {items.length > 0 && (
        <View
          className="absolute bottom-0 left-0 right-0 px-4 pt-4 pb-6 border-t border-border bg-card flex-row items-center gap-4"
          style={{ paddingBottom: insets.bottom + 16 }}
        >
          <View className="flex-1">
            <Text className="text-muted-foreground text-xs">
              {itemCount} {itemCount === 1 ? t('item') : t('items')}
            </Text>
            <Text className="text-foreground text-xl font-bold">{formatCurrency(total())}</Text>
          </View>
          <Button onPress={() => router.push('/customer/select')} variant="success" size="lg" className="flex-1">{t('Checkout · {amount}', { amount: formatCurrency(total()) })}</Button>
        </View>
      )}
    </ScreenWrapper>
  );
}
