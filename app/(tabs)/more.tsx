import { useState } from 'react';
import { useRouter } from 'expo-router';
import { View, Text, Pressable, Modal } from 'react-native';
import { ScreenWrapper } from '@/components/ui/ScreenWrapper';
import { Header } from '@/components/ui/Header';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { LanguagePicker } from '@/components/LanguagePicker';
import {
  ChevronRight,
  Settings,
  Sparkles,
  FileText,
  Chart,
  Barcode,
  Package,
  Users,
  Star,
  Globe,
} from '@/components/ui/icons';
import { colors } from '@/constants/colors';
import { signOut, useSession } from '@/lib/auth';
import { useBillingSession, useShopPermissions } from '@/lib/billing-session';
import { allowBillingSignOut } from '@/lib/offline-billing';
import { languages, type Message } from '@/lib/i18n';
import type { ShopPermissions } from '@/lib/shop-access';
import { useCartStore } from '@/store/cartStore';
import { useLanguage } from '@/components/providers/LanguageProvider';

type MenuItem = {
  icon: typeof Settings;
  title: Message;
  subtitle?: Message;
  route?: string | { pathname: string; params: Record<string, string> };
  badge?: Message;
  themeDots?: string[];
  iconBg: string;
  iconColor: string;
  visible: (permissions: ShopPermissions) => boolean;
};

const menuItems: MenuItem[] = [
  {
    icon: Settings,
    title: 'App Theme',
    subtitle: 'Mint Fresh',
    themeDots: [colors.light.primary, colors.light.success, colors.light.warning],
    iconBg: colors.light.primaryLight,
    iconColor: colors.light.primary,
    visible: (p) => p.canManageShop,
  },
  {
    icon: Sparkles,
    title: 'AI Assistant',
    subtitle: 'Prefill the Add Item form on your device',
    route: { pathname: '/inventory/add', params: { mode: 'ai' } },
    badge: 'New',
    iconBg: colors.light.primaryLight,
    iconColor: colors.light.primary,
    visible: (p) => p.canInventory,
  },
  {
    icon: FileText,
    title: 'Invoices & Bills',
    route: '/invoices',
    iconBg: '#f0fdfa',
    iconColor: '#0d9488',
    visible: (p) => p.canBill,
  },
  {
    icon: Users,
    title: 'Udhaar',
    subtitle: 'Customer balances and payment reminders',
    route: '/udhaar',
    iconBg: '#f0fdfa',
    iconColor: '#0d9488',
    visible: (p) => p.canBill,
  },
  {
    icon: Package,
    title: 'Marketplace Sync',
    subtitle: 'Sync stock with Amazon & Myntra',
    route: '/marketplaces',
    badge: 'New',
    iconBg: '#f0fdfa',
    iconColor: '#0d9488',
    visible: (p) => p.canManageMarketplaces,
  },
  {
    icon: Chart,
    title: 'Reports & Analytics',
    subtitle: 'Daily and monthly sales',
    route: '/reports',
    iconBg: '#eff6ff',
    iconColor: '#3b82f6',
    visible: (p) => p.canViewReports,
  },
  {
    icon: Barcode,
    title: 'Barcode Scanner',
    subtitle: 'Quick scan to add or find',
    route: '/scan',
    iconBg: '#f5f3ff',
    iconColor: '#8b5cf6',
    visible: (p) => p.canBill || p.canInventory,
  },
  {
    icon: Package,
    title: 'Categories',
    subtitle: 'Manage product categories',
    iconBg: '#fff7ed',
    iconColor: '#f97316',
    visible: (p) => p.canManageShop,
  },
  {
    icon: Users,
    title: 'Vendors',
    subtitle: 'Track suppliers & purchases',
    iconBg: '#fef2f2',
    iconColor: '#ef4444',
    visible: (p) => p.canManageShop,
  },
  {
    icon: Settings,
    title: 'Settings',
    route: '/settings',
    iconBg: '#f1f5f9',
    iconColor: '#64748b',
    visible: (p) => p.canManageShop,
  },
  {
    icon: Star,
    title: 'Upgrade to Pro',
    subtitle: 'Unlock advanced features',
    iconBg: '#fffbeb',
    iconColor: '#d97706',
    visible: (p) => p.canManageShop,
  },
];

function ProfileCard() {
  const { t } = useLanguage();
  const router = useRouter();
  const { data: session } = useSession();
  const { shop, permissions } = useShopPermissions();
  const name = session?.user.name ?? t('Merchant');
  const roleLabel = shop?.role === 'staff'
    ? (permissions.canBill && permissions.canInventory
      ? t('Staff · Billing & Inventory')
      : permissions.canBill
        ? t('Staff · Billing')
        : t('Staff · Inventory'))
    : t('Owner');

  return (
    <Pressable
      onPress={permissions.canManageShop ? () => router.push('/settings') : undefined}
      disabled={!permissions.canManageShop}
      className="flex-row items-center gap-4 bg-card border border-border rounded-2xl p-4 active:opacity-90"
    >
      <View className="w-14 h-14 rounded-full bg-primary items-center justify-center">
        <Text className="text-white text-xl font-bold">{name.charAt(0).toUpperCase()}</Text>
      </View>
      <View className="flex-1 gap-1">
        <Text className="text-base font-bold text-foreground">{shop?.shopName ?? name}</Text>
        <Text className="text-sm text-muted-foreground">{session?.user.email}</Text>
        <View className="flex-row">
          <Badge variant={shop?.role === 'staff' ? 'secondary' : 'success'}>{roleLabel}</Badge>
        </View>
      </View>
      {permissions.canManageShop && <ChevronRight size={20} color={colors.light.mutedForeground} />}
    </Pressable>
  );
}

function MenuRow({
  icon: Icon,
  title,
  subtitle,
  badge,
  themeDots,
  iconBg,
  iconColor,
  isLast,
  onPress,
}: {
  icon: typeof Settings;
  title: string;
  subtitle?: string;
  badge?: string;
  themeDots?: string[];
  iconBg: string;
  iconColor: string;
  isLast?: boolean;
  onPress?: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      className={`flex-row items-center gap-4 py-3.5 active:opacity-80 ${
        isLast ? '' : 'border-b border-border'
      }`}
    >
      <View
        className="w-10 h-10 rounded-xl items-center justify-center"
        style={{ backgroundColor: iconBg }}
      >
        <Icon size={20} color={iconColor} />
      </View>
      <View className="flex-1 gap-0.5">
        <View className="flex-row items-center gap-2">
          <Text className="text-base font-semibold text-foreground">{title}</Text>
          {badge && <Badge variant="success">{badge}</Badge>}
        </View>
        {subtitle && !themeDots && (
          <Text className="text-sm text-muted-foreground">{subtitle}</Text>
        )}
        {themeDots && (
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
            <Text className="text-sm text-muted-foreground">{subtitle}</Text>
          </View>
        )}
      </View>
      <ChevronRight size={20} color={colors.light.mutedForeground} />
    </Pressable>
  );
}

export default function MoreScreen() {
  const { language, t } = useLanguage();
  const router = useRouter();
  const { owner } = useBillingSession();
  const { permissions } = useShopPermissions();
  const [showLanguages, setShowLanguages] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [signOutError, setSignOutError] = useState<string>();

  const visibleItems = menuItems.filter((item) => item.visible(permissions));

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

  return (
    <ScreenWrapper>
      <View className="gap-4 px-4 pt-2 pb-6">
        <Header title={t('More')} showBack={false} />
        <Text className="text-sm text-muted-foreground -mt-2 mb-2">{t('Features & settings')}</Text>

        <ProfileCard />

        <View className="bg-card border border-border rounded-2xl px-4">
          {visibleItems.map((item, index) => (
            <MenuRow
              key={item.title}
              {...item}
              title={t(item.title)}
              subtitle={item.subtitle && t(item.subtitle)}
              badge={item.badge && t(item.badge)}
              isLast={permissions.canManageShop && index === visibleItems.length - 1}
              onPress={
                item.route
                  ? () => router.push(item.route as any)
                  : item.title === 'Upgrade to Pro'
                  ? () => alert(t('Upgrade flow coming soon.'))
                  : () => alert(t('{title} coming soon.', { title: t(item.title) }))
              }
            />
          ))}
          {!permissions.canManageShop && (
            <MenuRow
              icon={Globe}
              title={t('Language')}
              subtitle={languages.find(({ code }) => code === language)?.nativeName}
              iconBg="#f0fdfa"
              iconColor="#0d9488"
              isLast
              onPress={() => setShowLanguages(true)}
            />
          )}
        </View>

        {!permissions.canManageShop && (
          <>
            {signOutError && <Text className="text-destructive text-sm">{signOutError}</Text>}
            <Button
              variant="danger"
              size="lg"
              loading={signingOut}
              onPress={handleSignOut}
              className="w-full"
            >
              {t('Sign Out')}
            </Button>
          </>
        )}

        <Text className="text-xs text-muted-foreground text-center mt-2">{t('BillMint v1.0 · Free for 1st year')}</Text>
      </View>

      <Modal visible={showLanguages} animationType="slide" presentationStyle="pageSheet" onRequestClose={() => setShowLanguages(false)}>
        <ScreenWrapper>
          <Header title={t('Choose your language')} onBack={() => setShowLanguages(false)} />
          <View className="px-4">
            <LanguagePicker onSelected={() => setShowLanguages(false)} />
          </View>
        </ScreenWrapper>
      </Modal>
    </ScreenWrapper>
  );
}
