import { useState } from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { router, useLocalSearchParams } from 'expo-router';
import { Screen } from '@/components/ui/screen';
import { Text } from '@/components/ui/text';
import { Icon } from '@/components/ui/icon';
import { Card, GradientCard } from '@/components/ui/card';
import { colors, gradients, radius } from '@/theme/tokens';
import { useInvoice } from '@/hooks/use-invoices';
import { useProfile } from '@/hooks/use-profile';
import { formatPaise } from '@/lib/format';
import {
  formatSaleDate,
  shortInvoiceNo,
  sendWhatsApp,
  sendSMS,
  copyInvoice,
  shareInvoicePdf,
  type Sale,
} from '@/lib/delivery';

export default function InvoiceDetailScreen() {
  const insets = useSafeAreaInsets();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data: invoice, isLoading, isError } = useInvoice(id);
  const { data: profile } = useProfile();
  const shopName = profile?.shop_name || 'Your Shop';

  const [busy, setBusy] = useState<string | null>(null);
  const [status, setStatus] = useState<{ text: string; error?: boolean } | null>(null);

  const header = (
    <View style={{ backgroundColor: colors.card, paddingTop: insets.top + 8, paddingBottom: 12, paddingHorizontal: 16, borderBottomWidth: 1, borderBottomColor: colors.border, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
      <Pressable onPress={() => router.back()} hitSlop={8} style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: colors.tintSlate, alignItems: 'center', justifyContent: 'center' }}>
        <Icon name="chevron-left" size={22} color={colors.textPrimary} />
      </Pressable>
      <Text variant="h1" style={{ flex: 1 }}>Invoice</Text>
      {invoice ? (
        <Text variant="captionStrong" color={colors.textTertiary}>{shortInvoiceNo(invoice.id)}</Text>
      ) : null}
    </View>
  );

  if (isLoading) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.pageBg }}>
        {header}
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
          <ActivityIndicator color={colors.teal} />
        </View>
      </View>
    );
  }

  if (isError || !invoice) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.pageBg }}>
        {header}
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 10, padding: 32 }}>
          <Icon name="alert-triangle" size={36} color={colors.textTertiary} />
          <Text variant="bodyStrong">Invoice not found</Text>
          <Pressable onPress={() => router.back()} style={{ marginTop: 4, backgroundColor: colors.teal, borderRadius: radius.pill, paddingHorizontal: 18, paddingVertical: 10 }}>
            <Text variant="captionStrong" color={colors.white}>Go back</Text>
          </Pressable>
        </View>
      </View>
    );
  }

  const customerName = invoice.customer_name || 'Walk-in';
  const sale: Sale = {
    invoiceId: invoice.id,
    invoiceNo: shortInvoiceNo(invoice.id),
    customerName,
    customerPhone: invoice.customer_phone,
    items: invoice.items.map((it) => ({ name: it.name, variant: it.variant, qty: it.qty, unit_price_paise: it.unit_price_paise })),
    subtotalPaise: invoice.subtotal_paise,
    discountPaise: invoice.discount_paise,
    taxPaise: invoice.tax_paise,
    totalPaise: invoice.total_paise,
    createdAt: invoice.created_at,
  };

  async function run(key: string, fn: () => Promise<unknown>, okText?: string) {
    setBusy(key);
    setStatus(null);
    try {
      const res = await fn();
      if (key === 'pdf' && res === false) setStatus({ text: 'Sharing is not available on this device.', error: true });
      else if (okText) setStatus({ text: okText });
    } catch {
      setStatus({ text: "Couldn't open that just now. Try another option.", error: true });
    } finally {
      setBusy(null);
    }
  }

  return (
    <View style={{ flex: 1, backgroundColor: colors.pageBg }}>
      {header}
      <Screen scroll contentStyle={{ padding: 16, gap: 16, paddingBottom: insets.bottom + 24 }}>
        <Card elevated style={{ gap: 14 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <View style={{ width: 48, height: 48, borderRadius: 24, backgroundColor: colors.tintTeal, alignItems: 'center', justifyContent: 'center' }}>
                <Text variant="h2" color={colors.teal}>{customerName.charAt(0).toUpperCase()}</Text>
              </View>
              <View>
                <Text variant="bodyStrong">{customerName}</Text>
                <Text variant="caption">{invoice.customer_phone || 'No phone'}</Text>
              </View>
            </View>
            <View style={{ alignItems: 'flex-end' }}>
              <Text variant="caption">{formatSaleDate(invoice.created_at)}</Text>
            </View>
          </View>

          {invoice.items.map((it) => (
            <View key={it.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 14 }}>
              <View style={{ flex: 1 }}>
                <Text variant="bodyStrong">
                  {it.name}
                  {it.variant ? ` · ${it.variant}` : ''}
                </Text>
                <Text variant="caption">
                  {it.qty} × {formatPaise(it.unit_price_paise)}
                </Text>
              </View>
              <Text variant="amount">{formatPaise(it.total_paise)}</Text>
            </View>
          ))}

          <View style={{ gap: 8, borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 14 }}>
            <Row label="Subtotal" value={formatPaise(invoice.subtotal_paise)} />
            {invoice.discount_paise > 0 ? <Row label="Discount" value={`- ${formatPaise(invoice.discount_paise)}`} /> : null}
            {invoice.tax_paise > 0 ? <Row label="GST" value={`+ ${formatPaise(invoice.tax_paise)}`} /> : null}
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 14 }}>
            <Text variant="h2">Total</Text>
            <Text variant="h2" color={colors.teal}>{formatPaise(invoice.total_paise)}</Text>
          </View>
        </Card>

        {/* Re-send */}
        <View style={{ gap: 12 }}>
          <Text variant="overline" style={{ letterSpacing: 0.6 }}>Send again</Text>
          <Pressable onPress={() => run('whatsapp', () => sendWhatsApp(sale, shopName))} disabled={!!busy}>
            <GradientCard colors={gradients.revenue} style={{ height: 52, borderRadius: radius.md, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10 }}>
              {busy === 'whatsapp' ? (
                <ActivityIndicator color={colors.white} />
              ) : (
                <>
                  <Icon name="message-circle" size={20} color={colors.white} />
                  <Text variant="bodyStrong" color={colors.white} style={{ fontSize: 16 }}>Send on WhatsApp</Text>
                </>
              )}
            </GradientCard>
          </Pressable>
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <SendAction icon="message-square" label="SMS" tint={colors.orange} busy={busy === 'sms'} disabled={!!busy} onPress={() => run('sms', () => sendSMS(sale, shopName))} />
            <SendAction icon="file-text" label="Share PDF" tint={colors.teal} busy={busy === 'pdf'} disabled={!!busy} onPress={() => run('pdf', () => shareInvoicePdf(sale, shopName))} />
            <SendAction icon="copy" label="Copy" tint={colors.textSecondary} busy={busy === 'copy'} disabled={!!busy} onPress={() => run('copy', () => copyInvoice(sale, shopName), 'Invoice copied to clipboard')} />
          </View>
          <View style={{ minHeight: 18 }}>
            {status ? (
              <Text variant="caption" color={status.error ? colors.alertText : colors.emerald700} style={{ textAlign: 'center' }}>
                {status.text}
              </Text>
            ) : null}
          </View>
        </View>
      </Screen>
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

function SendAction({ icon, label, tint, busy, disabled, onPress }: { icon: string; label: string; tint: string; busy: boolean; disabled: boolean; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} disabled={disabled} style={{ flex: 1, alignItems: 'center', gap: 6, paddingVertical: 14, borderRadius: radius.md, borderCurve: 'continuous', borderWidth: 1.5, borderColor: colors.border, backgroundColor: colors.card, opacity: disabled && !busy ? 0.5 : 1 }}>
      {busy ? <ActivityIndicator size="small" color={tint} /> : <Icon name={icon} size={20} color={tint} />}
      <Text variant="caption" color={tint}>{label}</Text>
    </Pressable>
  );
}
