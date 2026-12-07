import { useState } from 'react';
import { useRouter } from 'expo-router';
import { Modal, Pressable, ScrollView, View, Text, TextInput } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ScreenWrapper } from '@/components/ui/ScreenWrapper';
import { Header } from '@/components/ui/Header';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { colors } from '@/constants/colors';
import { useCartStore } from '@/store/cartStore';
import { formatCurrency } from '@/constants/catalog';
import { api } from '@/lib/api';
import { gstStateName, gstStates } from '@/lib/gst';
import { useCustomers, useShopTaxProfile } from '@/lib/merchant-data';
import { invoiceTotals } from '@/lib/money';

export default function InvoiceReviewScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { items, customerId, discountPercent, setDiscount, clearCart } = useCartStore();
  const { subtotal, taxAmount, total } = invoiceTotals(items, discountPercent);

  const { data: customers, loading: loadingCustomers, error: customerError } = useCustomers();
  const customer = customers?.find((c) => c.id === customerId);
  const customerName = customerId ? customer?.name ?? 'Selected customer' : 'Walk-in customer';
  const [discountInput, setDiscountInput] = useState(discountPercent > 0 ? String(discountPercent) : '');
  const [generating, setGenerating] = useState(false);
  const { data: shop } = useShopTaxProfile();
  const [placeOfSupply, setPlaceOfSupply] = useState<string>();
  const [choosingSupply, setChoosingSupply] = useState(false);
  const supplyName = gstStateName(placeOfSupply ?? shop?.stateCode ?? '');

  const [error, setError] = useState<string>();
  const validDiscount = Number.isFinite(Number(discountInput)) && Number(discountInput) >= 0 && Number(discountInput) <= 100;

  function handleDiscountChange(value: string) {
    setDiscountInput(value);
    const num = Number(value);
    if (!Number.isNaN(num) && num >= 0 && num <= 100) {
      setDiscount(num);
    }
  }

  async function handleGenerate() {
    if (generating || !items.length || !validDiscount || (customerId && !customer)) return;
    setGenerating(true);
    setError(undefined);
    try {
      const { id } = await api<{ id: string; invoiceNumber: string }>('/api/invoices', {
        method: 'POST',
        body: JSON.stringify({
          customerId,
          items: items.map((item) => item.productId !== undefined
            ? { productId: item.productId, productVariantId: item.productVariantId, quantity: item.quantity }
            : {
                description: item.description ? `${item.name} — ${item.description}` : item.name,
                unitPrice: item.unitPrice,
                quantity: item.quantity,
                taxRate: item.taxRate,
              }),
          discountPercent,
          placeOfSupply,
        }),
      });
      clearCart();
      router.replace({ pathname: '/invoice/success', params: { id } });
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Could not save invoice.');
    } finally {
      setGenerating(false);
    }
  }

  return (
    <ScreenWrapper className="bg-background" contentClassName="pb-36">
      <Header title="Review Invoice" />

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
                  ? customerError ?? (loadingCustomers ? 'Loading customer…' : 'Customer not found. Choose again.')
                  : customer?.phone ?? 'No phone'}
              </Text>
            </View>
          </View>

          <View className="h-px bg-border" />

          <View className="gap-2">
            <Text className="text-sm font-medium text-foreground">Place of supply</Text>
            <Button variant="outline" onPress={() => setChoosingSupply(true)}>
              {supplyName ?? 'Choose state (optional)'}
            </Button>
          </View>

          <View className="h-px bg-border" />

          {/* Items */}
          <View className="gap-3">
            {!items.length && <Text className="text-muted-foreground">No items in this invoice.</Text>}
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
              <Text className="text-muted-foreground text-sm">Subtotal</Text>
              <Text className="text-foreground font-semibold text-sm">
                {formatCurrency(subtotal)}
              </Text>
            </View>

            <View className="flex-row justify-between items-center">
              <Text className="text-muted-foreground text-sm">Discount</Text>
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

            <View className="flex-row justify-between items-center">
              <Text className="text-muted-foreground text-sm">GST</Text>
              <Text className="text-foreground font-semibold text-sm">{formatCurrency(taxAmount)}</Text>
            </View>

            <View className="flex-row justify-between items-center pt-2 border-t border-border">
              <Text className="text-foreground font-bold text-base">Total</Text>
              <Text className="text-primary font-bold text-xl">{formatCurrency(total)}</Text>
            </View>
          </View>
        </Card>

        {!validDiscount && <Text className="text-destructive text-sm">Enter a discount between 0 and 100.</Text>}
        {error && <Text className="text-destructive text-sm">{error}</Text>}
      </View>

      <Modal visible={choosingSupply} onRequestClose={() => setChoosingSupply(false)}>
        <View className="flex-1 bg-background px-4 gap-3" style={{ paddingTop: insets.top + 16, paddingBottom: insets.bottom + 16 }}>
          <Text accessibilityRole="header" className="text-xl font-bold text-foreground">Place of supply</Text>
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
          <Button variant="outline" onPress={() => setChoosingSupply(false)}>Cancel</Button>
        </View>
      </Modal>

      <View
        className="absolute bottom-0 left-0 right-0 px-4 pt-4 pb-6 border-t border-border bg-card"
        style={{ paddingBottom: insets.bottom + 16 }}
      >
        <Button onPress={handleGenerate} disabled={!items.length || !validDiscount || Boolean(customerId && !customer)} loading={generating} variant="success" size="lg" className="w-full">
          Save Invoice · {formatCurrency(total)}
        </Button>
      </View>
    </ScreenWrapper>
  );
}
