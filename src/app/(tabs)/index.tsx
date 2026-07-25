import { useMemo } from 'react';
import { Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { Screen } from '@/components/ui/screen';
import { Text } from '@/components/ui/text';
import { Icon } from '@/components/ui/icon';
import { Card, GradientCard } from '@/components/ui/card';
import { IconTile } from '@/components/ui/icon-tile';
import { StatusBadge } from '@/components/ui/badge';
import { SectionLabel } from '@/components/ui/section-label';
import { colors, gradients, radius } from '@/theme/tokens';
import { useProfile } from '@/hooks/use-profile';
import { useProducts } from '@/hooks/use-products';
import { useInvoices } from '@/hooks/use-invoices';
import { formatPaise, isLowStock } from '@/lib/format';

const QUICK_ACTIONS = [
  { icon: 'maximize', tint: colors.teal, bg: colors.tintTeal, label: 'Scan', href: '/scan' },
  { icon: 'file-text', tint: colors.emerald, bg: colors.tintGreen, label: 'Invoices', href: '/invoices' },
  { icon: 'plus', tint: colors.orange, bg: colors.tintOrange, label: 'Add Item', href: '/add-item' },
  { icon: 'zap', tint: colors.amber, bg: colors.tintAmber, label: 'Quick Bill', href: '/quick-bill' },
] as const;

function greetingFor(name: string) {
  const h = new Date().getHours();
  const part = h < 12 ? 'morning' : h < 17 ? 'afternoon' : 'evening';
  const first = name.trim().split(/\s+/)[0] || 'there';
  return `Good ${part}, ${first} 👋`;
}

function invoiceTime(iso: string) {
  const d = new Date(iso);
  const now = new Date();
  const time = d.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' });
  const sameDay = d.toDateString() === now.toDateString();
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (sameDay) return `Today, ${time}`;
  if (d.toDateString() === yesterday.toDateString()) return `Yesterday, ${time}`;
  return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
}

export default function Home() {
  const insets = useSafeAreaInsets();
  const { data: profile } = useProfile();
  const { data: products = [] } = useProducts();
  const { data: invoices = [] } = useInvoices();

  const shopName = profile?.shop_name || 'Your Shop';
  const greeting = greetingFor(profile?.owner_name || '');
  const today = new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });

  const stats = useMemo(() => {
    const start = new Date();
    start.setHours(0, 0, 0, 0);
    const todays = invoices.filter((i) => new Date(i.created_at) >= start);
    const revenue = todays.reduce((s, i) => s + i.total_paise, 0);
    const orders = todays.length;
    const avg = orders ? Math.round(revenue / orders) : 0;
    const paid = todays.filter((i) => i.status === 'paid').length;
    return { revenue, orders, avg, paid };
  }, [invoices]);

  // Each item warns at its own threshold (Add-Item seeds it from the shop
  // default). Turning "Low stock alerts" off in Settings hides the banner.
  const alertsOn = profile?.low_stock_alerts ?? true;
  const lowStock = useMemo(
    () => (alertsOn ? products.filter((p) => isLowStock(p.qty, p.low_stock_threshold)) : []),
    [products, alertsOn],
  );
  const recent = invoices.slice(0, 4);

  return (
    <Screen tabBarInset contentStyle={{ paddingTop: 0 }}>
      {/* Header */}
      <View style={{ backgroundColor: colors.card, paddingTop: insets.top + 12, paddingBottom: 16, paddingHorizontal: 20, borderBottomWidth: 1, borderBottomColor: colors.border }}>
        <View style={{ flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between' }}>
          <View style={{ flex: 1, gap: 2 }}>
            <Text variant="overline" style={{ letterSpacing: 0.3 }}>
              {shopName}
            </Text>
            <Text variant="h1">{greeting}</Text>
            <Text variant="body" style={{ marginTop: 2 }}>
              {today}
            </Text>
          </View>
          <Pressable onPress={() => router.push('/settings')} style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: colors.tintSlate, alignItems: 'center', justifyContent: 'center' }}>
            <Icon name="settings" size={18} color={colors.textSecondary} />
          </Pressable>
        </View>
      </View>

      <View style={{ padding: 16, gap: 16 }}>
        {/* Revenue card */}
        <GradientCard colors={gradients.revenue} angle={gradients.revenueAngle} style={{ padding: 20 }}>
          <View style={{ position: 'absolute', top: -38, right: -20, width: 128, height: 128, borderRadius: 64, backgroundColor: 'rgba(255,255,255,0.10)' }} />
          <Text variant="bodyStrong" color={colors.white} style={{ opacity: 0.85 }}>
            Today&apos;s Revenue
          </Text>
          <Text variant="display" color={colors.white} style={{ marginTop: 4 }}>
            {formatPaise(stats.revenue)}
          </Text>
          <View style={{ flexDirection: 'row', gap: 24, marginTop: 12 }}>
            <RevenueStat label="Orders" value={String(stats.orders)} />
            <RevenueStat label="Paid" value={String(stats.paid)} />
            <RevenueStat label="Avg Order" value={formatPaise(stats.avg)} />
          </View>
        </GradientCard>

        {/* Quick actions */}
        <View style={{ gap: 12 }}>
          <SectionLabel title="Quick Actions" />
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            {QUICK_ACTIONS.map((a) => (
              <Pressable key={a.label} onPress={() => router.push(a.href as any)} style={{ alignItems: 'center', gap: 6 }}>
                <IconTile icon={a.icon} bg={a.bg} tint={a.tint} size={72} rounded={radius.lg} iconSize={22} />
                <Text variant="captionStrong">{a.label}</Text>
              </Pressable>
            ))}
          </View>
        </View>

        {/* Low stock alert */}
        {lowStock.length > 0 ? (
          <Pressable onPress={() => router.push('/stock')}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: colors.alertBg, borderColor: colors.alertBorder, borderWidth: 1, borderRadius: radius.lg, borderCurve: 'continuous', padding: 16 }}>
              <IconTile icon="alert-triangle" bg={colors.alertBorder} tint={colors.alertText} size={40} rounded={radius.xl} iconSize={20} />
              <View style={{ flex: 1 }}>
                <Text variant="bodyStrong" color={colors.alertTitle}>
                  {lowStock.length} item{lowStock.length > 1 ? 's' : ''} running low
                </Text>
                <Text variant="captionStrong" color={colors.alertText}>
                  {lowStock.slice(0, 2).map((p) => p.name).join(', ')} need restocking
                </Text>
              </View>
              <Icon name="chevron-right" size={16} color={colors.alertText} />
            </View>
          </Pressable>
        ) : null}

        {/* AI assistant */}
        <Pressable onPress={() => router.push({ pathname: '/add-item', params: { mode: 'ai' } })}>
          <GradientCard colors={gradients.ai} angle={gradients.aiAngle} style={{ padding: 16, borderWidth: 1, borderColor: colors.tintTeal }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <IconTile icon="zap" bg={colors.tintTeal} tint={colors.teal} size={28} rounded={radius.lg} iconSize={14} />
              <Text variant="bodyStrong" color={colors.emerald}>
                AI Assistant
              </Text>
              <View style={{ flex: 1, alignItems: 'flex-end' }}>
                <View style={{ backgroundColor: colors.teal, borderRadius: radius.pill, paddingHorizontal: 8, paddingVertical: 2 }}>
                  <Text variant="captionStrong" color={colors.white}>
                    New
                  </Text>
                </View>
              </View>
            </View>
            <Text variant="captionStrong" color={colors.teal700} style={{ marginTop: 12, lineHeight: 19.5 }}>
              &ldquo;I purchased 10 kurtis from Raza Textiles, ₹1000 each...&rdquo;
            </Text>
            <Text variant="captionStrong" color={colors.teal} style={{ marginTop: 10, opacity: 0.7 }}>
              Update inventory with natural language →
            </Text>
          </GradientCard>
        </Pressable>

        {/* Recent invoices */}
        <View style={{ gap: 12 }}>
          <SectionLabel title="Recent Invoices" action="See all" onAction={() => router.push('/invoices')} />
          {recent.length === 0 ? (
            <Card style={{ alignItems: 'center', paddingVertical: 24, gap: 4 }}>
              <Text variant="bodyStrong">No invoices yet</Text>
              <Text variant="caption">Your recent bills will show up here.</Text>
            </Card>
          ) : (
            <View style={{ gap: 10 }}>
              {recent.map((inv) => {
                const name = inv.customer_name || 'Walk-in';
                return (
                  <Pressable key={inv.id} onPress={() => router.push({ pathname: '/invoice/[id]', params: { id: inv.id } })}>
                    <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                      <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: colors.tintTeal, alignItems: 'center', justifyContent: 'center' }}>
                        <Text variant="amount" color={colors.teal}>
                          {name.charAt(0).toUpperCase()}
                        </Text>
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text variant="bodyStrong">{name}</Text>
                        <Text variant="caption">{invoiceTime(inv.created_at)}</Text>
                      </View>
                      <View style={{ alignItems: 'flex-end', gap: 4 }}>
                        <Text variant="amount">{formatPaise(inv.total_paise)}</Text>
                        {inv.status !== 'draft' ? <StatusBadge status={inv.status} /> : null}
                      </View>
                    </Card>
                  </Pressable>
                );
              })}
            </View>
          )}
        </View>
      </View>
    </Screen>
  );
}

function RevenueStat({ label, value }: { label: string; value: string }) {
  return (
    <View>
      <Text variant="caption" color={colors.white} style={{ opacity: 0.7 }}>
        {label}
      </Text>
      <Text variant="h2" color={colors.white} style={{ marginTop: 2 }}>
        {value}
      </Text>
    </View>
  );
}
