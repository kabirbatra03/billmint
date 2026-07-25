import { useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { Image } from 'expo-image';
import { Screen } from '@/components/ui/screen';
import { Text } from '@/components/ui/text';
import { Icon } from '@/components/ui/icon';
import { Card } from '@/components/ui/card';
import { IconTile } from '@/components/ui/icon-tile';
import { Chip } from '@/components/ui/chip';
import { colors, radius } from '@/theme/tokens';
import { useProducts } from '@/hooks/use-products';
import { useCart } from '@/providers/cart-provider';
import { formatPaise, marginLabel, isLowStock } from '@/lib/format';
import { productVisual } from '@/lib/product-display';
import { hasVariants, variantSellPaise, optionsSummary } from '@/lib/variants';
import type { Product } from '@/types/db';

export default function Stock() {
  const insets = useSafeAreaInsets();
  const [active, setActive] = useState('All');
  const { data: products = [], isLoading, isError, refetch } = useProducts();

  // Category chips = "All" + the categories the vendor actually has.
  const categories = useMemo(() => {
    const set = new Set<string>();
    for (const p of products) if (p.category) set.add(p.category);
    return ['All', ...Array.from(set)];
  }, [products]);

  const shown = active === 'All' ? products : products.filter((p) => p.category === active);

  const stats = useMemo(() => {
    const stockValuePaise = products.reduce((sum, p) => sum + p.qty * p.cost_paise, 0);
    const lowStock = products.filter((p) => isLowStock(p.qty, p.low_stock_threshold)).length;
    return { totalSkus: products.length, stockValue: formatPaise(stockValuePaise), lowStock };
  }, [products]);

  return (
    <Screen tabBarInset contentStyle={{ paddingTop: 0 }}>
      {/* Header */}
      <View style={{ backgroundColor: colors.card, paddingTop: insets.top + 12, paddingBottom: 16, paddingHorizontal: 20, borderBottomWidth: 1, borderBottomColor: colors.border, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <Text variant="title">Stock</Text>
        <Pressable onPress={() => router.push('/add-item')} style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: colors.teal, alignItems: 'center', justifyContent: 'center' }}>
          <Icon name="plus" size={22} color={colors.white} />
        </Pressable>
      </View>

      <View style={{ padding: 16, gap: 16 }}>
        {/* Stat pills */}
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <StatPill label="Total SKUs" value={String(stats.totalSkus)} bg={colors.tintTeal} color={colors.teal800} />
          <StatPill label="Stock Value" value={stats.stockValue} bg={colors.tintGreen} color={colors.emerald700} />
          <StatPill label="Low Stock" value={String(stats.lowStock)} bg={colors.alertBg} color={colors.alertText} />
        </View>

        {/* Search */}
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border, borderRadius: radius.pill, paddingHorizontal: 16, height: 46 }}>
          <Icon name="search" size={18} color={colors.textTertiary} />
          <Text variant="body">Search products...</Text>
        </View>

        {/* Category chips */}
        {categories.length > 1 ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
            {categories.map((c) => (
              <Chip key={c} label={c} active={c === active} onPress={() => setActive(c)} />
            ))}
          </ScrollView>
        ) : null}

        {/* Products */}
        {isLoading ? (
          <View style={{ paddingVertical: 48, alignItems: 'center' }}>
            <ActivityIndicator color={colors.teal} />
          </View>
        ) : isError ? (
          <EmptyState icon="alert-triangle" title="Couldn't load products" sub="Check your connection and try again." action="Retry" onAction={() => refetch()} />
        ) : products.length === 0 ? (
          <EmptyState icon="package" title="No products yet" sub="Add your first item to start billing." action="Add product" onAction={() => router.push('/add-item')} />
        ) : (
          <View style={{ gap: 12 }}>
            {shown.map((p) => (
              <ProductCard key={p.id} product={p} />
            ))}
          </View>
        )}
      </View>
    </Screen>
  );
}

function EmptyState({ icon, title, sub, action, onAction }: { icon: string; title: string; sub: string; action: string; onAction: () => void }) {
  return (
    <View style={{ paddingVertical: 40, alignItems: 'center', gap: 8 }}>
      <IconTile icon={icon} bg={colors.tintSlate} tint={colors.textTertiary} size={56} rounded={radius.md} iconSize={26} />
      <Text variant="bodyStrong" style={{ marginTop: 4 }}>
        {title}
      </Text>
      <Text variant="caption" style={{ textAlign: 'center' }}>
        {sub}
      </Text>
      <Pressable onPress={onAction} style={{ marginTop: 8, backgroundColor: colors.teal, borderRadius: radius.pill, paddingHorizontal: 18, paddingVertical: 10 }}>
        <Text variant="captionStrong" color={colors.white}>
          {action}
        </Text>
      </Pressable>
    </View>
  );
}

function StatPill({ label, value, bg, color }: { label: string; value: string; bg: string; color: string }) {
  return (
    <View style={{ flex: 1, backgroundColor: bg, borderRadius: radius.md, borderCurve: 'continuous', padding: 12, gap: 2 }}>
      <Text variant="caption" color={color} style={{ opacity: 0.9 }}>
        {label}
      </Text>
      <Text variant="h2" color={color}>
        {value}
      </Text>
    </View>
  );
}

function ProductCard({ product: p }: { product: Product }) {
  const v = productVisual(p.category);
  const low = isLowStock(p.qty, p.low_stock_threshold);
  const margin = marginLabel(p.cost_paise, p.sell_paise);
  const { addItem } = useCart();
  const [added, setAdded] = useState(false);
  const hasVar = hasVariants(p);
  const summary = optionsSummary(p);
  const firstOption = p.options[0];

  function addSimple() {
    const variant = p.variants[0];
    addItem({
      product_id: p.id,
      variant_id: variant?.id ?? null,
      name: p.name,
      variant: null,
      unit_price_paise: variantSellPaise(p, variant),
      gst_rate: p.gst_rate,
      image_uri: p.image_uri,
    });
  }

  function addToCart() {
    // Products with dimensions go through the picker to choose a variant;
    // simple products add straight to the cart (single default variant).
    if (hasVar) {
      router.push({ pathname: '/variant-select', params: { id: p.id } });
      return;
    }
    addSimple();
    setAdded(true);
    setTimeout(() => setAdded(false), 1200);
  }

  function billNow() {
    addSimple();
    router.push('/customer-select');
  }

  return (
    <Pressable onPress={() => router.push({ pathname: '/add-item', params: { id: p.id } })}>
      <Card elevated style={{ gap: 12 }}>
        <View style={{ flexDirection: 'row', gap: 12 }}>
          {p.image_uri ? (
            <Image source={{ uri: p.image_uri }} style={{ width: 56, height: 56, borderRadius: radius.md }} contentFit="cover" />
          ) : (
            <IconTile icon={v.icon} bg={v.tintBg} tint={v.tint} size={56} rounded={radius.md} iconSize={26} />
          )}
          <View style={{ flex: 1 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
              <Text variant="bodyStrong" style={{ flex: 1 }}>
                {p.name}
              </Text>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <View style={{ backgroundColor: low ? colors.alertBg : colors.tintGreen, borderRadius: radius.pill, paddingHorizontal: 8, paddingVertical: 2 }}>
                  <Text variant="captionStrong" color={low ? colors.alertText : colors.emerald700}>
                    {p.qty} {p.unit}
                  </Text>
                </View>
                <Icon name="chevron-right" size={16} color={colors.textTertiary} />
              </View>
            </View>
            <Text variant="caption" style={{ marginTop: 2 }}>
              {[p.code, p.category, summary || null].filter(Boolean).join(' · ')}
            </Text>
          </View>
        </View>

        {firstOption && firstOption.values.length ? (
          <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>
            {firstOption.values.map((s) => (
              <View key={s} style={{ backgroundColor: colors.tintSlate, borderRadius: radius.pill, paddingHorizontal: 10, paddingVertical: 3 }}>
                <Text variant="captionStrong" color={colors.textSecondary}>
                  {s}
                </Text>
              </View>
            ))}
          </View>
        ) : null}

        <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 24 }}>
          <View>
            <Text variant="caption">Cost</Text>
            <Text variant="amount">{formatPaise(p.cost_paise)}</Text>
          </View>
          <View>
            <Text variant="caption">Sell</Text>
            <Text variant="amount">{formatPaise(p.sell_paise)}</Text>
          </View>
          {margin ? (
            <View style={{ flex: 1, alignItems: 'flex-end' }}>
              <View style={{ backgroundColor: colors.tintGreen, borderRadius: radius.pill, paddingHorizontal: 10, paddingVertical: 3 }}>
                <Text variant="captionStrong" color={colors.emerald700}>
                  {margin}
                </Text>
              </View>
            </View>
          ) : null}
        </View>

        {hasVar ? (
          <Pressable
            onPress={addToCart}
            style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, height: 40, borderRadius: radius.md, borderCurve: 'continuous', backgroundColor: colors.tintTeal }}
          >
            <Icon name="sliders" size={16} color={colors.teal} />
            <Text variant="captionStrong" color={colors.teal}>
              Add to cart
            </Text>
          </Pressable>
        ) : (
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Pressable
              onPress={addToCart}
              style={{ flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, height: 40, borderRadius: radius.md, borderCurve: 'continuous', backgroundColor: added ? colors.tintGreen : colors.tintTeal }}
            >
              <Icon name={added ? 'check' : 'plus'} size={16} color={added ? colors.emerald700 : colors.teal} />
              <Text variant="captionStrong" color={added ? colors.emerald700 : colors.teal}>
                {added ? 'Added' : 'Add to cart'}
              </Text>
            </Pressable>
            <Pressable
              onPress={billNow}
              style={{ flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, height: 40, borderRadius: radius.md, borderCurve: 'continuous', backgroundColor: colors.teal }}
            >
              <Icon name="zap" size={16} color={colors.white} />
              <Text variant="captionStrong" color={colors.white}>
                Bill now
              </Text>
            </Pressable>
          </View>
        )}

        {low ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 10 }}>
            <Icon name="alert-triangle" size={14} color={colors.alertText} />
            <Text variant="captionStrong" color={colors.alertText}>
              Low stock — reorder soon
            </Text>
          </View>
        ) : null}
      </Card>
    </Pressable>
  );
}
