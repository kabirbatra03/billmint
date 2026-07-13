import { useState } from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { Text } from '@/components/ui/text';
import { Icon } from '@/components/ui/icon';
import { GradientCard } from '@/components/ui/card';
import { colors, gradients, radius } from '@/theme/tokens';
import { useCart } from '@/providers/cart-provider';
import { useProfile } from '@/hooks/use-profile';
import { formatPaise } from '@/lib/format';
import { formatSaleDate, sendWhatsApp, sendSMS, copyInvoice, shareInvoicePdf } from '@/lib/delivery';

export default function BillSuccess() {
  const insets = useSafeAreaInsets();
  const { lastSale } = useCart();
  const { data: profile } = useProfile();
  const shopName = profile?.shop_name || 'Your Shop';

  // `busy` marks which action is in flight (PDF render takes a beat); `status`
  // is a transient confirmation/error line under the buttons.
  const [busy, setBusy] = useState<string | null>(null);
  const [status, setStatus] = useState<{ text: string; error?: boolean } | null>(null);

  // Reached without a sale (e.g. deep link / hot reload) — nothing to show.
  if (!lastSale) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.pageBg, paddingTop: insets.top, alignItems: 'center', justifyContent: 'center', gap: 12, padding: 32 }}>
        <Icon name="file-text" size={40} color={colors.textTertiary} />
        <Text variant="bodyStrong">No recent invoice</Text>
        <Pressable onPress={() => router.replace('/(tabs)')} style={{ marginTop: 8 }}>
          <GradientCard colors={gradients.revenue} style={{ height: 48, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 28 }}>
            <Text variant="bodyStrong" color={colors.white}>Back to Home</Text>
          </GradientCard>
        </Pressable>
      </View>
    );
  }

  const sale = lastSale;
  const hasPhone = !!sale.customerPhone;

  async function run(id: string, fn: () => Promise<unknown>, okText?: string) {
    setBusy(id);
    setStatus(null);
    try {
      const res = await fn();
      if (id === 'pdf' && res === false) {
        setStatus({ text: 'Sharing is not available on this device.', error: true });
      } else if (okText) {
        setStatus({ text: okText });
      }
    } catch {
      setStatus({ text: "Couldn't open that just now. Try another option.", error: true });
    } finally {
      setBusy(null);
    }
  }

  return (
    <View style={{ flex: 1, backgroundColor: colors.pageBg, paddingTop: insets.top }}>
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 32, gap: 10 }}>
        <View style={{ width: 100, height: 100, borderRadius: 50, backgroundColor: colors.emerald, alignItems: 'center', justifyContent: 'center', boxShadow: '0 12px 32px rgba(5,150,105,0.35)' }}>
          <View style={{ width: 56, height: 56, borderRadius: 28, borderWidth: 3, borderColor: colors.white, alignItems: 'center', justifyContent: 'center' }}>
            <Icon name="check" size={28} color={colors.white} />
          </View>
        </View>
        <Text variant="title" style={{ marginTop: 16 }}>
          Bill Generated
        </Text>
        <Text variant="body" style={{ fontSize: 15, textAlign: 'center' }}>
          Send it to <Text variant="bodyStrong" style={{ fontSize: 15 }}>{sale.customerName}</Text>
        </Text>
        <Text variant="title" color={colors.teal} style={{ marginTop: 8 }}>
          {formatPaise(sale.totalPaise)}
        </Text>
        <Text variant="caption">
          {sale.invoiceNo} · {formatSaleDate(sale.createdAt)}
        </Text>
      </View>

      <View style={{ paddingHorizontal: 16, paddingBottom: insets.bottom + 16, gap: 14 }}>
        {/* Primary channel — WhatsApp is the norm for local vendors. */}
        <Pressable onPress={() => run('whatsapp', () => sendWhatsApp(sale, shopName))} disabled={!!busy}>
          <GradientCard colors={gradients.revenue} style={{ height: 54, borderRadius: radius.md, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10 }}>
            {busy === 'whatsapp' ? (
              <ActivityIndicator color={colors.white} />
            ) : (
              <>
                <Icon name="message-circle" size={20} color={colors.white} />
                <Text variant="bodyStrong" color={colors.white} style={{ fontSize: 16 }}>
                  Send on WhatsApp
                </Text>
              </>
            )}
          </GradientCard>
        </Pressable>
        {!hasPhone ? (
          <Text variant="caption" color={colors.textTertiary} style={{ textAlign: 'center', marginTop: -6 }}>
            Walk-in customer — you&apos;ll pick a chat to send to.
          </Text>
        ) : null}

        {/* Secondary channels */}
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <ShareAction icon="message-square" label="SMS" tint={colors.orange} busy={busy === 'sms'} disabled={!!busy} onPress={() => run('sms', () => sendSMS(sale, shopName))} />
          <ShareAction icon="file-text" label="Share PDF" tint={colors.teal} busy={busy === 'pdf'} disabled={!!busy} onPress={() => run('pdf', () => shareInvoicePdf(sale, shopName))} />
          <ShareAction icon="copy" label="Copy" tint={colors.textSecondary} busy={busy === 'copy'} disabled={!!busy} onPress={() => run('copy', () => copyInvoice(sale, shopName), 'Invoice copied to clipboard')} />
        </View>

        <View style={{ minHeight: 18 }}>
          {status ? (
            <Text variant="caption" color={status.error ? colors.alertText : colors.emerald700} style={{ textAlign: 'center' }}>
              {status.text}
            </Text>
          ) : null}
        </View>

        <View style={{ flexDirection: 'row', gap: 12 }}>
          <Pressable onPress={() => router.replace('/(tabs)/cart')} style={{ flex: 1, height: 52, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.card, alignItems: 'center', justifyContent: 'center' }}>
            <Text variant="bodyStrong">New Invoice</Text>
          </Pressable>
          <Pressable onPress={() => router.replace('/(tabs)')} style={{ flex: 1, height: 52, borderRadius: radius.md, backgroundColor: colors.teal, alignItems: 'center', justifyContent: 'center' }}>
            <Text variant="bodyStrong" color={colors.white} style={{ fontSize: 15 }}>
              Back to Home
            </Text>
          </Pressable>
        </View>
      </View>
    </View>
  );
}

function ShareAction({ icon, label, tint, busy, disabled, onPress }: { icon: string; label: string; tint: string; busy: boolean; disabled: boolean; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} disabled={disabled} style={{ flex: 1, alignItems: 'center', gap: 6, paddingVertical: 14, borderRadius: radius.md, borderCurve: 'continuous', borderWidth: 1.5, borderColor: colors.border, backgroundColor: colors.card, opacity: disabled && !busy ? 0.5 : 1 }}>
      {busy ? <ActivityIndicator size="small" color={tint} /> : <Icon name={icon} size={20} color={tint} />}
      <Text variant="caption" color={tint}>
        {label}
      </Text>
    </Pressable>
  );
}
