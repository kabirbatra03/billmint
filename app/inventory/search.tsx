import { useState, useMemo } from 'react';
import { View, Text, Pressable, ScrollView } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { ScreenWrapper } from '@/components/ui/ScreenWrapper';
import { Header } from '@/components/ui/Header';
import { Input } from '@/components/ui/Input';
import { Button } from '@/components/ui/Button';
import { Search, Plus, Minus } from '@/components/ui/icons';
import { colors } from '@/constants/colors';
import { categories, formatCurrency, type Category } from '@/constants/catalog';
import { cartLine, catalogSummary, variantStock } from '@/lib/catalog';
import { useProducts } from '@/lib/merchant-data';
import { useCartStore } from '@/store/cartStore';
import { useLanguage } from '@/components/providers/LanguageProvider';

function CategoryChip({
  label,
  active,
  onPress,
}: {
  label: string;
  active: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      className={`px-4 py-2 rounded-full border mr-2 ${
        active ? 'bg-primary border-primary' : 'bg-card border-border'
      }`}
    >
      <Text className={`text-sm font-medium ${active ? 'text-white' : 'text-foreground'}`}>
        {label}
      </Text>
    </Pressable>
  );
}

export default function ProductSearchScreen() {
  const { t } = useLanguage();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const addItem = useCartStore((s) => s.addItem);
  const cartItems = useCartStore((s) => s.items);
  const { data, loading, error } = useProducts();
  const products = useMemo(() => (data ?? []).map(catalogSummary), [data]);
  const [search, setSearch] = useState('');
  const [activeCategory, setActiveCategory] = useState<Category>('All');
  const [quantities, setQuantities] = useState<Record<string, number>>({});

  const filteredProducts = useMemo(() => {
    return products.filter((product) => {
      const matchesCategory = activeCategory === 'All' || product.category === activeCategory;
      const query = search.trim().toLowerCase();
      const matchesSearch =
        !query ||
        product.name.toLowerCase().includes(query) ||
        product.sku.toLowerCase().includes(query);
      return matchesCategory && matchesSearch;
    });
  }, [products, search, activeCategory]);

  const availableByVariant = new Map(products.flatMap((product) =>
    product.variants.map((variant) => {
      const inCart = cartItems.filter((item) => item.productVariantId === variant.id)
        .reduce((sum, item) => sum + item.quantity, 0);
      return [variant.id, Math.max(0, variantStock(variant) - inCart)] as const;
    }),
  ));
  const selectedItems = products.flatMap((product) => product.variants.flatMap((variant) => {
    const quantity = Math.min(quantities[variant.id] ?? 0, availableByVariant.get(variant.id) ?? 0);
    return quantity > 0 ? [cartLine(product, variant, quantity)] : [];
  }));

  const totalSelected = selectedItems.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0);
  const selectedCount = selectedItems.reduce((sum, item) => sum + item.quantity, 0);

  const updateQty = (variantId: string, delta: number) => {
    const available = availableByVariant.get(variantId) ?? 0;
    setQuantities((prev) => ({
      ...prev,
      [variantId]: Math.max(0, Math.min(available, Math.min(prev[variantId] ?? 0, available) + delta)),
    }));
  };

  const handleAddToCart = () => {
    selectedItems.forEach(addItem);
    router.dismissTo('/(tabs)/cart');
  };

  return (
    <ScreenWrapper scroll={false}>
      <Header title={t('Search Products')} />

      <View className="flex-1">
        <ScrollView
          className="flex-1"
          contentContainerClassName="p-4 pb-32 gap-4"
          showsVerticalScrollIndicator={false}
        >
          <Input
            placeholder={t('Search products...')}
            value={search}
            onChangeText={setSearch}
            leftIcon={<Search size={20} color={colors.light.mutedForeground} />}
          />

          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerClassName="pb-1"
          >
            {categories.map((category) => (
              <CategoryChip
                key={category}
                label={t(category)}
                active={activeCategory === category}
                onPress={() => setActiveCategory(category)}
              />
            ))}
          </ScrollView>

          <View className="gap-3">
            {!filteredProducts.length && (
              <Text className="text-muted-foreground text-center p-4">
                {error ?? (loading ? t('Loading products…') : t('No matching products.'))}
              </Text>
            )}
            {filteredProducts.flatMap((product) => product.variants.map((variant) => {
              const available = availableByVariant.get(variant.id) ?? 0;
              const qty = Math.min(quantities[variant.id] ?? 0, available);
              return (
                <View
                  key={variant.id}
                  className="flex-row items-center gap-3 bg-card rounded-2xl border border-border p-3"
                >
                  <View className="w-14 h-14 rounded-xl bg-muted items-center justify-center">
                    <Text className="text-2xl">{product.imageEmoji}</Text>
                  </View>
                  <View className="flex-1 gap-1">
                    <Text className="text-sm font-semibold text-foreground">{product.name}</Text>
                    <Text className="text-xs text-muted-foreground">{t('{sku} · {name} · {available} available', { sku: product.sku, name: variant.name, available })}</Text>
                    <Text className="text-sm font-bold text-primary">
                      {formatCurrency(variant.price)}
                    </Text>
                  </View>
                  <View className="items-end gap-1">
                    {qty > 0 && (
                      <Text className="text-xs text-muted-foreground">
                        {formatCurrency(variant.price * qty)}
                      </Text>
                    )}
                    <View className="flex-row items-center gap-2">
                      <Pressable
                        onPress={() => updateQty(variant.id, -1)}
                        className="w-8 h-8 rounded-full bg-muted items-center justify-center active:opacity-80"
                      >
                        <Minus size={16} color={colors.light.foreground} />
                      </Pressable>
                      <Text className="w-6 text-center text-foreground font-semibold">
                        {qty}
                      </Text>
                      <Pressable
                        disabled={qty >= available}
                        onPress={() => updateQty(variant.id, 1)}
                        className="w-8 h-8 rounded-full bg-primary items-center justify-center active:opacity-80"
                      >
                        <Plus size={16} color="#fff" />
                      </Pressable>
                    </View>
                  </View>
                </View>
              );
            }))}
          </View>
        </ScrollView>

        {selectedCount > 0 && (
          <View
            className="absolute bottom-0 left-0 right-0 px-4 pt-4 bg-card border-t border-border gap-3"
            style={{ paddingBottom: insets.bottom + 16 }}
          >
            <View className="flex-row items-center justify-between">
              <View>
                <Text className="text-foreground font-semibold">
                  {selectedCount} Item{selectedCount > 1 ? 's' : ''} selected
                </Text>
                <Text className="text-2xl font-bold text-foreground">
                  {formatCurrency(totalSelected)}
                </Text>
              </View>
              <Button onPress={handleAddToCart} className="bg-success rounded-full px-6">{t('Add to Cart')}</Button>
            </View>
          </View>
        )}
      </View>
    </ScreenWrapper>
  );
}
