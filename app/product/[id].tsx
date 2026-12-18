import { useCallback, useState } from 'react';
import { useRouter, useLocalSearchParams, useFocusEffect } from 'expo-router';
import { View, Text, Pressable, Image, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ScreenWrapper } from '@/components/ui/ScreenWrapper';
import { Header } from '@/components/ui/Header';
import { Button } from '@/components/ui/Button';
import { formatCurrency } from '@/constants/catalog';
import { api } from '@/lib/api';
import { useBillingSession, useShopPermissions } from '@/lib/billing-session';
import { cartLine, catalogSummary, variantCartQuantity, variantStock } from '@/lib/catalog';
import { useProduct } from '@/lib/merchant-data';
import { photoUri } from '@/lib/product-vision';
import { useCartStore } from '@/store/cartStore';
import { useLanguage } from '@/components/providers/LanguageProvider';

export default function ProductDetailScreen() {
  const { t } = useLanguage();
  const router = useRouter();
  const { id, mode, variantId: initialVariantId } = useLocalSearchParams<{ id: string; mode?: string; variantId?: string }>();
  const insets = useSafeAreaInsets();
  const addItem = useCartStore((s) => s.addItem);
  const { owner, online } = useBillingSession();
  const { permissions } = useShopPermissions();

  const { data, error, loading } = useProduct(id);
  const productId = data?.id;
  const [photo, setPhoto] = useState<{ key: string; jpeg: string | null }>();
  const photoKey = owner && productId ? `${owner}:${productId}` : undefined;
  const jpeg = photo?.key === photoKey ? photo?.jpeg : undefined;
  const [variantId, setVariantId] = useState(initialVariantId);
  const [quantity, setQuantity] = useState(1);
  const items = useCartStore((s) => s.items);

  useFocusEffect(useCallback(() => {
    if (!owner || !productId || !photoKey || !online) return;
    const controller = new AbortController();
    api<{ jpeg: string | null }>(`/api/products/${encodeURIComponent(productId)}/photo`, {
      signal: controller.signal, headers: { 'X-BillMint-Owner': owner },
    }).then(({ jpeg }) => {
      if (!controller.signal.aborted) setPhoto({ key: photoKey, jpeg });
    }).catch(() => {});
    return () => controller.abort();
  }, [owner, productId, photoKey, online]));

  if (!data) {
    return (
      <ScreenWrapper>
        <Header title={t('Select Variant')} />
        <Text className="text-muted-foreground p-4">{error ?? (loading ? t('Loading product…') : t('Product not found.'))}</Text>
      </ScreenWrapper>
    );
  }

  const product = catalogSummary(data);
  const variant = product.variants.find((entry) => entry.id === variantId)
    ?? product.variants.find((entry) => variantStock(entry) > 0)
    ?? product.variants[0];
  const inCart = variant ? variantCartQuantity(items, variant) : 0;
  const available = Math.max(0, (variant ? variantStock(variant) : 0) - inCart);
  const price = variant?.price ?? 0;
  const total = price * quantity;

  function increment() {
    if (quantity < available) setQuantity((q) => q + 1);
  }

  function decrement() {
    setQuantity((q) => Math.max(1, q - 1));
  }

  function handleAddToCart() {
    if (!variant || quantity > available) return;
    addItem(cartLine(product, variant, quantity));
    router.push('/(tabs)/cart');
  }

  return (
    <ScreenWrapper scroll={false} className="bg-background">
      <Header
        title={t('Select Variant')}
        right={permissions.canInventory ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('Edit item')}
            onPress={() => router.push({ pathname: '/inventory/edit', params: { id: product.id } } as any)}
            hitSlop={8}
          >
            <Text className="text-primary font-semibold">{t('Edit')}</Text>
          </Pressable>
        ) : undefined}
      />

      <View className="flex-1 px-4 pt-4">
        <View className="items-center mb-6">
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={jpeg ? t('Retake product photo') : t('Add product photo')}
            disabled={!permissions.canInventory}
            onPress={() => router.push({ pathname: '/scan', params: { mode: 'product-photo', productId: product.id } })}
            className="w-40 h-40 bg-muted rounded-3xl overflow-hidden items-center justify-center mb-4"
          >
            {jpeg ? <Image source={{ uri: photoUri(jpeg) }} style={StyleSheet.absoluteFill} />
              : <Text className="text-7xl">{product.imageEmoji}</Text>}
            {permissions.canInventory && (
              <Text className="absolute bottom-2 rounded-full bg-card px-3 py-1 text-foreground">
                {jpeg ? t('Retake photo') : t('Add photo')}
              </Text>
            )}
          </Pressable>
          <Text className="text-2xl font-bold text-foreground text-center">{product.name}</Text>
          <Text className="text-muted-foreground mt-1">{product.sku}</Text>
          <Text className="text-primary text-xl font-semibold mt-2">{formatCurrency(price)}</Text>
        </View>

        <View className="gap-6">
          <View>
            <Text className="text-sm font-semibold text-muted-foreground uppercase tracking-wider mb-3">{t('Select Size')}</Text>
            <View className="flex-row flex-wrap gap-2">
              {product.variants.map((entry) => {
                const active = entry.id === variant?.id;
                return (
                  <Pressable
                    key={entry.id}
                    onPress={() => { setVariantId(entry.id); setQuantity(1); }}
                    className={`min-w-[44px] px-4 py-2.5 rounded-xl border items-center justify-center ${
                      active ? 'bg-primary border-primary' : 'bg-card border-border'
                    }`}
                  >
                    <Text className={`text-base font-semibold ${active ? 'text-primary-foreground' : 'text-foreground'}`}>
                      {entry.name}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>

          <View>
            <Text className="text-sm font-semibold text-muted-foreground uppercase tracking-wider mb-3">{t('Quantity')}</Text>
            <View className="flex-row items-center gap-4">
              <Pressable
                onPress={decrement}
                className="w-11 h-11 rounded-full bg-card border border-border items-center justify-center active:opacity-80"
              >
                <Text className="text-xl text-foreground font-semibold">−</Text>
              </Pressable>
              <Text className="text-xl font-bold text-foreground w-10 text-center">{quantity}</Text>
              <Pressable
                onPress={increment}
                className="w-11 h-11 rounded-full bg-card border border-border items-center justify-center active:opacity-80"
              >
                <Text className="text-xl text-foreground font-semibold">+</Text>
              </Pressable>
              <Text className="text-muted-foreground ml-auto">{t('{amount} each', { amount: formatCurrency(price) })}</Text>
            </View>
            <Text className="text-muted-foreground mt-2">{t('{available} available to add', { available })}</Text>
          </View>
        </View>

        {mode === 'scan' && (
          <Pressable onPress={() => router.push('/scan')} className="mt-6 self-center">
            <Text className="text-primary font-medium text-base">{t('Not what you scanned? Rescan')}</Text>
          </Pressable>
        )}
      </View>

      {permissions.canBill && (
        <View
          className="px-4 pt-4 pb-6 border-t border-border bg-card"
          style={{ paddingBottom: insets.bottom + 16 }}
        >
          <Button disabled={quantity > available} onPress={handleAddToCart} className="bg-success" textClassName="text-lg">{t('Add to Cart — {amount}', { amount: formatCurrency(total) })}</Button>
        </View>
      )}
    </ScreenWrapper>
  );
}
