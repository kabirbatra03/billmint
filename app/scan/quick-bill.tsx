import { useState } from 'react';
import { useRouter } from 'expo-router';
import { View, Text, Pressable, ScrollView } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ScreenWrapper } from '@/components/ui/ScreenWrapper';
import { Header } from '@/components/ui/Header';
import { Input } from '@/components/ui/Input';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { useCartStore } from '@/store/cartStore';
import { formatCurrency } from '@/constants/catalog';
import { invoiceTotals, roundMoney } from '@/lib/money';
import { useLanguage } from '@/components/providers/LanguageProvider';

const quickFills = [
  { label: 'Tailoring', price: 500 },
  { label: 'Alteration', price: 150 },
  { label: 'Packaging', price: 50 },
] as const;

const gstRates = [0, 5, 12, 18, 28];

export default function QuickBillScreen() {
  const { t } = useLanguage();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const addItem = useCartStore((s) => s.addItem);

  const [itemName, setItemName] = useState('');
  const [description, setDescription] = useState('');
  const [unitPrice, setUnitPrice] = useState('');
  const [quantity, setQuantity] = useState(1);
  const [gstRate, setGstRate] = useState(0);

  const priceNum = Number(unitPrice);
  const roundedPrice = roundMoney(priceNum);
  const validPrice = Number.isFinite(priceNum) && priceNum > 0 &&
    Number.isSafeInteger(Math.round(roundedPrice * quantity * 100));
  const { subtotal, taxAmount, total } = invoiceTotals(
    [{ total: validPrice ? roundMoney(roundedPrice * quantity) : 0, taxRate: gstRate }],
    0,
  );

  function applyQuickFill(label: string, price: number) {
    setItemName(label);
    setUnitPrice(String(price));
  }

  function handleAddToCart() {
    if (!itemName.trim() || !validPrice) return;

    addItem({
      name: itemName.trim(),
      description: description.trim(),
      quantity,
      unitPrice: priceNum,
      taxRate: gstRate,
      image: '📝',
    });

    router.push('/(tabs)/cart');
  }

  return (
    <ScreenWrapper scroll={false} className="bg-background">
      <Header
        title={t('Instant Bill')}
        right={<Badge variant="warning">{t('Not in inventory')}</Badge>}
      />

      <ScrollView
        className="flex-1 px-4 pt-4"
        contentContainerClassName="pb-28"
        showsVerticalScrollIndicator={false}
      >
        <View className="bg-warning-light border border-warning/20 rounded-2xl p-4 mb-5">
          <Text className="text-foreground font-semibold mb-1">{t('When to use this')}</Text>
          <Text className="text-muted-foreground text-sm">{t('Bill a one-off item that is not tracked in inventory. No stock will be deducted.')}</Text>
        </View>

        <View className="mb-5">
          <Text className="text-sm font-semibold text-muted-foreground uppercase tracking-wider mb-3">{t('Quick fill')}</Text>
          <View className="flex-row flex-wrap gap-2">
            {quickFills.map((fill) => (
              <Pressable
                key={fill.label}
                onPress={() => applyQuickFill(t(fill.label), fill.price)}
                className="px-4 py-2 rounded-full border border-border bg-card active:opacity-80"
              >
                <Text className="text-foreground text-sm font-medium">
                  {t(fill.label)} {formatCurrency(fill.price)}
                </Text>
              </Pressable>
            ))}
          </View>
        </View>

        <View className="gap-4 mb-5">
          <Input
            label={t('Item Name')}
            placeholder={t('e.g. Tailoring')}
            value={itemName}
            onChangeText={setItemName}
          />
          <Input
            label={t('Description (optional)')}
            placeholder={t('Add details...')}
            value={description}
            onChangeText={setDescription}
          />
          <Input
            label={t('Unit Price (₹)')}
            placeholder="0"
            keyboardType="numeric"
            value={unitPrice}
            onChangeText={setUnitPrice}
          />
        </View>

        <View className="mb-5">
          <Text className="text-sm font-semibold text-muted-foreground uppercase tracking-wider mb-3">{t('Quantity')}</Text>
          <View className="flex-row items-center gap-4">
            <Pressable
              onPress={() => setQuantity((q) => Math.max(1, q - 1))}
              className="w-11 h-11 rounded-full bg-card border border-border items-center justify-center active:opacity-80"
            >
              <Text className="text-xl text-foreground font-semibold">−</Text>
            </Pressable>
            <Text className="text-xl font-bold text-foreground w-10 text-center">{quantity}</Text>
            <Pressable
              onPress={() => setQuantity((q) => q + 1)}
              className="w-11 h-11 rounded-full bg-card border border-border items-center justify-center active:opacity-80"
            >
              <Text className="text-xl text-foreground font-semibold">+</Text>
            </Pressable>
          </View>
        </View>

        <View className="mb-6">
          <Text className="text-sm font-semibold text-muted-foreground uppercase tracking-wider mb-3">{t('GST Rate')}</Text>
          <View className="flex-row flex-wrap gap-2">
            {gstRates.map((rate) => {
              const active = gstRate === rate;
              return (
                <Pressable
                  key={rate}
                  onPress={() => setGstRate(rate)}
                  className={`px-4 py-2 rounded-full border ${
                    active ? 'bg-primary border-primary' : 'bg-card border-border'
                  }`}
                >
                  <Text className={`text-sm font-semibold ${active ? 'text-primary-foreground' : 'text-foreground'}`}>
                    {rate}%
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        {total > 0 && (
          <View className="bg-card border border-border rounded-2xl p-4 mb-6">
            <View className="flex-row justify-between mb-1">
              <Text className="text-muted-foreground">{t('Subtotal')}</Text>
              <Text className="text-foreground font-medium">{formatCurrency(subtotal)}</Text>
            </View>
            <View className="flex-row justify-between mb-1">
              <Text className="text-muted-foreground">{t('GST ({gstRate}%)', { gstRate })}</Text>
              <Text className="text-foreground font-medium">{formatCurrency(taxAmount)}</Text>
            </View>
            <View className="flex-row justify-between mt-2 pt-2 border-t border-border">
              <Text className="text-foreground font-semibold">{t('Total')}</Text>
              <Text className="text-foreground font-bold">{formatCurrency(total)}</Text>
            </View>
          </View>
        )}
      </ScrollView>

      <View
        className="px-4 pt-4 pb-6 border-t border-border bg-card"
        style={{ paddingBottom: insets.bottom + 16 }}
      >
        <Button
          onPress={handleAddToCart}
          disabled={!itemName.trim() || !validPrice}
          className="bg-success"
          textClassName="text-lg"
        >
          + Add to Cart {total > 0 ? `• ${formatCurrency(total)}` : ''}
        </Button>
      </View>
    </ScreenWrapper>
  );
}
