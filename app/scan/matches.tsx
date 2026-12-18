import { useState } from 'react';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { View, Text, Pressable, ScrollView } from 'react-native';
import { ScreenWrapper } from '@/components/ui/ScreenWrapper';
import { Header } from '@/components/ui/Header';
import { Input } from '@/components/ui/Input';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Search } from '@/components/ui/icons';
import { formatCurrency, calculateMargin } from '@/constants/catalog';
import { catalogSummary, stockCategoryLabel } from '@/lib/catalog';
import { barcodeMatches } from '@/lib/barcode';
import { useProducts } from '@/lib/merchant-data';
import { useShopPermissions } from '@/lib/billing-session';
import { useLanguage } from '@/components/providers/LanguageProvider';

const filters = ['Kurtis', 'Sarees', 'Sets', 'Dupattas'] as const;

export default function MatchesScreen() {
  const { t } = useLanguage();
  const { permissions } = useShopPermissions();
  const router = useRouter();
  const { barcode } = useLocalSearchParams<{ barcode?: string }>();
  const [query, setQuery] = useState('');
  const [activeFilter, setActiveFilter] = useState<string | null>(null);

  const { data, loading, error } = useProducts();
  const products = data ?? [];
  const isBarcode = Boolean(barcode?.trim());
  const matches = barcode ? barcodeMatches(products, barcode) : [];

  const filteredProducts = isBarcode
    ? matches.map(({ product }) => catalogSummary(product))
    : products.map(catalogSummary).filter((p) => {
        const matchesQuery =
          query.trim() === '' ||
          p.name.toLowerCase().includes(query.toLowerCase()) ||
          p.sku.toLowerCase().includes(query.toLowerCase());
        const matchesFilter = !activeFilter || p.category === activeFilter;
        return matchesQuery && matchesFilter;
      });

  function handleSelect(productId: string) {
    const variantId = matches.find(({ product }) => product.id === productId)?.variant?.id;
    router.push({
      pathname: '/product/[id]',
      params: { id: productId, mode: 'scan', ...(variantId ? { variantId } : {}) },
    });
  }

  return (
    <ScreenWrapper className="bg-background">
      <Header
        title={isBarcode ? t('Barcode Results') : t('Product Matches')}
        right={
          isBarcode ? (
            <Badge variant="success">{t('Barcode')}</Badge>
          ) : undefined
        }
      />

      <View className="px-4 pt-4 gap-4">
        {barcode ? (
          <Text className="text-muted-foreground">
            {matches.length > 1 ? t('More than one product matches code {barcode}. Choose the correct product.', { barcode }) : t('Code: {barcode}', { barcode })}
          </Text>
        ) : (
          <Input
            placeholder={t('Search by name or SKU...')}
            value={query}
            onChangeText={setQuery}
            leftIcon={<Search size={18} color="#94a3b8" />}
          />
        )}

        {!isBarcode && (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} className="flex-row">
            <View className="flex-row gap-2 pb-1">
              {filters.map((filter) => {
                const active = activeFilter === filter;
                return (
                  <Pressable
                    key={filter}
                    onPress={() => setActiveFilter(active ? null : filter)}
                    className={`px-4 py-2 rounded-full border ${
                      active ? 'bg-primary border-primary' : 'bg-card border-border'
                    }`}
                  >
                    <Text className={`text-sm font-medium ${active ? 'text-primary-foreground' : 'text-foreground'}`}>
                      {t(filter)}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </ScrollView>
        )}

        {!isBarcode && (
          <View className="flex-row items-start gap-3 bg-primary-light rounded-xl p-4">
            <Text className="text-xl">✨</Text>
            <View className="flex-1">
              <Text className="text-foreground font-semibold">{t('{length} potential matches', { length: filteredProducts.length })}</Text>
              <Text className="text-muted-foreground text-sm mt-0.5">{t('Correct the match by selecting the right item.')}</Text>
            </View>
          </View>
        )}

        <View className="gap-3 pb-4">
          {!filteredProducts.length && (
            <Text className="text-muted-foreground">{error ?? (loading ? t('Loading products…') : t('No matching products.'))}</Text>
          )}
          {filteredProducts.map((product) => (
            <Pressable
              key={product.id}
              onPress={() => handleSelect(product.id)}
              className="bg-card border border-border rounded-2xl p-4 active:opacity-90"
            >
              <View className="flex-row gap-4">
                <View className="w-20 h-20 bg-muted rounded-xl items-center justify-center">
                  <Text className="text-4xl">{product.imageEmoji}</Text>
                </View>

                <View className="flex-1 gap-1">
                  <View className="flex-row items-center justify-between">
                    <Text className="text-foreground font-semibold text-base flex-1" numberOfLines={1}>
                      {product.name}
                    </Text>
                    {isBarcode && (
                      <Badge variant="success" className="ml-2">{t('Barcode Match')}</Badge>
                    )}
                  </View>

                  <Text className="text-muted-foreground text-sm">
                    {matches.find((match) => match.product.id === product.id)?.variant?.sku ?? product.sku}
                  </Text>

                  <View className="flex-row items-center gap-2 mt-1">
                    <Badge variant="secondary">{stockCategoryLabel(product.category, t)}</Badge>
                    {permissions.canViewReports && (
                      <Text className="text-xs text-muted-foreground">{t('Margin {value1}%', { value1: calculateMargin(product.costPrice, product.sellingPrice) })}</Text>
                    )}
                  </View>

                  <View className="flex-row items-center justify-between mt-2">
                    <View className="flex-row items-baseline gap-2">
                      <Text className="text-foreground font-semibold">{formatCurrency(product.sellingPrice)}</Text>
                      {permissions.canViewReports && (
                        <Text className="text-muted-foreground text-xs line-through">
                          {formatCurrency(product.costPrice)}
                        </Text>
                      )}
                    </View>

                    <Pressable
                      onPress={() => handleSelect(product.id)}
                      className={`rounded-full items-center justify-center ${
                        isBarcode ? 'px-5 py-2.5 bg-primary' : 'px-4 py-2 border border-primary bg-primary-light'
                      }`}
                    >
                      <Text className={`text-sm font-semibold ${isBarcode ? 'text-primary-foreground' : 'text-primary'}`}>
                        {isBarcode ? t('Select') : t('+ Size')}
                      </Text>
                    </Pressable>
                  </View>
                </View>
              </View>
            </Pressable>
          ))}
        </View>
      </View>
    </ScreenWrapper>
  );
}
