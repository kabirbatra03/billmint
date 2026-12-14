import { useRouter } from 'expo-router';
import { View, Text, Pressable } from 'react-native';
import { ScreenWrapper } from '@/components/ui/ScreenWrapper';
import { Header } from '@/components/ui/Header';
import { Badge } from '@/components/ui/Badge';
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
} from '@/components/ui/icons';
import { colors } from '@/constants/colors';
import { useSession } from '@/lib/auth';
import { useLanguage } from '@/components/providers/LanguageProvider';
import type { Message } from '@/lib/i18n';

type MenuItem = {
  icon: typeof Settings;
  title: Message;
  subtitle?: Message;
  route?: string | { pathname: string; params: Record<string, string> };
  badge?: Message;
  themeDots?: string[];
  iconBg: string;
  iconColor: string;
};

const menuItems: MenuItem[] = [
  {
    icon: Settings,
    title: 'App Theme',
    subtitle: 'Mint Fresh',
    themeDots: [colors.light.primary, colors.light.success, colors.light.warning],
    iconBg: colors.light.primaryLight,
    iconColor: colors.light.primary,
  },
  {
    icon: Sparkles,
    title: 'AI Assistant',
    subtitle: 'Prefill the Add Item form on your device',
    route: { pathname: '/inventory/add', params: { mode: 'ai' } },
    badge: 'New',
    iconBg: colors.light.primaryLight,
    iconColor: colors.light.primary,
  },
  { icon: FileText, title: 'Invoices & Bills', route: '/invoices', iconBg: '#f0fdfa', iconColor: '#0d9488' },
  { icon: Users, title: 'Udhaar', subtitle: 'Customer balances and payment reminders', route: '/udhaar', iconBg: '#f0fdfa', iconColor: '#0d9488' },
  { icon: Package, title: 'Marketplace Sync', subtitle: 'Sync stock with Amazon & Myntra', route: '/marketplaces', badge: 'New', iconBg: '#f0fdfa', iconColor: '#0d9488' },
  { icon: Chart, title: 'Reports & Analytics', subtitle: 'Daily and monthly sales', route: '/reports', iconBg: '#eff6ff', iconColor: '#3b82f6' },
  { icon: Barcode, title: 'Barcode Scanner', subtitle: 'Quick scan to add or find', route: '/scan', iconBg: '#f5f3ff', iconColor: '#8b5cf6' },
  { icon: Package, title: 'Categories', subtitle: 'Manage product categories', iconBg: '#fff7ed', iconColor: '#f97316' },
  { icon: Users, title: 'Vendors', subtitle: 'Track suppliers & purchases', iconBg: '#fef2f2', iconColor: '#ef4444' },
  { icon: Settings, title: 'Settings', route: '/settings', iconBg: '#f1f5f9', iconColor: '#64748b' },
  { icon: Star, title: 'Upgrade to Pro', subtitle: 'Unlock advanced features', iconBg: '#fffbeb', iconColor: '#d97706' },
];

function ProfileCard() {
  const { t } = useLanguage();
  const router = useRouter();
  const { data: session } = useSession();
  const name = session?.user.name ?? t('Merchant');
  return (
    <Pressable
      onPress={() => router.push('/settings')}
      className="flex-row items-center gap-4 bg-card border border-border rounded-2xl p-4 active:opacity-90"
    >
      <View className="w-14 h-14 rounded-full bg-primary items-center justify-center">
        <Text className="text-white text-xl font-bold">{name.charAt(0).toUpperCase()}</Text>
      </View>
      <View className="flex-1 gap-0.5">
        <Text className="text-base font-bold text-foreground">{name}</Text>
        <Text className="text-sm text-muted-foreground">{session?.user.email}</Text>
      </View>
      <ChevronRight size={20} color={colors.light.mutedForeground} />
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
  const { t } = useLanguage();
  const router = useRouter();

  return (
    <ScreenWrapper>
      <View className="gap-4 px-4 pt-2 pb-6">
        <Header title={t('More')} showBack={false} />
        <Text className="text-sm text-muted-foreground -mt-2 mb-2">{t('Features & settings')}</Text>

        <ProfileCard />

        <View className="bg-card border border-border rounded-2xl px-4">
          {menuItems.map((item, index) => (
            <MenuRow
              key={index}
              {...item}
              title={t(item.title)}
              subtitle={item.subtitle && t(item.subtitle)}
              badge={item.badge && t(item.badge)}
              isLast={index === menuItems.length - 1}
              onPress={
                item.route
                  ? () => router.push(item.route as any)
                  : item.title === 'Upgrade to Pro'
                  ? () => alert(t('Upgrade flow coming soon.'))
                  : () => alert(t('{title} coming soon.', { title: t(item.title) }))
              }
            />
          ))}
        </View>

        <Text className="text-xs text-muted-foreground text-center mt-2">{t('BillMint v1.0 · Free for 1st year')}</Text>
      </View>
    </ScreenWrapper>
  );
}
