import { useState } from 'react';
import { ActivityIndicator, Pressable, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { Screen } from '@/components/ui/screen';
import { Text } from '@/components/ui/text';
import { Icon } from '@/components/ui/icon';
import { Card, GradientCard } from '@/components/ui/card';
import { IconTile } from '@/components/ui/icon-tile';
import { colors, gradients, radius } from '@/theme/tokens';
import { useCart } from '@/providers/cart-provider';
import { useCreateInvoice } from '@/hooks/use-invoices';
import { formatPaise } from '@/lib/format';
import { computeBillTotals } from '@/lib/tax';
import { shortInvoiceNo } from '@/lib/delivery';

export default function BillReview() {
  const insets = useSafeAreaInsets();
  const { items, customer, subtotalPaise, completeSale } = useCart();
  const createInvoice = useCreateInvoice();

  const [discountPct, setDiscountPct] = useState('0');
  const [error, setError] = useState<string | null>(null);

  const pct = Math.min(Math.max(parseFloat(discountPct) || 0, 0), 100);
  // Discount comes off the goods first; GST is then charged per line at that
  // line's rate. The server recomputes all of this — these are for display.
  const totals = computeBillTotals(items, Math.round((subtotalPaise * pct) / 100));
  const { discountPaise, taxPaise, totalPaise } = totals;
  const customerName = customer?.name ?? 'Walk-in';

  async function generate() {
    if (items.length === 0 || createInvoice.isPending) return;
    setError(null);
    try {
      const invoiceId = await createInvoice.mutateAsync({
        customerId: customer?.id ?? null,
        customerName,
        status: 'paid',
        discountPaise,
        items: items.map((i) => ({
          product_id: i.product_id,
          variant_id: i.variant_id,
          name: i.name,
          variant: i.variant,
          qty: i.qty,
          unit_price_paise: i.unit_price_paise,
          gst_rate: i.gst_rate,
        })),
      });
      // Snapshot the sale so bill-success can render + deliver it after the cart clears.
      completeSale({
        invoiceId,
        invoiceNo: shortInvoiceNo(invoiceId),
        customerName,
        customerPhone: customer?.phone ?? null,
        items: items.map((i) => ({ name: i.name, variant: i.variant, qty: i.qty, unit_price_paise: i.unit_price_paise })),
        subtotalPaise,
        discountPaise,
        taxPaise,
        totalPaise,
        createdAt: new Date().toISOString(),
      });
      router.replace('/bill-success');
    } catch (e) {
      setError((e as Error).message ?? 'Could not generate invoice');
    }
  }

  return (
    <View style={{ flex: 1, backgroundColor: colors.pageBg }}>
      <View style={{ backgroundColor: colors.card, paddingTop: insets.top + 8, paddingBottom: 12, paddingHorizontal: 16, borderBottomWidth: 1, borderBottomColor: colors.border, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <Pressable onPress={() => router.back()} hitSlop={8} style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: colors.tintSlate, alignItems: 'center', justifyContent: 'center' }}>
          <Icon name="chevron-left" size={22} color={colors.textPrimary} />
        </Pressable>
        <Text variant="h1">Review Invoice</Text>
      </View>

      <Screen scroll contentStyle={{ padding: 16, gap: 20, paddingTop: 16, paddingBottom: insets.bottom + 110 }}>
        <Card elevated style={{ gap: 14 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <View style={{ width: 48, height: 48, borderRadius: 24, backgroundColor: colors.tintTeal, alignItems: 'center', justifyContent: 'center' }}>
              <Text variant="h2" color={colors.teal}>
                {customerName.charAt(0).toUpperCase()}
              </Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text variant="bodyStrong">{customerName}</Text>
              <Text variant="caption">{customer?.phone || 'No phone'}</Text>
            </View>
          </View>

          {items.map((item) => (
            <View key={item.key} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 14 }}>
              {item.image_uri ? (
                <Image source={{ uri: item.image_uri }} style={{ width: 36, height: 36, borderRadius: radius.sm }} contentFit="cover" />
              ) : (
                <IconTile icon="shopping-bag" bg={colors.tintOrange} tint={colors.orange} size={36} iconSize={18} />
              )}
              <View style={{ flex: 1 }}>
                <Text variant="bodyStrong">
                  {item.name}
                  {item.variant ? ` · ${item.variant}` : ''}
                </Text>
                <Text variant="caption">× {item.qty}</Text>
              </View>
              <Text variant="amount">{formatPaise(item.qty * item.unit_price_paise)}</Text>
            </View>
          ))}

          <View style={{ gap: 10, borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 14 }}>
            <Row label="Subtotal" value={formatPaise(subtotalPaise)} />
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
              <Text variant="body">Discount</Text>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: colors.tintSlate, borderRadius: radius.sm, paddingHorizontal: 12, height: 34 }}>
                <TextInput
                  value={discountPct}
                  onChangeText={(t) => setDiscountPct(t.replace(/[^0-9.]/g, ''))}
                  keyboardType="numeric"
                  style={{ minWidth: 28, textAlign: 'right', fontFamily: 'PlusJakartaSans_600SemiBold', fontSize: 15, color: colors.textPrimary }}
                />
                <Text variant="caption">%</Text>
              </View>
            </View>
            {discountPaise > 0 ? <Row label="You save" value={`- ${formatPaise(discountPaise)}`} /> : null}
            {totals.byRate.map((r) => (
              <Row key={r.rate} label={`GST ${r.rate}%`} value={`+ ${formatPaise(r.taxPaise)}`} />
            ))}
          </View>

          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 14 }}>
            <Text variant="h2">Total</Text>
            <Text variant="h2" color={colors.teal}>
              {formatPaise(totalPaise)}
            </Text>
          </View>
        </Card>

        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 4 }}>
          <Icon name="send" size={15} color={colors.textTertiary} />
          <Text variant="caption" color={colors.textTertiary} style={{ flex: 1 }}>
            You&apos;ll send this on WhatsApp, SMS or as a PDF after generating.
          </Text>
        </View>

        {error ? (
          <Text variant="caption" color={colors.alertText}>
            {error}
          </Text>
        ) : null}
      </Screen>

      <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, padding: 16, paddingBottom: insets.bottom + 12, backgroundColor: colors.card, borderTopWidth: 1, borderTopColor: colors.border }}>
        <Pressable onPress={generate} disabled={items.length === 0 || createInvoice.isPending} style={{ opacity: items.length === 0 ? 0.5 : 1 }}>
          <GradientCard colors={gradients.revenue} style={{ height: 52, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center' }}>
            {createInvoice.isPending ? (
              <ActivityIndicator color={colors.white} />
            ) : (
              <Text variant="bodyStrong" color={colors.white} style={{ fontSize: 16 }}>
                Generate Invoice · {formatPaise(totalPaise)}
              </Text>
            )}
          </GradientCard>
        </Pressable>
      </View>
    </View>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
      <Text variant="body">{label}</Text>
      <Text variant="amount">{value}</Text>
    </View>
  );
}
