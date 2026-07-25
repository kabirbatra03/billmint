import { useEffect, useRef, useState } from 'react';
import { Pressable, Switch, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { Screen } from '@/components/ui/screen';
import { Text } from '@/components/ui/text';
import { Icon } from '@/components/ui/icon';
import { Card, GradientCard } from '@/components/ui/card';
import { IconTile } from '@/components/ui/icon-tile';
import { SectionLabel } from '@/components/ui/section-label';
import { colors, gradients, radius } from '@/theme/tokens';
import { useAuth } from '@/providers/auth-provider';
import { useProfile } from '@/hooks/use-profile';
import { authClient } from '@/lib/auth-client';
import { DEFAULT_LOW_STOCK_THRESHOLD } from '@/lib/format';
import { getBusinessType } from '@/lib/business-types';

const ACCOUNT = [
  { title: 'Business Profile', sub: 'Name, GSTIN, address', icon: 'home', tint: colors.teal, bg: colors.tintTeal },
  { title: 'Billing & Plan', sub: 'Free plan · 1st year', icon: 'credit-card', tint: colors.emerald, bg: colors.tintGreen },
  { title: 'Privacy & Security', sub: 'Password, 2FA', icon: 'shield', tint: colors.amber, bg: colors.tintAmber },
  { title: 'Help & Support', sub: 'FAQs, contact us', icon: 'help-circle', tint: colors.purple, bg: colors.tintPurple },
];

export default function Settings() {
  const insets = useSafeAreaInsets();
  const { signOut } = useAuth();
  const { data: profile } = useProfile();
  const owner = profile?.owner_name || 'Owner';
  const shopName = profile?.shop_name || 'Your Shop';
  const business = getBusinessType(profile?.business_type);
  const initial = owner.charAt(0).toUpperCase();
  const [invoicePaid, setInvoicePaid] = useState(true);
  const [daily, setDaily] = useState(false);

  // Low-stock alerts persist on the user row. Keep a local mirror so the switch
  // and stepper respond instantly while the session refetches behind them.
  const [lowStock, setLowStock] = useState(profile?.low_stock_alerts ?? true);
  const [threshold, setThreshold] = useState(profile?.low_stock_threshold ?? DEFAULT_LOW_STOCK_THRESHOLD);
  const synced = useRef(false);
  useEffect(() => {
    if (synced.current || !profile) return;
    synced.current = true;
    setLowStock(profile.low_stock_alerts);
    setThreshold(profile.low_stock_threshold);
  }, [profile]);

  function toggleLowStock(next: boolean) {
    setLowStock(next);
    void authClient.updateUser({ low_stock_alerts: next });
  }
  function changeThreshold(next: number) {
    const clamped = Math.min(99, Math.max(1, next));
    setThreshold(clamped);
    void authClient.updateUser({ low_stock_threshold: clamped });
  }

  return (
    <View style={{ flex: 1, backgroundColor: colors.pageBg }}>
      <View style={{ backgroundColor: colors.card, paddingTop: insets.top + 8, paddingBottom: 12, paddingHorizontal: 16, borderBottomWidth: 1, borderBottomColor: colors.border, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <Pressable onPress={() => router.back()} hitSlop={8} style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: colors.tintSlate, alignItems: 'center', justifyContent: 'center' }}>
          <Icon name="chevron-left" size={22} color={colors.textPrimary} />
        </Pressable>
        <Text variant="title">Settings</Text>
      </View>

      <Screen scroll contentStyle={{ padding: 16, gap: 20, paddingTop: 16 }}>
        {/* Profile */}
        <GradientCard colors={gradients.ai} angle={150} style={{ padding: 16, borderWidth: 1, borderColor: colors.tintTeal, flexDirection: 'row', alignItems: 'center', gap: 14 }}>
          <View style={{ width: 56, height: 56, borderRadius: radius.md, borderCurve: 'continuous', backgroundColor: colors.teal, alignItems: 'center', justifyContent: 'center' }}>
            <Text variant="title" color={colors.white} style={{ fontSize: 24 }}>
              {initial}
            </Text>
          </View>
          <View style={{ flex: 1, gap: 4 }}>
            <Text variant="h2">{owner}</Text>
            <Text variant="caption">{shopName}</Text>
            <View style={{ backgroundColor: colors.tintTeal, borderRadius: radius.pill, paddingHorizontal: 10, paddingVertical: 3, alignSelf: 'flex-start' }}>
              <Text variant="captionStrong" color={colors.teal}>
                Free Plan · Year 1
              </Text>
            </View>
          </View>
          <Icon name="chevron-right" size={20} color={colors.textTertiary} />
        </GradientCard>

        {/* Shop */}
        <View style={{ gap: 12 }}>
          <SectionLabel title="Shop" />
          <Card padded={false} elevated style={{ overflow: 'hidden' }}>
            <Pressable onPress={() => router.push('/business-type')}>
              <Row
                icon="grid"
                bg={colors.tintTeal}
                tint={colors.teal}
                title="Business type"
                sub={`${business.emoji}  ${business.label}`}
                right={<Icon name="chevron-right" size={18} color={colors.textTertiary} />}
              />
            </Pressable>
          </Card>
        </View>

        {/* Appearance */}
        <View style={{ gap: 12 }}>
          <SectionLabel title="Appearance" />
          <Card padded={false} elevated style={{ overflow: 'hidden' }}>
            <Row icon="globe" bg={colors.tintTeal} tint={colors.teal} title="Language / भाषा" sub="English" right={<Icon name="chevron-right" size={18} color={colors.textTertiary} />} />
            <Row
              icon="droplet"
              bg={colors.tintTeal}
              tint={colors.teal}
              title="App Theme"
              sub="Mint Fresh"
              divider
              right={
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <Dot c={colors.teal} />
                  <Dot c={colors.emerald} />
                  <Dot c={colors.amber} />
                  <Icon name="chevron-down" size={18} color={colors.textTertiary} />
                </View>
              }
            />
          </Card>
        </View>

        {/* Notifications */}
        <View style={{ gap: 12 }}>
          <SectionLabel title="Notifications" />
          <Card padded={false} elevated style={{ overflow: 'hidden' }}>
            <Row icon="bell" bg={colors.tintTeal} tint={colors.teal} title="Low stock alerts" sub="When items fall below min. quantity" right={<Toggle value={lowStock} onChange={toggleLowStock} />} />
            {lowStock ? (
              <Row
                icon="layers"
                bg={colors.tintAmber}
                tint={colors.amber}
                title="Warn me at"
                sub={`${threshold} ${threshold === 1 ? 'item' : 'items'} left · default for new items`}
                divider
                right={<Stepper value={threshold} onChange={changeThreshold} />}
              />
            ) : null}
            <Row icon="bell" bg={colors.tintTeal} tint={colors.teal} title="Invoice paid" sub="When a payment is confirmed" divider right={<Toggle value={invoicePaid} onChange={setInvoicePaid} />} />
            <Row icon="bell" bg={colors.tintTeal} tint={colors.teal} title="Daily summary" sub="End-of-day sales report" divider right={<Toggle value={daily} onChange={setDaily} />} />
          </Card>
        </View>

        {/* Account */}
        <View style={{ gap: 12 }}>
          <SectionLabel title="Account" />
          <Card padded={false} elevated style={{ overflow: 'hidden' }}>
            {ACCOUNT.map((a, i) => (
              <Row key={a.title} icon={a.icon} bg={a.bg} tint={a.tint} title={a.title} sub={a.sub} divider={i > 0} right={<Icon name="chevron-right" size={18} color={colors.textTertiary} />} />
            ))}
          </Card>
        </View>

        {/* Sign out */}
        <Pressable onPress={signOut}>
          <Card elevated style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <IconTile icon="log-out" bg={colors.alertBg} tint={colors.alertText} size={40} />
            <Text variant="bodyStrong" color={colors.alertText}>
              Sign Out
            </Text>
          </Card>
        </Pressable>

        <Text variant="caption" style={{ textAlign: 'center' }}>
          BillMint v1.0 · Made for small businesses 🇮🇳
        </Text>
      </Screen>
    </View>
  );
}

function Row({ icon, bg, tint, title, sub, right, divider }: { icon: string; bg: string; tint: string; title: string; sub: string; right?: React.ReactNode; divider?: boolean }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16, borderTopWidth: divider ? 1 : 0, borderTopColor: colors.border }}>
      <IconTile icon={icon} bg={bg} tint={tint} size={40} />
      <View style={{ flex: 1 }}>
        <Text variant="bodyStrong">{title}</Text>
        <Text variant="caption">{sub}</Text>
      </View>
      {right}
    </View>
  );
}

function Toggle({ value, onChange }: { value: boolean; onChange: (v: boolean) => void }) {
  return <Switch value={value} onValueChange={onChange} trackColor={{ true: colors.teal, false: '#cbd5e1' }} thumbColor={colors.white} ios_backgroundColor="#cbd5e1" />;
}

/** −/+ control for a small whole number (the shop's low-stock threshold). */
function Stepper({ value, onChange }: { value: number; onChange: (v: number) => void }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
      <StepperButton icon="minus" onPress={() => onChange(value - 1)} disabled={value <= 1} />
      <Text variant="bodyStrong" style={{ minWidth: 24, textAlign: 'center' }}>
        {value}
      </Text>
      <StepperButton icon="plus" onPress={() => onChange(value + 1)} disabled={value >= 99} />
    </View>
  );
}

function StepperButton({ icon, onPress, disabled }: { icon: string; onPress: () => void; disabled?: boolean }) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      hitSlop={6}
      style={{ width: 32, height: 32, borderRadius: 16, backgroundColor: colors.tintSlate, alignItems: 'center', justifyContent: 'center', opacity: disabled ? 0.4 : 1 }}
    >
      <Icon name={icon} size={16} color={colors.textPrimary} />
    </Pressable>
  );
}

function Dot({ c }: { c: string }) {
  return <View style={{ width: 12, height: 12, borderRadius: 6, backgroundColor: c }} />;
}
