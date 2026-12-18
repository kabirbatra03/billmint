import { useState, useMemo } from 'react';
import { View, Text, Pressable, ScrollView } from 'react-native';
import { useRouter } from 'expo-router';
import { ScreenWrapper } from '@/components/ui/ScreenWrapper';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Search, Plus, Warning, ChevronRight } from '@/components/ui/icons';
import { colors } from '@/constants/colors';
import { calculateMargin, categories, formatCurrency, type Category } from '@/constants/catalog';
import { catalogSummary, matchesStockSearch, stockCategoryLabel, variantStock } from '@/lib/catalog';
import { useProducts } from '@/lib/merchant-data';
import { useShopPermissions } from '@/lib/billing-session';
import { useLanguage } from '@/components/providers/LanguageProvider';

function SummaryPill({
  label,
  value,
  textColor,
  bgColor,
}: {
  label: string;
  value: string;
  textColor: string;
  bgColor: string;
}) {
  return (
    <View className="flex-1 rounded-2xl p-3 gap-0.5" style={{ backgroundColor: bgColor }}>
      <Text className="text-xs" style={{ color: textColor, opacity: 0.8 }}>
        {label}
      </Text>
      <Text className="text-xl font-bold" style={{ color: textColor }}>
        {value}
      </Text>
    </View>
  );
}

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

export default function StockScreen() {
  const { t } = useLanguage();
  const router = useRouter();
  const { permissions } = useShopPermissions();
  const { data, error, loading } = useProducts();
  const products = useMemo(() => (data ?? []).map(catalogSummary), [data]);
  const [search, setSearch] = useState('');
  const [activeCategory, setActiveCategory] = useState<Category>('All');

  const filteredProducts = useMemo(() => {
    return products.filter((product) => {
      const matchesCategory = activeCategory === 'All' || product.category === activeCategory;
      return matchesCategory && matchesStockSearch(product, search, t);
    });
  }, [products, search, activeCategory, t]);

  const totalSkus = products.length;
  const stockValue = products.reduce(
    (sum, product) => sum + product.stockValue,
    0
  );
  const lowStockCount = products.filter((p) => p.lowStock).length;

  if (!permissions.canInventory) {
    return (
      <ScreenWrapper>
        <View className="px-4 py-8">
          <View className="bg-card border border-border rounded-2xl p-5 gap-2">
            <Text className="text-base font-semibold text-foreground">{t('Inventory access required')}</Text>
            <Text className="text-sm text-muted-foreground">
              {t('Ask your shop owner to enable Inventory permission for your account.')}
            </Text>
          </View>
        </View>
      </ScreenWrapper>
    );
  }

  return (
    <ScreenWrapper contentClassName="pb-28">
      <View className="px-4 pt-2 pb-6 gap-4">
        {/* Header */}
        <View className="flex-row items-center justify-between">
          <Text className="text-2xl font-bold text-foreground">{t('Stock')}</Text>
          <Pressable
            onPress={() => router.push('/inventory/add' as any)}
            className="w-10 h-10 rounded-full bg-primary items-center justify-center active:opacity-90"
          >
            <Plus size={24} color="#fff" />
          </Pressable>
        </View>

        <View className="flex-row gap-2">
          <Button variant="outline" size="sm" className="flex-1" onPress={() => router.push('/inventory/supplier-bill')}>
            {t('Scan supplier bill')}
          </Button>
          {permissions.canManageMarketplaces && (
            <Button variant="outline" size="sm" className="flex-1" onPress={() => router.push('/marketplaces' as any)}>
              {t('Marketplace Sync')}
            </Button>
          )}
        </View>

        {/* Summary Pills */}
        <View className="flex-row gap-3">
          <SummaryPill
            label={t('Total SKUs')}
            value={String(totalSkus)}
            textColor={colors.light.primary}
            bgColor={colors.light.primaryLight}
          />
          <SummaryPill
            label={t('Stock Value')}
            value={formatCurrency(stockValue)}
            textColor={colors.light.success}
            bgColor={colors.light.successLight}
          />
          <SummaryPill
            label={t('Low Stock')}
            value={String(lowStockCount)}
            textColor={colors.light.destructive}
            bgColor={colors.light.destructiveLight}
          />
        </View>

        {/* Search */}
        <Input
          variant="search"
          placeholder={t('Search products...')}
          value={search}
          onChangeText={setSearch}
          leftIcon={<Search size={20} color={colors.light.mutedForeground} />}
        />

        {/* Category Chips */}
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

        {/* Product List */}
        <View className="gap-3">
          {!filteredProducts.length && (
            <Text className="text-muted-foreground text-center py-6">
              {error ?? (loading ? t('Loading products…') : products.length ? t('No matching products.') : t('No products yet. Add your first item to get started.'))}
            </Text>
          )}
          {filteredProducts.map((product) => {
            const margin = calculateMargin(product.costPrice, product.sellingPrice);
            const categoryLabel = stockCategoryLabel(product.category, t);
            return (
              <Pressable
                key={product.id}
                onPress={() => router.push(`/product/${product.id}` as any)}
                className="active:opacity-90"
              >
                <View className="bg-card rounded-2xl border border-border p-4 gap-3">
                  <View className="flex-row gap-3">
                    <View className="w-14 h-14 rounded-2xl bg-muted items-center justify-center">
                      <Text className="text-3xl">{product.imageEmoji}</Text>
                    </View>
                    <View className="flex-1 gap-1">
                      <View className="flex-row items-start justify-between">
                        <Text className="text-base font-semibold text-foreground" numberOfLines={1}>
                          {product.name}
                        </Text>
                        <View className="flex-row items-center gap-1">
                          <Text className="text-sm font-semibold text-success">{t('{stockQty} pcs', { stockQty: product.stockQty })}</Text>
                          <ChevronRight size={16} color={colors.light.mutedForeground} />
                        </View>
                      </View>
                      <Text className="text-xs text-muted-foreground">{t('{sku} · {category} · {length} sizes', { sku: product.sku, category: categoryLabel, length: product.sizes.length })}</Text>
                      <View className="flex-row flex-wrap gap-1 mt-1">
                        {product.variants.map((variant) => (
                          <View
                            key={variant.id}
                            className="px-2 py-0.5 rounded bg-primary-light"
                          >
                            <Text className="text-xs font-semibold text-primary">
                              {variant.name}: {variantStock(variant)}
                            </Text>
                          </View>
                        ))}
                      </View>
                    </View>
                  </View>

                  <View className="flex-row items-center justify-between pt-3 border-t border-border">
                    <View className="flex-row gap-6">
                      <View>
                        <Text className="text-xs text-muted-foreground">{t('Cost')}</Text>
                        <Text className="text-sm font-semibold text-foreground">
                          {formatCurrency(product.costPrice)}
                        </Text>
                      </View>
                      <View>
                        <Text className="text-xs text-muted-foreground">{t('Sell')}</Text>
                        <Text className="text-sm font-semibold text-foreground">
                          {formatCurrency(product.sellingPrice)}
                        </Text>
                      </View>
                      <View>
                        <Text className="text-xs text-muted-foreground">{t('Margin')}</Text>
                        <Text className="text-sm font-semibold text-success">+{margin}%</Text>
                      </View>
                    </View>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={t('Edit {name}', { name: product.name })}
                      onPress={() => router.push({ pathname: '/inventory/edit', params: { id: product.id } } as any)}
                      hitSlop={8}
                      className="px-4 py-2 rounded-full bg-primary-light active:opacity-80"
                    >
                      <Text className="text-sm font-semibold text-primary">{t('Edit stock')}</Text>
                    </Pressable>
                  </View>

                  {product.lowStock && (
                    <View className="flex-row items-center gap-2 bg-destructive-light px-3 py-2 rounded-xl">
                      <Warning size={16} color={colors.light.destructive} />
                      <Text className="text-destructive text-xs font-semibold">{t('Low stock — reorder soon')}</Text>
                    </View>
                  )}
                </View>
              </Pressable>
            );
          })}
        </View>
      </View>
    </ScreenWrapper>
  );
}
