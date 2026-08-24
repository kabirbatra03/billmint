import { useState } from 'react';
import { useRouter } from 'expo-router';
import { View, Text, Pressable, TextInput } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ScreenWrapper } from '@/components/ui/ScreenWrapper';
import { Header } from '@/components/ui/Header';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Check, WhatsApp, Mail, Message } from '@/components/ui/icons';
import { colors } from '@/constants/colors';
import { useCartStore } from '@/store/cartStore';
import { customers, formatCurrency } from '@/constants/mockData';

const sendOptions = [
  { key: 'whatsapp' as const, label: 'WhatsApp', icon: WhatsApp, color: '#16a34a', bgColor: '#f0fdf4' },
  { key: 'email' as const, label: 'Email', icon: Mail, color: '#0d9488', bgColor: '#f0fdfa' },
  { key: 'sms' as const, label: 'SMS', icon: Message, color: '#d97706', bgColor: '#fffbeb' },
];

export default function InvoiceReviewScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { items, customerId, discountPercent, setDiscount, sendVia, setSendVia, subtotal, total } = useCartStore();

  const customer = customers.find((c) => c.id === customerId) ?? null;
  const [discountInput, setDiscountInput] = useState(discountPercent > 0 ? String(discountPercent) : '');
  const [generating, setGenerating] = useState(false);

  const invoiceNumber = `INV-${Date.now().toString().slice(-6)}`;

  function handleDiscountChange(value: string) {
    setDiscountInput(value);
    const num = Number(value);
    if (!Number.isNaN(num) && num >= 0 && num <= 100) {
      setDiscount(num);
    }
  }

  async function handleGenerate() {
    setGenerating(true);
    try {
      const res = await fetch('/api/invoices', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          customerId: customer?.id ?? 'walk-in',
          items,
          subtotal: subtotal(),
          taxRate: 0,
          taxAmount: 0,
          total: total(),
          discountPercent,
          sendVia,
        }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? 'Failed to create invoice');

      router.push({
        pathname: '/invoice/success',
        params: { invoiceNumber: data.invoiceNumber, total: String(total()), customerName: customer?.name ?? 'Customer' },
      });
    } catch (err: any) {
      alert(err?.message ?? 'Invoice creation failed');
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
                {customer?.name ? customer.name.charAt(0).toUpperCase() : 'W'}
              </Text>
            </View>
            <View className="flex-1">
              <Text className="text-foreground font-bold text-base">
                {customer?.name ?? 'Walk-in customer'}
              </Text>
              <Text className="text-muted-foreground text-sm">
                {customer?.phone ?? 'No phone'}
              </Text>
            </View>
            <Text className="text-muted-foreground text-xs font-medium">{invoiceNumber}</Text>
          </View>

          <View className="h-px bg-border" />

          {/* Items */}
          <View className="gap-3">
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
                {formatCurrency(subtotal())}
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

            <View className="flex-row justify-between items-center pt-2 border-t border-border">
              <Text className="text-foreground font-bold text-base">Total</Text>
              <Text className="text-primary font-bold text-xl">{formatCurrency(total())}</Text>
            </View>
          </View>
        </Card>

        {/* Send options */}
        <View className="gap-3">
          <Text className="text-xs font-semibold text-muted-foreground uppercase tracking-[0.6px]">
            Send invoice via
          </Text>
          <View className="flex-row gap-3">
            {sendOptions.map((option) => {
              const active = sendVia === option.key;
              const Icon = option.icon;
              return (
                <Pressable
                  key={option.key}
                  onPress={() => setSendVia(option.key)}
                  className={`flex-1 items-center rounded-2xl border py-4 gap-2 active:opacity-90 ${
                    active ? 'border-2' : 'border-border bg-card'
                  }`}
                  style={
                    active
                      ? { borderColor: option.color, backgroundColor: option.bgColor }
                      : undefined
                  }
                >
                  <Icon size={20} color={active ? option.color : colors.light.mutedForeground} />
                  <Text
                    className="text-xs font-semibold"
                    style={{ color: active ? option.color : colors.light.mutedForeground }}
                  >
                    {option.label}
                  </Text>
                  {active && (
                    <View
                      className="w-4 h-4 rounded-full items-center justify-center"
                      style={{ backgroundColor: option.color }}
                    >
                      <Check size={10} color="#fff" />
                    </View>
                  )}
                </Pressable>
              );
            })}
          </View>
        </View>
      </View>

      <View
        className="absolute bottom-0 left-0 right-0 px-4 pt-4 pb-6 border-t border-border bg-card"
        style={{ paddingBottom: insets.bottom + 16 }}
      >
        <Button onPress={handleGenerate} loading={generating} variant="success" size="lg" className="w-full">
          Generate & Send · {formatCurrency(total())}
        </Button>
      </View>
    </ScreenWrapper>
  );
}
