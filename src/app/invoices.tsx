import { ActivityIndicator, Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { Screen } from '@/components/ui/screen';
import { Text } from '@/components/ui/text';
import { Icon } from '@/components/ui/icon';
import { Card } from '@/components/ui/card';
import { IconTile } from '@/components/ui/icon-tile';
import { colors, radius } from '@/theme/tokens';
import { useInvoices } from '@/hooks/use-invoices';
import { formatPaise } from '@/lib/format';
import { formatSaleDate, shortInvoiceNo } from '@/lib/delivery';
import type { InvoiceStatus } from '@/types/db';

const STATUS: Record<InvoiceStatus, { label: string; tint: string; bg: string }> = {
  paid: { label: 'Paid', tint: colors.emerald700, bg: colors.tintGreen },
  sent: { label: 'Sent', tint: colors.teal, bg: colors.tintTeal },
  draft: { label: 'Draft', tint: colors.textSecondary, bg: colors.tintSlate },
};

export default function Invoices() {
  const insets = useSafeAreaInsets();
  const { data: invoices = [], isLoading, isError, refetch } = useInvoices();

  return (
    <View style={{ flex: 1, backgroundColor: colors.pageBg }}>
      <View style={{ backgroundColor: colors.card, paddingTop: insets.top + 8, paddingBottom: 12, paddingHorizontal: 16, borderBottomWidth: 1, borderBottomColor: colors.border, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <Pressable onPress={() => router.back()} hitSlop={8} style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: colors.tintSlate, alignItems: 'center', justifyContent: 'center' }}>
          <Icon name="chevron-left" size={22} color={colors.textPrimary} />
        </Pressable>
        <Text variant="h1" style={{ flex: 1 }}>Invoices</Text>
        {invoices.length > 0 ? (
          <Text variant="caption" color={colors.textTertiary}>
            {invoices.length} total
          </Text>
        ) : null}
      </View>

      <Screen scroll contentStyle={{ padding: 16, gap: 12, paddingBottom: insets.bottom + 24 }}>
        {isLoading ? (
          <View style={{ paddingVertical: 48, alignItems: 'center' }}>
            <ActivityIndicator color={colors.teal} />
          </View>
        ) : isError ? (
          <View style={{ paddingVertical: 40, alignItems: 'center', gap: 8 }}>
            <IconTile icon="alert-triangle" bg={colors.tintSlate} tint={colors.textTertiary} size={56} rounded={radius.md} iconSize={26} />
            <Text variant="bodyStrong" style={{ marginTop: 4 }}>Couldn&apos;t load invoices</Text>
            <Text variant="caption" style={{ textAlign: 'center' }}>Check your connection and try again.</Text>
            <Pressable onPress={() => refetch()} style={{ marginTop: 8, backgroundColor: colors.teal, borderRadius: radius.pill, paddingHorizontal: 18, paddingVertical: 10 }}>
              <Text variant="captionStrong" color={colors.white}>Retry</Text>
            </Pressable>
          </View>
        ) : invoices.length === 0 ? (
          <View style={{ paddingVertical: 40, alignItems: 'center', gap: 8 }}>
            <IconTile icon="file-text" bg={colors.tintSlate} tint={colors.textTertiary} size={56} rounded={radius.md} iconSize={26} />
            <Text variant="bodyStrong" style={{ marginTop: 4 }}>No invoices yet</Text>
            <Text variant="caption" style={{ textAlign: 'center' }}>Bills you generate will appear here.</Text>
          </View>
        ) : (
          invoices.map((inv) => {
            const name = inv.customer_name || 'Walk-in';
            const s = STATUS[inv.status] ?? STATUS.draft;
            return (
              <Pressable key={inv.id} onPress={() => router.push({ pathname: '/invoice/[id]', params: { id: inv.id } })}>
                <Card elevated style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                  <View style={{ width: 44, height: 44, borderRadius: radius.md, backgroundColor: colors.tintTeal, alignItems: 'center', justifyContent: 'center' }}>
                    <Text variant="amount" color={colors.teal}>{name.charAt(0).toUpperCase()}</Text>
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text variant="bodyStrong">{name}</Text>
                    <Text variant="caption">
                      {shortInvoiceNo(inv.id)} · {formatSaleDate(inv.created_at)}
                    </Text>
                  </View>
                  <View style={{ alignItems: 'flex-end', gap: 4 }}>
                    <Text variant="amount">{formatPaise(inv.total_paise)}</Text>
                    <View style={{ backgroundColor: s.bg, borderRadius: radius.pill, paddingHorizontal: 8, paddingVertical: 2 }}>
                      <Text variant="captionStrong" color={s.tint}>{s.label}</Text>
                    </View>
                  </View>
                </Card>
              </Pressable>
            );
          })
        )}
      </Screen>
    </View>
  );
}
