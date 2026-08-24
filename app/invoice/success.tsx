import { View, Text, Pressable } from 'react-native';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ScreenWrapper } from '@/components/ui/ScreenWrapper';
import { Button } from '@/components/ui/Button';
import { Check, WhatsApp, Mail, Message, Copy } from '@/components/ui/icons';
import { colors } from '@/constants/colors';
import { useCartStore } from '@/store/cartStore';
import { customers, formatCurrency } from '@/constants/mockData';

const shareOptions = [
  { label: 'WhatsApp', icon: WhatsApp, color: '#16a34a' },
  { label: 'Email', icon: Mail, color: '#0d9488' },
  { label: 'SMS', icon: Message, color: '#d97706' },
  { label: 'Copy', icon: Copy, color: '#64748b' },
];

export default function InvoiceSuccessScreen() {
  const router = useRouter();
  const params = useLocalSearchParams();
  const insets = useSafeAreaInsets();
  const { total, customerId, clearCart } = useCartStore();

  const customer = customers.find((c) => c.id === customerId);
  const invoiceNumber = (params.invoiceNumber as string) ?? `INV-${Date.now().toString().slice(-6)}`;
  const invoiceTotal = Number(params.total ?? total());
  const customerName = (params.customerName as string) ?? customer?.name ?? 'Customer';
  const date = new Date().toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });

  function handleNewInvoice() {
    clearCart();
    router.replace('/scan');
  }

  function handleBackHome() {
    clearCart();
    router.replace('/(tabs)');
  }

  return (
    <ScreenWrapper scroll={false} className="bg-background">
      <View className="flex-1 items-center justify-center px-6">
        <View className="w-24 h-24 rounded-full bg-primary items-center justify-center mb-6">
          <Check size={40} color="#fff" />
        </View>

        <Text className="text-2xl font-bold text-foreground mb-2">Invoice Sent!</Text>
        <Text className="text-muted-foreground text-center text-base mb-1">
          {customerName} <Text className="text-muted-foreground">will receive it shortly</Text>
        </Text>

        <Text className="text-primary text-3xl font-bold my-4">{formatCurrency(invoiceTotal)}</Text>

        <Text className="text-muted-foreground text-xs mb-8">
          {invoiceNumber} · {date}
        </Text>

        <View className="flex-row gap-3 w-full mb-8">
          {shareOptions.map((option) => {
            const Icon = option.icon;
            return (
              <Pressable
                key={option.label}
                className="flex-1 items-center py-3 rounded-2xl bg-card border border-border active:opacity-80"
              >
                <Icon size={22} color={option.color} />
                <Text className="text-xs text-muted-foreground mt-2">{option.label}</Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      <View
        className="px-4 pt-4 pb-6 gap-3 border-t border-border bg-card"
        style={{ paddingBottom: insets.bottom + 16 }}
      >
        <Button variant="outline" onPress={handleNewInvoice} className="w-full">
          New Invoice
        </Button>
        <Button variant="success" onPress={handleBackHome} className="w-full" size="lg">
          Back to Home
        </Button>
      </View>
    </ScreenWrapper>
  );
}
