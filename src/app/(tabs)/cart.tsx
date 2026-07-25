import { Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { Screen, TAB_BAR_HEIGHT } from '@/components/ui/screen';
import { Text } from '@/components/ui/text';
import { Icon } from '@/components/ui/icon';
import { Card, GradientCard } from '@/components/ui/card';
import { IconTile } from '@/components/ui/icon-tile';
import { colors, gradients, radius } from '@/theme/tokens';
import { useCart } from '@/providers/cart-provider';
import { formatPaise } from '@/lib/format';

export default function Cart() {
  const insets = useSafeAreaInsets();
  const { items, incQty, decQty, removeItem, subtotalPaise, taxPaise, totalPaise, count } = useCart();
  const subtotal = formatPaise(subtotalPaise);
  const total = formatPaise(totalPaise);

  return (
    <View style={{ flex: 1, backgroundColor: colors.pageBg }}>
      {/* Header */}
      <View style={{ backgroundColor: colors.card, paddingTop: insets.top + 12, paddingBottom: 16, paddingHorizontal: 20, borderBottomWidth: 1, borderBottomColor: colors.border, flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between' }}>
        <View>
          <Text variant="title">Cart</Text>
          <Text variant="body">
            {items.length} product{items.length === 1 ? '' : 's'} · {count} item{count === 1 ? '' : 's'}
          </Text>
        </View>
        <View style={{ alignItems: 'flex-end' }}>
          <Text variant="caption">Subtotal</Text>
          <Text variant="h2" color={colors.teal}>
            {subtotal}
          </Text>
        </View>
      </View>

      <Screen scroll contentStyle={{ padding: 16, paddingTop: 16, gap: 12, paddingBottom: TAB_BAR_HEIGHT + insets.bottom + 120 }}>
        {items.length === 0 ? (
          <View style={{ paddingVertical: 40, alignItems: 'center', gap: 8 }}>
            <IconTile icon="shopping-cart" bg={colors.tintSlate} tint={colors.textTertiary} size={56} rounded={radius.md} iconSize={26} />
            <Text variant="bodyStrong" style={{ marginTop: 4 }}>
              Your cart is empty
            </Text>
            <Text variant="caption" style={{ textAlign: 'center' }}>
              Add products from Stock to start a bill.
            </Text>
            <Pressable onPress={() => router.push('/stock')} style={{ marginTop: 8, backgroundColor: colors.teal, borderRadius: radius.pill, paddingHorizontal: 18, paddingVertical: 10 }}>
              <Text variant="captionStrong" color={colors.white}>
                Browse stock
              </Text>
            </Pressable>
          </View>
        ) : (
          items.map((item) => (
            <Card key={item.key} elevated style={{ gap: 12 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                {item.image_uri ? (
                  <Image source={{ uri: item.image_uri }} style={{ width: 44, height: 44, borderRadius: radius.md }} contentFit="cover" />
                ) : (
                  <View style={{ width: 44, height: 44, borderRadius: radius.md, backgroundColor: colors.tintTeal, alignItems: 'center', justifyContent: 'center' }}>
                    <Text variant="amount" color={colors.teal}>
                      {item.name.charAt(0).toUpperCase()}
                    </Text>
                  </View>
                )}
                <View style={{ flex: 1 }}>
                  <Text variant="bodyStrong">{item.name}</Text>
                  <Text variant="caption">
                    {formatPaise(item.unit_price_paise)} each{item.variant ? ` · ${item.variant}` : ''}
                  </Text>
                </View>
                <Pressable onPress={() => removeItem(item.key)} hitSlop={8} style={{ width: 28, height: 28, borderRadius: 14, backgroundColor: colors.alertBg, alignItems: 'center', justifyContent: 'center' }}>
                  <Icon name="x" size={16} color={colors.alertText} />
                </Pressable>
              </View>
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 12 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 16 }}>
                  <Stepper icon="minus" onPress={() => decQty(item.key)} />
                  <Text variant="bodyStrong" style={{ minWidth: 16, textAlign: 'center' }}>
                    {item.qty}
                  </Text>
                  <Stepper icon="plus" filled onPress={() => incQty(item.key)} />
                </View>
                <Text variant="amount">{formatPaise(item.qty * item.unit_price_paise)}</Text>
              </View>
            </Card>
          ))
        )}

        {/* Add row */}
        <View style={{ flexDirection: 'row', gap: 10, marginTop: 4 }}>
          <DashChip icon="maximize" label="Scan" color={colors.teal} onPress={() => router.push('/scan')} />
          <DashChip icon="search" label="Search" color={colors.teal} onPress={() => router.push('/product-search')} />
          <DashChip icon="plus" label="Custom" color={colors.orange} onPress={() => router.push('/quick-bill')} />
        </View>
      </Screen>

      {/* Checkout bar */}
      {items.length > 0 ? (
        <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, backgroundColor: colors.card, borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 12, paddingHorizontal: 16, paddingBottom: TAB_BAR_HEIGHT + insets.bottom + 8, gap: 10 }}>
          {taxPaise > 0 ? (
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              <Text variant="caption">Subtotal + GST {formatPaise(taxPaise)}</Text>
              <Text variant="caption">{subtotal}</Text>
            </View>
          ) : null}
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            <Text variant="body">{count} items</Text>
            <Text variant="amount">{total}</Text>
          </View>
          <Pressable onPress={() => router.push('/customer-select')}>
            <GradientCard colors={gradients.revenue} style={{ height: 52, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center' }}>
              <Text variant="bodyStrong" color={colors.white} style={{ fontSize: 16 }}>
                Checkout · {total}
              </Text>
            </GradientCard>
          </Pressable>
        </View>
      ) : null}
    </View>
  );
}

function Stepper({ icon, filled, onPress }: { icon: string; filled?: boolean; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} hitSlop={6} style={{ width: 32, height: 32, borderRadius: 16, backgroundColor: filled ? colors.teal : colors.tintSlate, alignItems: 'center', justifyContent: 'center' }}>
      <Icon name={icon} size={16} color={filled ? colors.white : colors.textSecondary} />
    </Pressable>
  );
}

function DashChip({ icon, label, color, onPress }: { icon: string; label: string; color: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={{ flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, borderWidth: 1.5, borderStyle: 'dashed', borderColor: color, borderRadius: radius.md, borderCurve: 'continuous', paddingVertical: 12, backgroundColor: colors.tintTealSoft }}>
      <Icon name={icon} size={16} color={color} />
      <Text variant="bodyStrong" color={color}>
        {label}
      </Text>
    </Pressable>
  );
}
