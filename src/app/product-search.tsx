import { useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { router, useLocalSearchParams } from 'expo-router';
import { Image } from 'expo-image';
import { Screen } from '@/components/ui/screen';
import { Text } from '@/components/ui/text';
import { Icon } from '@/components/ui/icon';
import { Card } from '@/components/ui/card';
import { IconTile } from '@/components/ui/icon-tile';
import { Chip } from '@/components/ui/chip';
import { colors, fonts, radius } from '@/theme/tokens';
import { useProducts } from '@/hooks/use-products';
import { useCart } from '@/providers/cart-provider';
import { formatPaise, isLowStock } from '@/lib/format';
import { productVisual } from '@/lib/product-display';
import { hasVariants, variantSellPaise } from '@/lib/variants';
import type { Product } from '@/types/db';

export default function ProductSearch() {
  const insets = useSafeAreaInsets();
  // scan.tsx pushes here with a `code` param (from a barcode); support an
  // optional `q` too. Either one prefills the search box.
  const params = useLocalSearchParams<{ code?: string; q?: string }>();
  const [query, setQuery] = useState(params.code ?? params.q ?? '');
  const [active, setActive] = useState('All');
  const { data: products = [], isLoading, isError, refetch } = useProducts();

  // Category chips = "All" + the categories the vendor actually has.
  const categories = useMemo(() => {
    const set = new Set<string>();
    for (const p of products) if (p.category) set.add(p.category);
    return ['All', ...Array.from(set)];
  }, [products]);

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return products.filter((p) => {
      if (active !== 'All' && p.category !== active) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        (p.code?.toLowerCase().includes(q) ?? false) ||
        (p.category?.toLowerCase().includes(q) ?? false)
      );
    });
  }, [products, active, query]);

  return (
    <View style={{ flex: 1, backgroundColor: colors.pageBg }}>
      <View style={{ backgroundColor: colors.card, paddingTop: insets.top + 8, paddingBottom: 12, paddingHorizontal: 16, borderBottomWidth: 1, borderBottomColor: colors.border, gap: 12 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <Pressable onPress={() => router.back()} hitSlop={8} style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: colors.tintSlate, alignItems: 'center', justifyContent: 'center' }}>
            <Icon name="chevron-left" size={22} color={colors.textPrimary} />
          </Pressable>
          <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: colors.tintSlate, borderRadius: radius.pill, paddingHorizontal: 16, height: 44 }}>
            <Icon name="search" size={18} color={colors.textTertiary} />
            <TextInput
              value={query}
              onChangeText={setQuery}
              placeholder="Search by name, code or category"
              placeholderTextColor={colors.textTertiary}
              autoFocus={!query}
              returnKeyType="search"
              style={{ flex: 1, fontFamily: fonts.regular, fontSize: 15, color: colors.textPrimary, padding: 0 }}
            />
            {query.length > 0 ? (
              <Pressable onPress={() => setQuery('')} hitSlop={8}>
                <Icon name="x" size={16} color={colors.textTertiary} />
              </Pressable>
            ) : null}
          </View>
        </View>
        {categories.length > 1 ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
            {categories.map((c) => (
              <Chip key={c} label={c} active={c === active} onPress={() => setActive(c)} />
            ))}
          </ScrollView>
        ) : null}
      </View>

      <Screen scroll contentStyle={{ padding: 16, gap: 12, paddingTop: 16, paddingBottom: insets.bottom + 24 }}>
        {isLoading ? (
          <View style={{ paddingVertical: 48, alignItems: 'center' }}>
            <ActivityIndicator color={colors.teal} />
          </View>
        ) : isError ? (
          <EmptyState icon="alert-triangle" title="Couldn't load products" sub="Check your connection and try again." action="Retry" onAction={() => refetch()} />
        ) : shown.length === 0 ? (
          <EmptyState
            icon="search"
            title={query.trim() ? 'No products match' : 'No products yet'}
            sub={query.trim() ? 'Try a different name, code or category.' : 'Add your first item to start billing.'}
          />
        ) : (
          shown.map((p) => <ProductRow key={p.id} product={p} />)
        )}
      </Screen>
    </View>
  );
}

function ProductRow({ product: p }: { product: Product }) {
  const v = productVisual(p.category);
  const low = isLowStock(p.qty, p.low_stock_threshold);
  const { addItem } = useCart();
  const [added, setAdded] = useState(false);
  const hasVar = hasVariants(p);

  function onAdd() {
    // Products with dimensions pick an exact variant; simple products add
    // straight to the cart (single default variant), mirroring the stock list.
    if (hasVar) {
      router.push({ pathname: '/variant-select', params: { id: p.id } });
      return;
    }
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
    setAdded(true);
    setTimeout(() => setAdded(false), 1200);
  }

  return (
    <Card elevated style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
      {p.image_uri ? (
        <Image source={{ uri: p.image_uri }} style={{ width: 44, height: 44, borderRadius: radius.md }} contentFit="cover" />
      ) : (
        <IconTile icon={v.icon} bg={v.tintBg} tint={v.tint} size={44} iconSize={22} />
      )}
      <View style={{ flex: 1 }}>
        <Text variant="bodyStrong">{p.name}</Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 2, flexWrap: 'wrap' }}>
          {p.code ? <Text variant="caption">{p.code}</Text> : null}
          {p.category ? <Text variant="caption">{p.category}</Text> : null}
          <Text variant="captionStrong" color={colors.teal}>
            {formatPaise(p.sell_paise)}
          </Text>
          <View style={{ backgroundColor: low ? colors.alertBg : colors.tintGreen, borderRadius: radius.pill, paddingHorizontal: 8, paddingVertical: 2 }}>
            <Text variant="captionStrong" color={low ? colors.alertText : colors.emerald700}>
              {p.qty} {p.unit}
            </Text>
          </View>
        </View>
      </View>
      <Pressable
        onPress={onAdd}
        disabled={added}
        style={{ flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: added ? colors.tintGreen : colors.tintTeal, borderRadius: radius.pill, paddingHorizontal: 14, paddingVertical: 8 }}
      >
        <Icon name={added ? 'check' : hasVar ? 'sliders' : 'plus'} size={14} color={added ? colors.emerald700 : colors.teal} />
        <Text variant="captionStrong" color={added ? colors.emerald700 : colors.teal}>
          {added ? 'Added' : hasVar ? 'Choose' : 'Add'}
        </Text>
      </Pressable>
    </Card>
  );
}

function EmptyState({ icon, title, sub, action, onAction }: { icon: string; title: string; sub: string; action?: string; onAction?: () => void }) {
  return (
    <View style={{ paddingVertical: 40, alignItems: 'center', gap: 8 }}>
      <IconTile icon={icon} bg={colors.tintSlate} tint={colors.textTertiary} size={56} rounded={radius.md} iconSize={26} />
      <Text variant="bodyStrong" style={{ marginTop: 4 }}>
        {title}
      </Text>
      <Text variant="caption" style={{ textAlign: 'center' }}>
        {sub}
      </Text>
      {action && onAction ? (
        <Pressable onPress={onAction} style={{ marginTop: 8, backgroundColor: colors.teal, borderRadius: radius.pill, paddingHorizontal: 18, paddingVertical: 10 }}>
          <Text variant="captionStrong" color={colors.white}>
            {action}
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
}
