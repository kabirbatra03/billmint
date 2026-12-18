import { useEffect, useState } from 'react';
import { View, Text, Pressable, Modal } from 'react-native';
import { Switch } from 'react-native';
import { useRouter } from 'expo-router';
import { ScreenWrapper } from '@/components/ui/ScreenWrapper';
import { Header } from '@/components/ui/Header';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Input } from '@/components/ui/Input';
import { LanguagePicker } from '@/components/LanguagePicker';
import { ShopTeamSettings } from '@/components/ShopTeamSettings';
import { DeleteAccountSection } from '@/components/DeleteAccountSection';
import { useLanguage } from '@/components/providers/LanguageProvider';
import { languages } from '@/lib/i18n';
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
  const { t } = useLanguage();
  const { data: session } = useSession();
  const { shop } = useBillingSession();
  const name = session?.user.name ?? t('Merchant');
  return (
    <Pressable className="flex-row items-center gap-4 bg-card border border-border rounded-2xl p-4 active:opacity-90">
      <View className="w-14 h-14 rounded-full bg-primary items-center justify-center">
        <Text className="text-primary-foreground text-xl font-bold">{name.charAt(0).toUpperCase()}</Text>
      </View>
      <View className="flex-1 gap-0.5">
        <Text className="text-base font-semibold text-foreground">{shop?.shopName ?? name}</Text>
        <Text className="text-sm text-muted-foreground">{session?.user.email}</Text>
      </View>
      <Badge variant="success">{shop?.role === 'staff' ? t('Staff') : t('Owner')}</Badge>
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
  const { t } = useLanguage();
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
      setError(error instanceof Error ? error.message : t('Could not save shop GST details.'));
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <Input label={t('Shop GSTIN')} accessibilityLabel={t('Shop GSTIN')} value={gstin}
        onChangeText={(value) => { setGstin(value); setSaved(false); setError(undefined); }}
        autoCapitalize="characters" autoCorrect={false} editable={!saving} error={error} />
      <Text className="text-sm text-muted-foreground">
        {code ? t('Shop state: {value1} ({code})', { value1: gstStateName(code) ?? code, code })
          : normalized ? t('Enter a valid 15-character GSTIN to set the shop state.')
            : t('The shop state comes from the GSTIN. Leave blank if not GST registered.')}
      </Text>
      <Button onPress={save} loading={saving} disabled={normalized === savedGstin || Boolean(normalized && !code)}>{t('Save shop GST details')}</Button>
      {saved && <Text className="text-sm text-muted-foreground">{t('Shop GST details saved.')}</Text>}
    </>
  );
}

function ShopGstSettings() {
  const { t } = useLanguage();
  const { data, error, refresh } = useShopTaxProfile();
  return (
    <View className="bg-card border border-border rounded-2xl p-4 gap-3">
      {error ? (
        <>
          <Text className="text-sm text-destructive">{error}</Text>
          <Button onPress={refresh}>{t('Retry')}</Button>
        </>
      ) : data === undefined ? (
        <Text className="text-sm text-muted-foreground">{t('Loading shop GST details…')}</Text>
      ) : <ShopGstForm initialGstin={data?.gstin ?? ''} />}
    </View>
  );
}

function ShopUpiForm({ owner, initialUpiId }: { owner: string; initialUpiId: string }) {
  const { t } = useLanguage();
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
      setError(error instanceof Error ? error.message : t('Could not save your UPI ID.'));
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <Input label={t('Shop UPI ID')} accessibilityLabel={t('Shop UPI ID')} placeholder="name@bank" value={upiId}
        onChangeText={(value) => { setUpiId(value); setSaved(false); setError(undefined); }}
        autoCapitalize="none" autoCorrect={false} editable={!saving}
        error={invalid ? t('Enter a UPI ID like name@bank.') : error} />
      <Text className="text-sm text-muted-foreground">{t('Add a payment QR code to your bills. Leave blank and save to remove it.')}</Text>
      <Button onPress={save} loading={saving} disabled={invalid || normalized === savedUpiId}>{t('Save UPI ID')}</Button>
      {saved && <Text accessibilityLiveRegion="polite" className="text-sm text-muted-foreground">
        {savedUpiId ? t('UPI ID saved.') : t('UPI ID removed.')}
      </Text>}
    </>
  );
}

function ShopUpiSettings() {
  const { t } = useLanguage();
  const { owner, online } = useBillingSession();
  const { data, error, refresh } = useShopUpiId();
  return (
    <View className="bg-card border border-border rounded-2xl p-4 gap-3">
      {!online ? <Text className="text-sm text-muted-foreground">{t('Reconnect to manage your UPI ID.')}</Text>
        : error ? (
          <>
            <Text className="text-sm text-destructive">{error}</Text>
            <Button onPress={refresh}>{t('Retry')}</Button>
          </>
        ) : owner && data !== undefined ? <ShopUpiForm key={`${owner}:${data ?? ''}`} owner={owner} initialUpiId={data ?? ''} />
          : <Text className="text-sm text-muted-foreground">{t('Loading UPI details…')}</Text>}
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
  const router = useRouter();
  const { owner, shop } = useBillingSession();
  const { language, t } = useLanguage();
  const [showLanguages, setShowLanguages] = useState(false);
  const closeLanguages = () => setShowLanguages(false);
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
        if (result.error) throw new Error(result.error.message ?? t('Could not sign out.'));
      });
      useCartStore.getState().clearCart();
    } catch (error) {
      setSignOutError(error instanceof Error ? error.message : t('Could not sign out.'));
    } finally {
      setSigningOut(false);
    }
  };

  if (shop && !shop.permissions.canManageShop) {
    return (
      <ScreenWrapper>
        <Header title={t('Settings')} />
        <View className="px-4 pb-8 gap-4">
          <ProfileCard />
          <View className="bg-card border border-border rounded-2xl p-5 gap-2">
            <Text className="text-base font-semibold text-foreground">{t('Owner access required')}</Text>
            <Text className="text-sm text-muted-foreground">
              {t('Only the shop owner can view or change shop settings.')}
            </Text>
          </View>
          <SectionTitle>{t('Delete Account')}</SectionTitle>
          <DeleteAccountSection />
          {signOutError && <Text className="text-destructive text-sm">{signOutError}</Text>}
          <Button variant="danger" size="lg" loading={signingOut} onPress={handleSignOut}>
            {t('Sign Out')}
          </Button>
        </View>
      </ScreenWrapper>
    );
  }

  return (
    <ScreenWrapper>
      <Header title={t('Settings')} />

      <View className="gap-4 px-4 pb-8">
        <ProfileCard />

        <SectionTitle>{t('Team & Staff')}</SectionTitle>
        <ShopTeamSettings />

        <SectionTitle>{t('Shop GST details')}</SectionTitle>
        <ShopGstSettings />

        <SectionTitle>{t('UPI payments')}</SectionTitle>
        <ShopUpiSettings />

        <SectionTitle>{t('Marketplace Sync')}</SectionTitle>
        <View className="bg-card border border-border rounded-2xl overflow-hidden">
          <SettingsRow
            icon={Globe}
            title={t('Marketplace Sync')}
            subtitle={t('Sync stock with Amazon & Myntra')}
            isLast
            onPress={() => router.push('/marketplaces' as any)}
          />
        </View>

        <SectionTitle>{t('Appearance')}</SectionTitle>
        <View className="bg-card border border-border rounded-2xl overflow-hidden">
          <SettingsRow
            icon={Globe}
            title={t('Language')}
            subtitle={languages.find(({ code }) => code === language)?.nativeName}
            onPress={() => setShowLanguages(true)}
          />
          <SettingsRow
            icon={Settings}
            title={t('App Theme')}
            subtitle={t('Mint Fresh')}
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
            onPress={() => alert(t('Theme picker coming soon.'))}
          />
        </View>

        <SectionTitle>{t('Notifications')}</SectionTitle>
        <View className="bg-card border border-border rounded-2xl overflow-hidden">
          <ToggleRow
            icon={Bell}
            title={t('Low stock alerts')}
            value={lowStock}
            onValueChange={setLowStock}
          />
          <ToggleRow
            icon={FileText}
            title={t('Invoice paid')}
            value={invoicePaid}
            onValueChange={setInvoicePaid}
          />
          <ToggleRow
            icon={Bell}
            title={t('Daily summary')}
            value={dailySummary}
            onValueChange={setDailySummary}
            isLast
          />
        </View>

        <SectionTitle>{t('Account')}</SectionTitle>
        <View className="bg-card border border-border rounded-2xl overflow-hidden">
          <SettingsRow
            icon={User}
            title={t('Business Profile')}
            onPress={() => alert(t('Business profile coming soon.'))}
          />
          <SettingsRow
            icon={FileText}
            title={t('Billing & Plan')}
            onPress={() => alert(t('Billing coming soon.'))}
          />
          <SettingsRow
            icon={Shield}
            title={t('Privacy & Security')}
            onPress={() => alert(t('Privacy settings coming soon.'))}
          />
          <SettingsRow
            icon={Help}
            title={t('Help & Support')}
            isLast
            onPress={() => alert(t('Support coming soon.'))}
          />
        </View>

        <SectionTitle>{t('Delete Account')}</SectionTitle>
        <DeleteAccountSection />

        {signOutError && <Text className="text-destructive">{signOutError}</Text>}
        <Button
          variant="danger"
          size="lg"
          loading={signingOut}
          onPress={handleSignOut}
          className="w-full mt-2"
        >{t('Sign Out')}</Button>

        <Text className="text-xs text-muted-foreground text-center mt-2">{t('BillMint v1.0 · Made for small businesses 🇮🇳')}</Text>
      </View>
      <Modal visible={showLanguages} animationType="slide" presentationStyle="pageSheet" onRequestClose={closeLanguages}>
        <ScreenWrapper>
          <Header title={t('Choose your language')} onBack={closeLanguages} />
          <View className="px-4">
            <LanguagePicker onSelected={closeLanguages} />
          </View>
        </ScreenWrapper>
      </Modal>
    </ScreenWrapper>
  );
}
