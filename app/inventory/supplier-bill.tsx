import { useRef, useState } from 'react';
import { Image, Keyboard, ScrollView, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import { deleteAsync } from 'expo-file-system/legacy';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button } from '@/components/ui/Button';
import { Header } from '@/components/ui/Header';
import { Input } from '@/components/ui/Input';
import { ScreenWrapper } from '@/components/ui/ScreenWrapper';
import { api } from '@/lib/api';
import { useBillingSession } from '@/lib/billing-session';
import { useProducts, type CatalogProduct } from '@/lib/merchant-data';
import { nanoid } from '@/lib/nanoid';
import { refreshBillingResource } from '@/lib/offline-billing';
import { billTextFromFragments, dozenStockUnit, dozenStockValues, isSupplierBillGstRate, MAX_SUPPLIER_BILL_ROWS, parseSupplierBill, supplierBillNameKey } from '@/lib/supplier-bill';
import { supplierBillOcr } from '@/lib/supplier-bill-ocr';
import { useLanguage } from '@/components/providers/LanguageProvider';

type DraftRow = {
  id: string;
  name: string;
  quantity: string;
  unitCost: string;
  gstRate: string;
  variantId?: string | null;
  unit?: 'dozen';
  stockUnit?: 'piece' | 'dozen';
};

function matchesFor(row: DraftRow, products: CatalogProduct[]) {
  const key = supplierBillNameKey(row.name);
  return key ? products.filter((p) => supplierBillNameKey(p.name) === key)
    .flatMap((p) => p.variants.map((v) => ({ id: v.id, sku: p.sku, name: v.name, unit: p.metadata?.unit }))) : [];
}

function rowTarget(row: DraftRow, matches: ReturnType<typeof matchesFor>) {
  if (row.variantId === null) return null;
  if (row.variantId !== undefined) {
    return matches.some(({ id }) => id === row.variantId) ? row.variantId : undefined;
  }
  return matches.length === 1 ? matches[0].id : matches.length ? undefined : null;
}

export default function SupplierBillScreen() {
  const { t } = useLanguage();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { owner, online } = useBillingSession();
  const { data: products, error: catalogError } = useProducts();
  const [rows, setRows] = useState<DraftRow[]>();
  const [photo, setPhoto] = useState<string>();
  const [notice, setNotice] = useState<string>();
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState<'scan' | 'save'>();
  const [importId] = useState(nanoid);
  const locked = useRef(false);

  const update = (id: string, change: Partial<DraftRow>) => {
    setRows((current) => current?.map((row) => row.id === id ? { ...row, ...change } : row));
    setError(undefined);
  };

  const scan = async (camera: boolean) => {
    if (!supplierBillOcr || locked.current) return;
    locked.current = true;
    setBusy('scan');
    setError(undefined);
    let uri: string | undefined;
    try {
      if (camera && !(await ImagePicker.requestCameraPermissionsAsync()).granted) {
        setError(t('Allow camera access in settings or choose a photo instead.'));
        return;
      }
      const options: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'] };
      const result = await (camera ? ImagePicker.launchCameraAsync(options) : ImagePicker.launchImageLibraryAsync(options));
      if (result.canceled) return;
      uri = result.assets[0].uri;
      const parsed = parseSupplierBill(billTextFromFragments(await supplierBillOcr.recognize(uri)));
      if (parsed.length > MAX_SUPPLIER_BILL_ROWS) {
        setError(t('This photo has too many rows. Take separate photos of smaller sections of the bill.'));
        return;
      }
      if (photo?.startsWith('file:')) void deleteAsync(photo, { idempotent: true }).catch(() => {});
      setPhoto(uri);
      uri = undefined;
      setRows(parsed.map(({ name, quantity, unitCost, gstRate, unit }) => ({
        id: nanoid(), name, quantity: String(quantity), unitCost: String(unitCost), gstRate: String(gstRate ?? ''), unit,
      })));
      setNotice(parsed.length ? t('Check every line against the original bill. Add any missing items before saving.')
        : t('No line items were found. Try a clearer photo or add the items below.'));
    } catch {
      setError(t('Could not read this photo. Try again with a clear, well-lit bill.'));
    } finally {
      if (uri?.startsWith('file:')) void deleteAsync(uri, { idempotent: true }).catch(() => {});
      locked.current = false;
      setBusy(undefined);
    }
  };

  const save = async () => {
    if (!owner || !online || !rows?.length || !products || locked.current) return;
    const destinations = rows.map((row) => {
      const matches = matchesFor(row, products);
      const variantId = rowTarget(row, matches);
      return { variantId, stockUnit: dozenStockUnit(variantId, matches.find(({ id }) => id === variantId)?.unit, row.stockUnit) };
    });
    if (destinations.some(({ variantId }) => variantId === undefined)) {
      setError(t('Choose the stock variant or select New product for each matching item.'));
      return;
    }
    const unconfirmedUnit = rows.findIndex((row, index) => row.unit === 'dozen' && !destinations[index].stockUnit);
    if (unconfirmedUnit !== -1) {
      setError(t('Row {value1}: confirm whether to add stock in pieces or dozens.', { value1: unconfirmedUnit + 1 }));
      return;
    }
    const reviewed = rows.map((row, index) => {
      const { variantId, stockUnit } = destinations[index];
      const quantityFormat = row.unit === 'dozen' ? /^\d+(?:\.\d{1,2})?$/ : /^\d+$/;
      const quantity = quantityFormat.test(row.quantity.trim()) ? Number(row.quantity) : NaN;
      const unitCost = /^\d+(?:\.\d{1,2})?$/.test(row.unitCost.trim()) ? Number(row.unitCost) : NaN;
      return {
        name: row.name.trim(),
        ...(row.unit === 'dozen' && stockUnit ? dozenStockValues(quantity, unitCost, stockUnit) : { quantity, unitCost }),
        gstRate: /^\d+(?:\.\d{1,2})?$/.test(row.gstRate.trim()) ? Number(row.gstRate) : undefined,
        variantId,
      };
    });
    const invalid = reviewed.findIndex((row) => !row.name || row.name.length > 160 ||
      !Number.isSafeInteger(row.quantity) || row.quantity <= 0 || !Number.isSafeInteger(Math.round(row.unitCost * 100)));
    if (invalid !== -1) {
      setError(t('Row {value1}: enter a name, a quantity that adds a positive whole number to stock, and a unit cost (up to two decimals).', { value1: invalid + 1 }));
      return;
    }
    const invalidGst = reviewed.findIndex(({ variantId, gstRate }) => variantId === null && !isSupplierBillGstRate(gstRate));
    if (invalidGst !== -1) {
      setError(t('Row {value1}: confirm the GST rate for this new product. Enter 0 if it is not taxable.', { value1: invalidGst + 1 }));
      return;
    }
    Keyboard.dismiss();
    locked.current = true;
    setBusy('save');
    setError(undefined);
    try {
      await api('/api/products/supplier-bill', {
        method: 'POST',
        headers: { 'X-BillMint-Owner': owner },
        body: JSON.stringify({
          importId,
          rows: reviewed.map(({ gstRate, ...row }) => row.variantId === null ? { ...row, gstRate } : row),
        }),
      });
      if (photo?.startsWith('file:')) void deleteAsync(photo, { idempotent: true }).catch(() => {});
      await refreshBillingResource(owner, 'products');
      router.back();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t('Could not save this bill.'));
    } finally {
      locked.current = false;
      setBusy(undefined);
    }
  };

  return (
    <ScreenWrapper scroll={false}>
      <Header title={t('Scan supplier bill')} />
      <ScrollView className="flex-1" contentContainerClassName="p-4 gap-4" keyboardShouldPersistTaps="handled">
        <Text className="text-sm text-muted-foreground">{t('Take or choose a photo of your supplier bill. BillMint reads it on this device; the photo is not uploaded.')}</Text>
        {!supplierBillOcr && (
          <Text className="text-sm text-foreground">{t('Supplier bill scanning requires a native BillMint build for Android or iOS.')}</Text>
        )}
        <View className="flex-row gap-2">
          <Button className="flex-1 px-2" disabled={!supplierBillOcr || !!busy} onPress={() => void scan(true)}>{t('Take photo')}</Button>
          <Button className="flex-1 px-2" variant="outline" disabled={!supplierBillOcr || !!busy} onPress={() => void scan(false)}>{t('Choose photo')}</Button>
        </View>
        {busy === 'scan' && <Text accessibilityLiveRegion="polite" className="text-primary">{t('Reading the bill on your device…')}</Text>}
        {photo && <Image source={{ uri: photo }} accessibilityLabel={t('Supplier bill photo')} resizeMode="contain" className="h-32 w-full rounded-xl bg-muted" />}
        {rows && (
          <>
            <View className="gap-1">
              <Text className="text-lg font-bold text-foreground">{t('Review line items')}</Text>
              <Text className="text-sm text-muted-foreground">{notice}</Text>
              <Text className="text-sm text-muted-foreground">{t('Unit cost updates the purchase cost. New items start with a selling price equal to cost.')}</Text>
            </View>
            {rows.map((row, index) => {
              const matches = matchesFor(row, products ?? []);
              const selected = rowTarget(row, matches);
              const catalogUnit = matches.find(({ id }) => id === selected)?.unit;
              const stockUnit = dozenStockUnit(selected, catalogUnit, row.stockUnit);
              return (
                <View key={row.id} className="p-4 gap-3 rounded-2xl border border-border bg-card">
                  <View className="flex-row items-center justify-between">
                    <Text className="text-sm font-semibold text-foreground">{t('Item {value1}', { value1: index + 1 })}</Text>
                    <Button variant="ghost" size="sm" disabled={!!busy} onPress={() => setRows((current) => current?.filter(({ id }) => id !== row.id))}>{t('Remove')}</Button>
                  </View>
                  <Input label={t('Product name')} accessibilityLabel={t('Product name, item {value1}', { value1: index + 1 })} editable={!busy}
                    maxLength={160} value={row.name} onChangeText={(name) => update(row.id, { name, variantId: undefined, stockUnit: undefined })} />
                  <View className="flex-row gap-2">
                    <Input containerClassName="flex-1" label={row.unit === 'dozen' ? t('Dozens') : t('Quantity')}
                      accessibilityLabel={t('{value1}, item {value2}', { value1: row.unit === 'dozen' ? t('Dozens') : t('Quantity'), value2: index + 1 })}
                      editable={!busy} keyboardType={row.unit === 'dozen' ? 'decimal-pad' : 'number-pad'}
                      value={row.quantity} onChangeText={(quantity) => update(row.id, { quantity })} />
                    <Input containerClassName="flex-1" label={row.unit === 'dozen' ? t('Cost per dozen (₹)') : t('Unit cost (₹)')}
                      accessibilityLabel={t('{value1}, item {value2}', { value1: row.unit === 'dozen' ? t('Cost per dozen (₹)') : t('Unit cost (₹)'), value2: index + 1 })}
                      editable={!busy} keyboardType="decimal-pad" value={row.unitCost} onChangeText={(unitCost) => update(row.id, { unitCost })} />
                  </View>
                  {row.name.trim() && products && (
                    <View className="gap-2">
                      <Text className="text-xs font-medium text-muted-foreground">
                        {matches.length ? t('Stock destination') : t('Will create a new product')}
                      </Text>
                      {matches.length > 0 && (
                        <View className="flex-row flex-wrap gap-2">
                          {matches.map(({ id, name, sku }) => (
                            <Button key={id} size="sm" variant={selected === id ? 'primary' : 'outline'}
                              disabled={!!busy} onPress={() => update(row.id, { variantId: id, stockUnit: undefined })}>
                              {name} · {sku}
                            </Button>
                          ))}
                          <Button size="sm" variant={selected === null ? 'primary' : 'outline'}
                            disabled={!!busy} onPress={() => update(row.id, { variantId: null, stockUnit: undefined })}>{t('New product')}</Button>
                        </View>
                      )}
                    </View>
                  )}
                  {products && row.unit === 'dozen' && selected !== undefined && (
                    dozenStockUnit(selected, catalogUnit) === 'piece' ? (
                      <Text className="text-sm text-muted-foreground">{t('Stock is counted in pieces. Each dozen adds 12 pieces.')}</Text>
                    ) : (
                      <View className="gap-2">
                        <Text className="text-sm text-muted-foreground">{t('How is this variant counted in stock?')}</Text>
                        <View className="flex-row flex-wrap gap-2">
                          <Button size="sm" disabled={!!busy} variant={stockUnit === 'piece' ? 'primary' : 'outline'}
                            onPress={() => update(row.id, { stockUnit: 'piece' })}>{t('By the piece')}</Button>
                          <Button size="sm" disabled={!!busy} variant={stockUnit === 'dozen' ? 'primary' : 'outline'}
                            onPress={() => update(row.id, { stockUnit: 'dozen' })}>{t('By the dozen')}</Button>
                        </View>
                      </View>
                    )
                  )}
                  {products && selected === null && (
                    <Input label={t('GST rate (%)')} accessibilityLabel={t('GST rate, item {value1}', { value1: index + 1 })} editable={!busy}
                      keyboardType="decimal-pad" placeholder={t('Enter 0 if not taxable')} value={row.gstRate}
                      onChangeText={(gstRate) => update(row.id, { gstRate })} />
                  )}
                </View>
              );
            })}
            <Button variant="outline" disabled={!!busy || rows.length >= MAX_SUPPLIER_BILL_ROWS}
              onPress={() => setRows((current) => [...(current ?? []), { id: nanoid(), name: '', quantity: '', unitCost: '', gstRate: '' }])}>{t('Add row')}</Button>
          </>
        )}
      </ScrollView>
      {(rows || error) && (
        <View className="px-4 pt-3 gap-2 bg-card border-t border-border" style={{ paddingBottom: insets.bottom + 12 }}>
          {error && <Text accessibilityLiveRegion="polite" className="text-sm text-destructive">{error}</Text>}
          {rows && (
            <>
              {!online && <Text className="text-sm text-muted-foreground">{t('Connect to the internet to save stock.')}</Text>}
              {online && !products && <Text className="text-sm text-muted-foreground">{catalogError ?? t('Loading your inventory…')}</Text>}
              <Button disabled={!owner || !online || !products || !rows.length || busy === 'scan'} loading={busy === 'save'}
                onPress={() => void save()}>{t('Save to stock')}</Button>
            </>
          )}
        </View>
      )}
    </ScreenWrapper>
  );
}
