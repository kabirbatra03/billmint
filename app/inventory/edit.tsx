import { useEffect, useState } from 'react';
import { View, Text, ScrollView } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { ScreenWrapper } from '@/components/ui/ScreenWrapper';
import { Header } from '@/components/ui/Header';
import { Input } from '@/components/ui/Input';
import { Button } from '@/components/ui/Button';
import { api } from '@/lib/api';
import { useBillingSession } from '@/lib/billing-session';
import { catalogSummary, stockCategoryLabel, variantStock } from '@/lib/catalog';
import { refreshBillingResource, useBillingSnapshot } from '@/lib/offline-billing';
import { soldQuantities } from '@/lib/offline-billing-model';
import { useProduct, type CatalogProduct } from '@/lib/merchant-data';
import { nanoid } from '@/lib/nanoid';
import { useLanguage } from '@/components/providers/LanguageProvider';

function EditItemForm({ product }: { product: ReturnType<typeof catalogSummary> }) {
  const { t } = useLanguage();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { owner, online } = useBillingSession();
  const { data } = useBillingSnapshot(owner);
  const [editId] = useState(() => nanoid());
  // Stock still owed to unsynced bills may exceed the server count, so the
  // baseline is not floored at zero like the displayed stock.
  const [baseline] = useState(() => {
    const sold = soldQuantities(data.pending);
    const cached = data.products?.find((entry) => entry.id === product.id)?.variants;
    return new Map(product.variants.map((variant) => {
      const server = cached?.find((entry) => entry.id === variant.id);
      return [variant.id, server ? variantStock(server) - (sold.get(variant.id) ?? 0) : variantStock(variant)];
    }));
  });
  const [name, setName] = useState(product.name);
  const [costPrice, setCostPrice] = useState(String(product.costPrice));
  const [sellingPrice, setSellingPrice] = useState(String(product.sellingPrice));
  const [initialStock] = useState(() => Object.fromEntries([...baseline].map(([id, qty]) => [id, String(Math.max(0, qty))])));
  const [stock, setStock] = useState(initialStock);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string>();

  const handleSave = async () => {
    if (saving || !owner) return;
    setError(undefined);
    if (!name.trim()) {
      setError(t('Enter a product name.'));
      return;
    }
    const prices = [Number(costPrice), Number(sellingPrice)];
    const quantities = product.variants.map((variant) => ({ variant, qty: Number(stock[variant.id] ?? '') }));
    if (!prices.every((price) => costPrice.trim() && sellingPrice.trim() && Number.isFinite(price) && price >= 0) ||
      !quantities.every(({ variant, qty }) => stock[variant.id]?.trim() && Number.isSafeInteger(qty) && qty >= 0)) {
      setError(t('Enter valid prices and whole-number stock quantities.'));
      return;
    }
    setSaving(true);
    try {
      await api<{ product: CatalogProduct }>(`/api/products/${encodeURIComponent(product.id)}`, {
        method: 'PATCH',
        headers: { 'X-BillMint-Owner': owner },
        body: JSON.stringify({
          editId,
          ...(name.trim() !== product.name && { name: name.trim() }),
          ...(prices[0] !== product.costPrice && { costPrice: prices[0] }),
          ...(prices[1] !== product.sellingPrice && { sellingPrice: prices[1] }),
          stockChanges: quantities
            .map(({ variant, qty }) => ({ variantId: variant.id, change: qty - (baseline.get(variant.id) ?? 0) }))
            .filter(({ variantId, change }) => change !== 0 && stock[variantId] !== initialStock[variantId]),
        }),
      });
      await refreshBillingResource(owner, 'products');
      router.back();
    } catch (error) {
      setError(error instanceof Error ? error.message : t('Could not save the changes.'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <View className="flex-1">
      <ScrollView className="flex-1" contentContainerClassName="p-4 pb-28 gap-5">
        <Text className="text-muted-foreground text-sm">{product.sku} · {stockCategoryLabel(product.category, t)}</Text>
        <Input label={t('Product Name')} accessibilityLabel={t('Product Name')} value={name} onChangeText={setName} />
        <View className="flex-row gap-3">
          <Input
            label={t('Cost Price (₹)')}
            accessibilityLabel={t('Cost Price')}
            keyboardType="number-pad"
            value={costPrice}
            onChangeText={setCostPrice}
            containerClassName="flex-1"
          />
          <Input
            label={t('Selling Price (₹)')}
            accessibilityLabel={t('Selling Price')}
            keyboardType="number-pad"
            value={sellingPrice}
            onChangeText={setSellingPrice}
            containerClassName="flex-1"
          />
        </View>
        <View className="gap-3">
          <Text className="text-sm font-semibold text-muted-foreground uppercase tracking-wider">{t('Stock on hand')}</Text>
          {product.variants.map((variant) => (
            <Input
              key={variant.id}
              label={variant.name === 'Default' ? t('Stock') : t('Stock — {name}', { name: variant.name })}
              accessibilityLabel={t('Stock — {name}', { name: variant.name })}
              placeholder="0"
              keyboardType="number-pad"
              value={stock[variant.id] ?? ''}
              onChangeText={(value) => setStock((current) => ({ ...current, [variant.id]: value }))}
            />
          ))}
        </View>
      </ScrollView>

      <View
        className="absolute bottom-0 left-0 right-0 px-4 pt-4 bg-card border-t border-border"
        style={{ paddingBottom: insets.bottom + 16 }}
      >
        {!online && <Text className="text-destructive text-sm mb-2">{t('Reconnect to save stock changes.')}</Text>}
        {error && <Text className="text-destructive text-sm mb-2">{error}</Text>}
        <Button onPress={handleSave} disabled={!online} loading={saving} className="bg-success rounded-full">{t('Save Changes')}</Button>
      </View>
    </View>
  );
}

export default function EditItemScreen() {
  const { t } = useLanguage();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data, error, loading } = useProduct(id);
  const { owner, online } = useBillingSession();
  // Stock edits are applied as changes from this baseline, so load the latest
  // server counts before the form captures it.
  const [fresh, setFresh] = useState(false);
  useEffect(() => {
    if (!owner || !online) {
      setFresh(true);
      return;
    }
    refreshBillingResource(owner, 'products').catch(() => {}).finally(() => setFresh(true));
  }, [owner]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <ScreenWrapper scroll={false}>
      <Header title={t('Edit Item')} />
      {data && fresh ? (
        <EditItemForm key={data.id} product={catalogSummary(data)} />
      ) : (
        <Text className="text-muted-foreground p-4">{error ?? (loading || !fresh ? t('Loading product…') : t('Product not found.'))}</Text>
      )}
    </ScreenWrapper>
  );
}
