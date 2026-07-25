import { useMemo, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import { Text } from '@/components/ui/text';
import { Icon } from '@/components/ui/icon';
import { GradientCard } from '@/components/ui/card';
import { IconTile } from '@/components/ui/icon-tile';
import { colors, gradients, radius } from '@/theme/tokens';
import { useProducts } from '@/hooks/use-products';
import { useCart } from '@/providers/cart-provider';
import { productVisual } from '@/lib/product-display';
import { formatPaise } from '@/lib/format';
import { variantLabel, variantSellPaise } from '@/lib/variants';

export default function VariantSelect() {
  const insets = useSafeAreaInsets();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data: products = [] } = useProducts();
  const product = products.find((p) => p.id === id);
  const { addItem } = useCart();

  const variants = product?.variants ?? [];
  const [selId, setSelId] = useState<string | null>(() => variants.find((v) => v.qty > 0)?.id ?? variants[0]?.id ?? null);
  const [qty, setQty] = useState(1);
  const selected = useMemo(() => variants.find((v) => v.id === selId) ?? null, [variants, selId]);

  if (!product) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.card, alignItems: 'center', justifyContent: 'center', gap: 12, padding: 24 }}>
        <Text variant="bodyStrong">Product not found</Text>
        <Pressable onPress={() => router.back()} style={{ backgroundColor: colors.teal, borderRadius: radius.pill, paddingHorizontal: 18, paddingVertical: 10 }}>
          <Text variant="captionStrong" color={colors.white}>
            Go back
          </Text>
        </Pressable>
      </View>
    );
  }

  const v = productVisual(product.category);
  const maxQty = selected?.qty ?? 0;
  const canAdd = !!selected && maxQty > 0;
  const unitPaise = variantSellPaise(product, selected); // per-variant price when set, else product default
  const anyOverride = variants.some((vr) => vr.sell_paise != null);
  const linePaise = qty * unitPaise;

  function pick(variantId: string, available: number) {
    setSelId(variantId);
    setQty(available > 0 ? 1 : 0);
  }

  function add() {
    if (!selected || !canAdd) return;
    addItem({
      product_id: product!.id,
      variant_id: selected.id,
      name: product!.name,
      variant: variantLabel(selected),
      unit_price_paise: variantSellPaise(product!, selected),
      gst_rate: product!.gst_rate,
      qty,
      image_uri: product!.image_uri,
    });
  }

  function addToCart() {
    if (!canAdd) return;
    add();
    router.back();
  }

  function billNow() {
    if (!canAdd) return;
    add();
    router.push('/customer-select');
  }

  return (
    <View style={{ flex: 1, backgroundColor: colors.card }}>
      <View style={{ paddingTop: insets.top + 8, paddingHorizontal: 20, paddingBottom: 16, borderBottomWidth: 1, borderBottomColor: colors.border, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        {product.image_uri ? (
          <Image source={{ uri: product.image_uri }} style={{ width: 52, height: 52, borderRadius: radius.md }} contentFit="cover" />
        ) : (
          <IconTile icon={v.icon} bg={v.tintBg} tint={v.tint} size={52} iconSize={24} />
        )}
        <View style={{ flex: 1 }}>
          <Text variant="bodyStrong">{product.name}</Text>
          <Text variant="captionStrong" color={colors.teal}>
            {formatPaise(unitPaise)} each
          </Text>
        </View>
        <Pressable onPress={() => router.back()} hitSlop={8} style={{ width: 32, height: 32, borderRadius: 16, backgroundColor: colors.tintSlate, alignItems: 'center', justifyContent: 'center' }}>
          <Icon name="x" size={18} color={colors.textSecondary} />
        </Pressable>
      </View>

      <ScrollView contentContainerStyle={{ padding: 20, gap: 16 }} showsVerticalScrollIndicator={false}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <Text variant="h2">Choose one</Text>
          {selected ? (
            <View style={{ backgroundColor: colors.tintTeal, borderRadius: radius.pill, paddingHorizontal: 12, paddingVertical: 5 }}>
              <Text variant="captionStrong" color={colors.teal}>
                {variantLabel(selected)}
              </Text>
            </View>
          ) : null}
        </View>

        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
          {variants.map((vr) => {
            const active = vr.id === selId;
            const out = vr.qty <= 0;
            return (
              <Pressable
                key={vr.id}
                onPress={() => pick(vr.id, vr.qty)}
                style={{ width: '47.5%', paddingVertical: 14, paddingHorizontal: 12, borderRadius: radius.md, borderCurve: 'continuous', borderWidth: 1.5, borderColor: active ? colors.teal : colors.border, backgroundColor: active ? colors.tintTeal : colors.card, gap: 2, opacity: out ? 0.5 : 1 }}
              >
                {active ? (
                  <View style={{ position: 'absolute', top: -6, right: -6, width: 20, height: 20, borderRadius: 10, backgroundColor: colors.teal, alignItems: 'center', justifyContent: 'center' }}>
                    <Icon name="check" size={12} color={colors.white} />
                  </View>
                ) : null}
                <Text variant="bodyStrong" color={active ? colors.teal800 : colors.textPrimary}>
                  {variantLabel(vr)}
                </Text>
                <Text variant="caption" color={out ? colors.alertText : active ? colors.teal700 : colors.textTertiary}>
                  {out ? 'Out of stock' : `${vr.qty} left`}
                </Text>
                {anyOverride ? (
                  <Text variant="captionStrong" color={active ? colors.teal : colors.textSecondary}>
                    {formatPaise(variantSellPaise(product, vr))}
                  </Text>
                ) : null}
              </Pressable>
            );
          })}
        </View>

        {selected && maxQty > 0 ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: colors.tintSlate, borderRadius: radius.md, borderCurve: 'continuous', padding: 16, marginTop: 4 }}>
            <View>
              <Text variant="bodyStrong">Quantity · {variantLabel(selected)}</Text>
              <Text variant="caption">
                {qty} × {formatPaise(unitPaise)} ={' '}
                <Text variant="captionStrong" color={colors.teal}>
                  {formatPaise(linePaise)}
                </Text>
              </Text>
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 16 }}>
              <Pressable onPress={() => setQty((q) => Math.max(1, q - 1))} style={{ width: 34, height: 34, borderRadius: 17, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border, alignItems: 'center', justifyContent: 'center' }}>
                <Icon name="minus" size={16} color={colors.textSecondary} />
              </Pressable>
              <Text variant="h2" style={{ minWidth: 16, textAlign: 'center' }}>
                {qty}
              </Text>
              <Pressable onPress={() => setQty((q) => Math.min(maxQty, q + 1))} style={{ width: 34, height: 34, borderRadius: 17, backgroundColor: qty >= maxQty ? colors.borderStrong : colors.teal, alignItems: 'center', justifyContent: 'center' }}>
                <Icon name="plus" size={16} color={colors.white} />
              </Pressable>
            </View>
          </View>
        ) : null}
      </ScrollView>

      <View style={{ padding: 20, paddingBottom: insets.bottom + 16, borderTopWidth: 1, borderTopColor: colors.border, flexDirection: 'row', gap: 12 }}>
        <Pressable onPress={addToCart} disabled={!canAdd} style={{ flex: 1, opacity: canAdd ? 1 : 0.5 }}>
          <GradientCard colors={gradients.revenue} style={{ height: 52, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 12 }}>
            <Text variant="bodyStrong" color={colors.white} style={{ fontSize: 15 }}>
              {canAdd ? `Add · ${formatPaise(linePaise)}` : 'Out of stock'}
            </Text>
          </GradientCard>
        </Pressable>
        <Pressable
          onPress={billNow}
          disabled={!canAdd}
          style={{ flex: 1, height: 52, borderRadius: radius.md, borderCurve: 'continuous', borderWidth: 1.5, borderColor: colors.teal, backgroundColor: colors.tintTeal, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 6, opacity: canAdd ? 1 : 0.5 }}
        >
          <Icon name="zap" size={16} color={colors.teal} />
          <Text variant="bodyStrong" color={colors.teal} style={{ fontSize: 15 }}>
            Bill now
          </Text>
        </Pressable>
      </View>
    </View>
  );
}
