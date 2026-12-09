import { useRef, useState } from 'react';
import { useRouter } from 'expo-router';
import { Modal, Pressable, ScrollView, View, Text, TextInput } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ScreenWrapper } from '@/components/ui/ScreenWrapper';
import { Header } from '@/components/ui/Header';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { colors } from '@/constants/colors';
import { useCartStore } from '@/store/cartStore';
import { formatCurrency } from '@/constants/catalog';
import { useBillingSession } from '@/lib/billing-session';
import { gstStateName, gstStates, invoiceGstRows } from '@/lib/gst';
import { useCustomers, useShopTaxProfile } from '@/lib/merchant-data';
import { invoiceTotals, roundMoney } from '@/lib/money';
import { nanoid } from '@/lib/nanoid';
import { saveLocalBill } from '@/lib/offline-billing';
import { makePendingBill } from '@/lib/offline-billing-model';
import { parsePaymentAmount } from '@/lib/udhaar';
import { useLanguage } from '@/components/providers/LanguageProvider';

const paymentOptions = [
  ['paid', 'Paid'],
  ['credit', 'Credit/Udhaar'],
  ['partial', 'Partial'],
] as const;

export default function InvoiceReviewScreen() {
  const { t } = useLanguage();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { items, customerId, discountPercent, setDiscount, clearCart } = useCartStore();
  const { owner } = useBillingSession();
  const { subtotal, taxAmount, total } = invoiceTotals(items, discountPercent);

  const { data: customers, loading: loadingCustomers, error: customerError } = useCustomers();
  const customer = customers?.find((c) => c.id === customerId);
  const customerName = customerId ? customer?.name ?? t('Selected customer') : t('Walk-in customer');
  const [discountInput, setDiscountInput] = useState(discountPercent > 0 ? String(discountPercent) : '');
  const [generating, setGenerating] = useState(false);
  const saving = useRef(false);
  const { data: shop } = useShopTaxProfile();
  const [placeOfSupply, setPlaceOfSupply] = useState<string>();
  const [choosingSupply, setChoosingSupply] = useState(false);
  const [paymentMode, setPaymentMode] = useState<(typeof paymentOptions)[number][0]>('paid');
  const [paymentInput, setPaymentInput] = useState('');
  const supplyCode = placeOfSupply ?? shop?.stateCode ?? null;
  const supplyName = gstStateName(supplyCode ?? '');
  const gstRows = invoiceGstRows({
    shopGstin: shop?.gstin ?? null,
    shopStateCode: shop?.stateCode ?? null,
    placeOfSupply: supplyCode,
    taxAmount,
  });

  const [error, setError] = useState<string>();
  const validDiscount = Number.isFinite(Number(discountInput)) && Number(discountInput) >= 0 && Number(discountInput) <= 100;
  const paidAmount = paymentMode === 'paid' ? total : paymentMode === 'credit' ? 0 : parsePaymentAmount(paymentInput);
  const paymentError = paymentMode !== 'paid' && !customer ? t('Go back and choose a customer for an udhaar bill.')
    : paymentMode === 'credit' && total <= 0 ? t('The invoice total must be greater than zero for udhaar.')
    : paymentMode === 'partial' && (paidAmount === undefined || paidAmount <= 0 || paidAmount >= total)
      ? t('Enter a payment greater than zero and less than the invoice total.') : undefined;

  function handleDiscountChange(value: string) {
    setDiscountInput(value);
    const num = Number(value);
    if (!Number.isNaN(num) && num >= 0 && num <= 100) {
      setDiscount(num);
    }
  }

  async function handleGenerate() {
    if (saving.current || !owner || !items.length || !validDiscount || paymentError || (customerId && !customer)) return;
    saving.current = true;
    setGenerating(true);
    setError(undefined);
    try {
      const id = `local-${nanoid(24)}`;
      const bill = makePendingBill(id, new Date().toISOString(), items, customer ?? null, discountPercent,
        placeOfSupply, shop, paymentMode === 'paid' ? undefined : paidAmount);
      await saveLocalBill(owner, bill);
      clearCart();
      router.replace({ pathname: '/invoice/success', params: { id } });
    } catch (error) {
      setError(error instanceof Error ? error.message : t('Could not save invoice.'));
    } finally {
      saving.current = false;
      setGenerating(false);
    }
  }

  return (
    <ScreenWrapper className="bg-background" contentClassName="pb-36">
      <Header title={t('Review Invoice')} />

      <View className="px-4 pt-4 gap-4">
        {/* Customer & Invoice Card */}
        <Card className="gap-4">
          <View className="flex-row items-center gap-3">
            <View className="w-12 h-12 rounded-full bg-primary-light items-center justify-center">
              <Text className="text-primary text-lg font-bold">
                {customerName.charAt(0).toUpperCase()}
              </Text>
            </View>
            <View className="flex-1">
              <Text className="text-foreground font-bold text-base">
                {customerName}
              </Text>
              <Text className="text-muted-foreground text-sm">
                {customerId && !customer
                  ? customerError ?? (loadingCustomers ? t('Loading customer…') : t('Customer not found. Choose again.'))
                  : customer?.phone ?? t('No phone')}
              </Text>
            </View>
          </View>

          <View className="h-px bg-border" />

          <View className="gap-2">
            <Text className="text-sm font-medium text-foreground">{t('Place of supply')}</Text>
            <Button variant="outline" onPress={() => setChoosingSupply(true)}>
              {supplyName ?? t('Choose state (optional)')}
            </Button>
          </View>

          <View className="h-px bg-border" />

          {/* Items */}
          <View className="gap-3">
            {!items.length && <Text className="text-muted-foreground">{t('No items in this invoice.')}</Text>}
            {items.map((item) => (
              <View key={item.id} className="flex-row items-center gap-3">
                <Text className="text-2xl">{item.image ?? '📦'}</Text>
                <View className="flex-1">
                  <Text className="text-foreground font-medium text-sm" numberOfLines={1}>
                    {item.name}
                    {item.size ? ` · ${item.size}` : ''}
                  </Text>
                  <Text className="text-muted-foreground text-xs">× {item.quantity}</Text>
                </View>
                <Text className="text-foreground font-semibold text-sm">
                  {formatCurrency(item.total)}
                </Text>
              </View>
            ))}
          </View>

          <View className="h-px bg-border" />

          {/* Totals */}
          <View className="gap-2">
            <View className="flex-row justify-between items-center">
              <Text className="text-muted-foreground text-sm">{t('Subtotal')}</Text>
              <Text className="text-foreground font-semibold text-sm">
                {formatCurrency(subtotal)}
              </Text>
            </View>

            <View className="flex-row justify-between items-center">
              <Text className="text-muted-foreground text-sm">{t('Discount')}</Text>
              <View className="flex-row items-center gap-1 bg-muted rounded-2xl px-2 py-1">
                <TextInput
                  className="w-8 text-foreground text-xs font-semibold text-center"
                  placeholder="0"
                  placeholderTextColor={colors.light.mutedForeground}
                  keyboardType="numeric"
                  value={discountInput}
                  onChangeText={handleDiscountChange}
                  maxLength={3}
                />
                <Text className="text-muted-foreground text-xs">%</Text>
              </View>
            </View>

            {gstRows.map(([label, amount]) => (
              <View key={label} className="flex-row justify-between items-center">
                <Text className="text-muted-foreground text-sm">{label}</Text>
                <Text className="text-foreground font-semibold text-sm">{formatCurrency(amount)}</Text>
              </View>
            ))}

            <View className="flex-row justify-between items-center pt-2 border-t border-border">
              <Text className="text-foreground font-bold text-base">{t('Total')}</Text>
              <Text className="text-primary font-bold text-xl">{formatCurrency(total)}</Text>
            </View>
          </View>
        </Card>

        <Card className="gap-3">
          <Text className="font-bold text-foreground">{t('Payment')}</Text>
          <View className="flex-row gap-2">
            {paymentOptions.map(([mode, label]) => (
              <Pressable key={mode} accessibilityRole="button" accessibilityState={{ selected: paymentMode === mode }}
                onPress={() => setPaymentMode(mode)}
                className={`flex-1 items-center justify-center rounded-xl border px-1 py-3 ${paymentMode === mode ? 'border-primary bg-primary-light' : 'border-border'}`}>
                <Text className="text-center text-sm font-semibold text-foreground">{t(label)}</Text>
              </Pressable>
            ))}
          </View>
          {paymentMode === 'partial' && (
            <Input label={t('Amount received (₹)')} accessibilityLabel={t('Amount received')} placeholder="0.00"
              keyboardType="decimal-pad" value={paymentInput} onChangeText={setPaymentInput} />
          )}
          {paymentError
            ? <Text className="text-sm text-destructive">{paymentError}</Text>
            : paidAmount !== undefined && paymentMode !== 'paid' && (
              <Text className="font-semibold text-foreground">{t('Balance due · {amount}', { amount: formatCurrency(roundMoney(total - paidAmount)) })}</Text>
            )}
        </Card>

        {!validDiscount && <Text className="text-destructive text-sm">{t('Enter a discount between 0 and 100.')}</Text>}
        {error && <Text className="text-destructive text-sm">{error}</Text>}
      </View>

      <Modal visible={choosingSupply} onRequestClose={() => setChoosingSupply(false)}>
        <View className="flex-1 bg-background px-4 gap-3" style={{ paddingTop: insets.top + 16, paddingBottom: insets.bottom + 16 }}>
          <Text accessibilityRole="header" className="text-xl font-bold text-foreground">{t('Place of supply')}</Text>
          <ScrollView>
            {[[undefined, 'Use shop state (if set)'] as const, ...gstStates].map(([code, name]) => (
              <Pressable key={code ?? 'default'} accessibilityRole="button"
                accessibilityState={{ selected: placeOfSupply === code }}
                onPress={() => { setPlaceOfSupply(code); setChoosingSupply(false); }}
                className="border-b border-border py-3">
                <Text className="text-base text-foreground">{name}{code ? ` (${code})` : ''}</Text>
              </Pressable>
            ))}
          </ScrollView>
          <Button variant="outline" onPress={() => setChoosingSupply(false)}>{t('Cancel')}</Button>
        </View>
      </Modal>

      <View
        className="absolute bottom-0 left-0 right-0 px-4 pt-4 pb-6 border-t border-border bg-card"
        style={{ paddingBottom: insets.bottom + 16 }}
      >
        <Button onPress={handleGenerate} disabled={!items.length || !validDiscount || Boolean(paymentError || (customerId && !customer))} loading={generating} variant="success" size="lg" className="w-full">{t('Save Invoice · {amount}', { amount: formatCurrency(total) })}</Button>
      </View>
    </ScreenWrapper>
  );
}
