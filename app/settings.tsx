import { useEffect, useState } from 'react';
import { View, Text, Pressable } from 'react-native';
import { Switch } from 'react-native';
import { ScreenWrapper } from '@/components/ui/ScreenWrapper';
import { Header } from '@/components/ui/Header';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Input } from '@/components/ui/Input';
import { api } from '@/lib/api';
import { signOut, useSession } from '@/lib/auth';
import { useBillingSession } from '@/lib/billing-session';
import { gstinStateCode, gstStateName } from '@/lib/gst';
import { useShopTaxProfile, useShopUpiId, type ShopTaxProfile } from '@/lib/merchant-data';
import { allowBillingSignOut, saveCachedShopTaxProfile } from '@/lib/offline-billing';
import { isUpiId } from '@/lib/upi';
import { useCartStore } from '@/store/cartStore';
import {
  ChevronRight,
  Globe,
  Settings,
  Bell,
  User,
  FileText,
  Shield,
  Help,
  LogOut,
} from '@/components/ui/icons';

const themeDots = ['#0d9488', '#059669', '#f97316'];

function ProfileCard() {
  const { data: session } = useSession();
  const name = session?.user.name ?? 'Merchant';
  return (
    <Pressable className="flex-row items-center gap-4 bg-card border border-border rounded-2xl p-4 active:opacity-90">
      <View className="w-14 h-14 rounded-full bg-primary items-center justify-center">
        <Text className="text-primary-foreground text-xl font-bold">{name.charAt(0).toUpperCase()}</Text>
      </View>
      <View className="flex-1 gap-0.5">
        <Text className="text-base font-semibold text-foreground">{name}</Text>
        <Text className="text-sm text-muted-foreground">{session?.user.email}</Text>
      </View>
      <ChevronRight size={20} color="#64748b" />
    </Pressable>
  );
}

function SectionTitle({ children }: { children: React.ReactNode }) {
  return (
    <Text className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mt-2 px-4">
      {children}
    </Text>
  );
}

function ShopGstForm({ initialGstin }: { initialGstin: string }) {
  const { owner } = useBillingSession();
  const [gstin, setGstin] = useState(initialGstin);
  const [savedGstin, setSavedGstin] = useState(initialGstin);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string>();
  const normalized = gstin.trim().toUpperCase();
  const code = gstinStateCode(normalized);

  useEffect(() => {
    setGstin(initialGstin);
    setSavedGstin(initialGstin);
  }, [initialGstin]);

  async function save() {
    setSaving(true);
    setError(undefined);
    try {
      const { profile } = await api<{ profile: ShopTaxProfile | null }>('/api/shop-tax-profile', {
        method: 'PUT',
        body: JSON.stringify({ gstin: normalized }),
        headers: { 'X-BillMint-Owner': owner ?? '' },
      });
      if (owner) await saveCachedShopTaxProfile(owner, profile);
      setGstin(profile?.gstin ?? '');
      setSavedGstin(profile?.gstin ?? '');
      setSaved(true);
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Could not save shop GST details.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <Input label="Shop GSTIN" accessibilityLabel="Shop GSTIN" value={gstin}
        onChangeText={(value) => { setGstin(value); setSaved(false); setError(undefined); }}
        autoCapitalize="characters" autoCorrect={false} editable={!saving} error={error} />
      <Text className="text-sm text-muted-foreground">
        {code ? `Shop state: ${gstStateName(code)} (${code})`
          : normalized ? 'Enter a valid 15-character GSTIN to set the shop state.'
            : 'The shop state comes from the GSTIN. Leave blank if not GST registered.'}
      </Text>
      <Button onPress={save} loading={saving} disabled={normalized === savedGstin || Boolean(normalized && !code)}>
        Save shop GST details
      </Button>
      {saved && <Text className="text-sm text-muted-foreground">Shop GST details saved.</Text>}
    </>
  );
}

function ShopGstSettings() {
  const { data, error, refresh } = useShopTaxProfile();
  return (
    <View className="bg-card border border-border rounded-2xl p-4 gap-3">
      {error ? (
        <>
          <Text className="text-sm text-destructive">{error}</Text>
          <Button onPress={refresh}>Retry</Button>
        </>
      ) : data === undefined ? (
        <Text className="text-sm text-muted-foreground">Loading shop GST details…</Text>
      ) : <ShopGstForm initialGstin={data?.gstin ?? ''} />}
    </View>
  );
}

function ShopUpiForm({ owner, initialUpiId }: { owner: string; initialUpiId: string }) {
  const [upiId, setUpiId] = useState(initialUpiId);
  const [savedUpiId, setSavedUpiId] = useState(initialUpiId);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string>();
  const normalized = upiId.trim();
  const invalid = Boolean(normalized && !isUpiId(normalized));

  async function save() {
    setSaving(true);
    setError(undefined);
    try {
      const { upiId: value } = await api<{ upiId: string | null }>('/api/shop-payment-profile', {
        method: 'PUT',
        body: JSON.stringify({ upiId: normalized }),
        headers: { 'X-BillMint-Owner': owner },
      });
      setUpiId(value ?? '');
      setSavedUpiId(value ?? '');
      setSaved(true);
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Could not save your UPI ID.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <Input label="Shop UPI ID" accessibilityLabel="Shop UPI ID" placeholder="name@bank" value={upiId}
        onChangeText={(value) => { setUpiId(value); setSaved(false); setError(undefined); }}
        autoCapitalize="none" autoCorrect={false} editable={!saving}
        error={invalid ? 'Enter a UPI ID like name@bank.' : error} />
      <Text className="text-sm text-muted-foreground">
        Add a payment QR code to your bills. Leave blank and save to remove it.
      </Text>
      <Button onPress={save} loading={saving} disabled={invalid || normalized === savedUpiId}>Save UPI ID</Button>
      {saved && <Text accessibilityLiveRegion="polite" className="text-sm text-muted-foreground">
        {savedUpiId ? 'UPI ID saved.' : 'UPI ID removed.'}
      </Text>}
    </>
  );
}

function ShopUpiSettings() {
  const { owner, online } = useBillingSession();
  const { data, error, refresh } = useShopUpiId();
  return (
    <View className="bg-card border border-border rounded-2xl p-4 gap-3">
      {!online ? <Text className="text-sm text-muted-foreground">Reconnect to manage your UPI ID.</Text>
        : error ? (
          <>
            <Text className="text-sm text-destructive">{error}</Text>
            <Button onPress={refresh}>Retry</Button>
          </>
        ) : owner && data !== undefined ? <ShopUpiForm key={`${owner}:${data ?? ''}`} owner={owner} initialUpiId={data ?? ''} />
          : <Text className="text-sm text-muted-foreground">Loading UPI details…</Text>}
    </View>
  );
}

function SettingsRow({
  icon: Icon,
  title,
  subtitle,
  right,
  isLast,
  onPress,
}: {
  icon: typeof Settings;
  title: string;
  subtitle?: string;
  right?: React.ReactNode;
  isLast?: boolean;
  onPress?: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      className={`flex-row items-center gap-4 px-4 py-3.5 active:opacity-80 ${
        isLast ? '' : 'border-b border-border'
      }`}
    >
      <View className="w-9 h-9 rounded-xl bg-muted items-center justify-center">
        <Icon size={18} color="#0d9488" />
      </View>
      <View className="flex-1 gap-0.5">
        <Text className="text-base font-medium text-foreground">{title}</Text>
        {subtitle && <Text className="text-sm text-muted-foreground">{subtitle}</Text>}
      </View>
      {right ?? <ChevronRight size={20} color="#94a3b8" />}
    </Pressable>
  );
}

function ToggleRow({
  icon: Icon,
  title,
  value,
  onValueChange,
  isLast,
}: {
  icon: typeof Settings;
  title: string;
  value: boolean;
  onValueChange: (value: boolean) => void;
  isLast?: boolean;
}) {
  return (
    <View
      className={`flex-row items-center gap-4 px-4 py-3.5 ${
        isLast ? '' : 'border-b border-border'
      }`}
    >
      <View className="w-9 h-9 rounded-xl bg-muted items-center justify-center">
        <Icon size={18} color="#0d9488" />
      </View>
      <Text className="flex-1 text-base font-medium text-foreground">{title}</Text>
      <Switch
        value={value}
        onValueChange={onValueChange}
        trackColor={{ false: '#e2e8f0', true: '#ccfbf1' }}
        thumbColor={value ? '#0d9488' : '#f8fafc'}
        ios_backgroundColor="#e2e8f0"
      />
    </View>
  );
}

export default function SettingsScreen() {
  const { owner } = useBillingSession();
  const [lowStock, setLowStock] = useState(true);
  const [invoicePaid, setInvoicePaid] = useState(true);
  const [dailySummary, setDailySummary] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [signOutError, setSignOutError] = useState<string>();

  const handleSignOut = async () => {
    if (!owner) return;
    setSigningOut(true);
    setSignOutError(undefined);
    try {
      await allowBillingSignOut(owner, async () => {
        const result = await signOut();
        if (result.error) throw new Error(result.error.message ?? 'Could not sign out.');
      });
      useCartStore.getState().clearCart();
    } catch (error) {
      setSignOutError(error instanceof Error ? error.message : 'Could not sign out.');
    } finally {
      setSigningOut(false);
    }
  };

  return (
    <ScreenWrapper>
      <Header title="Settings" />

      <View className="gap-4 px-4 pb-8">
        <ProfileCard />

        <SectionTitle>Shop GST details</SectionTitle>
        <ShopGstSettings />

        <SectionTitle>UPI payments</SectionTitle>
        <ShopUpiSettings />

        <SectionTitle>Appearance</SectionTitle>
        <View className="bg-card border border-border rounded-2xl overflow-hidden">
          <SettingsRow
            icon={Globe}
            title="Language / भाषा"
            subtitle="English"
            onPress={() => alert('Language picker coming soon.')}
          />
          <SettingsRow
            icon={Settings}
            title="App Theme"
            subtitle="Mint Fresh"
            isLast
            right={
              <View className="flex-row items-center gap-2">
                <View className="flex-row gap-1">
                  {themeDots.map((color, index) => (
                    <View
                      key={index}
                      className="w-4 h-4 rounded-full border border-border"
                      style={{ backgroundColor: color }}
                    />
                  ))}
                </View>
                <ChevronRight size={20} color="#94a3b8" />
              </View>
            }
            onPress={() => alert('Theme picker coming soon.')}
          />
        </View>

        <SectionTitle>Notifications</SectionTitle>
        <View className="bg-card border border-border rounded-2xl overflow-hidden">
          <ToggleRow
            icon={Bell}
            title="Low stock alerts"
            value={lowStock}
            onValueChange={setLowStock}
          />
          <ToggleRow
            icon={FileText}
            title="Invoice paid"
            value={invoicePaid}
            onValueChange={setInvoicePaid}
          />
          <ToggleRow
            icon={Bell}
            title="Daily summary"
            value={dailySummary}
            onValueChange={setDailySummary}
            isLast
          />
        </View>

        <SectionTitle>Account</SectionTitle>
        <View className="bg-card border border-border rounded-2xl overflow-hidden">
          <SettingsRow
            icon={User}
            title="Business Profile"
            onPress={() => alert('Business profile coming soon.')}
          />
          <SettingsRow
            icon={FileText}
            title="Billing & Plan"
            onPress={() => alert('Billing coming soon.')}
          />
          <SettingsRow
            icon={Shield}
            title="Privacy & Security"
            onPress={() => alert('Privacy settings coming soon.')}
          />
          <SettingsRow
            icon={Help}
            title="Help & Support"
            isLast
            onPress={() => alert('Support coming soon.')}
          />
        </View>

        {signOutError && <Text className="text-destructive">{signOutError}</Text>}
        <Button
          variant="danger"
          size="lg"
          loading={signingOut}
          onPress={handleSignOut}
          className="w-full mt-2"
        >
          Sign Out
        </Button>

        <Text className="text-xs text-muted-foreground text-center mt-2">
          BillMint v1.0 · Made for small businesses 🇮🇳
        </Text>
      </View>
    </ScreenWrapper>
  );
}
