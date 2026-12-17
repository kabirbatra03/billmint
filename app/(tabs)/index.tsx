import { View, Text, Pressable } from 'react-native';
import { useRouter } from 'expo-router';
import { InvoiceStatusBadge } from '@/components/InvoiceStatusBadge';
import { ScreenWrapper } from '@/components/ui/ScreenWrapper';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import {
  Settings,
  QrCode,
  FileText,
  Package,
  Sparkles,
  Warning,
  ChevronRight,
} from '@/components/ui/icons';
import { colors } from '@/constants/colors';
import { formatCurrency } from '@/constants/catalog';
import { useSession } from '@/lib/auth';
import { useShopPermissions } from '@/lib/billing-session';
import { catalogSummary } from '@/lib/catalog';
import { useInvoices, useProducts } from '@/lib/merchant-data';
import { useLanguage } from '@/components/providers/LanguageProvider';
import { formatDate } from '@/lib/i18n';

function QuickActionCard({
  label,
  icon: Icon,
  bgClass,
  iconBgClass,
  onPress,
}: {
  label: string;
  icon: typeof QrCode;
  bgClass: string;
  iconBgClass: string;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      className={`flex-1 rounded-2xl p-4 gap-3 active:opacity-90 ${bgClass}`}
    >
      <View className={`w-10 h-10 rounded-xl items-center justify-center ${iconBgClass}`}>
        <Icon size={22} color="#fff" />
      </View>
      <Text className="text-white font-semibold text-sm">{label}</Text>
    </Pressable>
  );
}

export default function HomeScreen() {
  const { language, t } = useLanguage();
  const router = useRouter();
  const { data: session } = useSession();
  const { shop, permissions } = useShopPermissions();
  const { data: invoices, loading: loadingInvoices, error: invoiceError } = useInvoices();
  const { data: products, loading: loadingProducts, error: productError } = useProducts();
  const canScan = permissions.canBill || permissions.canInventory;
  const today = new Date();
  const recentInvoices = (invoices ?? []).slice(0, 5);
  const todaysInvoices = (invoices ?? []).filter((invoice) => invoice.status !== 'cancelled' &&
    new Date(invoice.issueDate).toDateString() === today.toDateString());
  const revenue = todaysInvoices.reduce((sum, invoice) => sum + invoice.total, 0);
  const itemsSold = todaysInvoices.reduce((sum, invoice) =>
    sum + invoice.items.reduce((quantity, item) => quantity + item.quantity, 0), 0);
  const lowStockItems = (products ?? []).map(catalogSummary).filter((product) => product.lowStock);

  return (
    <ScreenWrapper contentClassName="pb-28">
      <View className="px-4 pt-2 pb-6 gap-5">
        {/* Header */}
        <View className="flex-row items-start justify-between">
          <View className="flex-1 gap-1">
            <View className="flex-row items-center gap-2">
              <Text className="text-xs font-bold text-primary uppercase tracking-[0.6px]">
                {shop?.shopName || 'BILLMINT'}
              </Text>
              {shop?.role === 'staff' && <Badge variant="secondary">{t('Staff')}</Badge>}
            </View>
            <Text className="text-2xl font-bold text-foreground">{t('Welcome, {name} 👋', { name: session?.user.name || t('merchant') })}</Text>
            <Text className="text-sm text-muted-foreground">{formatDate(language, today, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</Text>
          </View>
          {permissions.canManageShop && (
            <Pressable
              onPress={() => router.push('/settings' as any)}
              className="w-10 h-10 rounded-full bg-muted items-center justify-center active:opacity-80"
            >
              <Settings size={20} color={colors.light.mutedForeground} />
            </Pressable>
          )}
        </View>

        {/* Revenue Card (Owner only) */}
        {permissions.canViewReports && (
          <Card className="bg-primary border-primary gap-4">
            <View>
              <Text className="text-white/80 text-sm font-medium">{t('Today\'s Sales')}</Text>
              <Text className="text-white text-4xl font-bold mt-1">
                {invoices ? formatCurrency(revenue) : '—'}
              </Text>
            </View>

            <View className="flex-row justify-between">
              <View className="gap-1">
                <Text className="text-xl font-bold text-white">{invoices ? todaysInvoices.length : '—'}</Text>
                <Text className="text-xs text-white/80">{t('Orders')}</Text>
              </View>
              <View className="gap-1">
                <Text className="text-xl font-bold text-white">{invoices ? itemsSold : '—'}</Text>
                <Text className="text-xs text-white/80">{t('Items Sold')}</Text>
              </View>
              <View className="gap-1">
                <Text className="text-xl font-bold text-white">
                  {invoices ? formatCurrency(todaysInvoices.length ? revenue / todaysInvoices.length : 0) : '—'}
                </Text>
                <Text className="text-xs text-white/80">{t('Avg Order')}</Text>
              </View>
            </View>

          </Card>
        )}

        {/* Quick Actions */}
        <View className="gap-3">
          <Text className="text-xs font-semibold text-muted-foreground uppercase tracking-[0.6px]">{t('Quick Actions')}</Text>
          {(canScan || permissions.canBill) && (
            <View className="flex-row gap-3">
              {canScan && (
                <QuickActionCard
                  label={t('Scan')}
                  icon={QrCode}
                  bgClass="bg-primary"
                  iconBgClass="bg-white/20"
                  onPress={() => router.push('/scan' as any)}
                />
              )}
              {permissions.canBill && (
                <QuickActionCard
                  label={t('Invoice')}
                  icon={FileText}
                  bgClass="bg-[#059669]"
                  iconBgClass="bg-white/20"
                  onPress={() => router.push('/(tabs)/cart')}
                />
              )}
            </View>
          )}
          {(permissions.canInventory || permissions.canBill) && (
            <View className="flex-row gap-3">
              {permissions.canInventory && (
                <QuickActionCard
                  label={t('Add Item')}
                  icon={Package}
                  bgClass="bg-[#f59e0b]"
                  iconBgClass="bg-white/20"
                  onPress={() => router.push('/inventory/add' as any)}
                />
              )}
              {permissions.canBill && (
                <QuickActionCard
                  label={t('Quick Bill')}
                  icon={Sparkles}
                  bgClass="bg-[#f97316]"
                  iconBgClass="bg-white/20"
                  onPress={() => router.push('/scan/quick-bill')}
                />
              )}
            </View>
          )}
        </View>

        {/* Low Stock Alert */}
        {permissions.canInventory && (lowStockItems.length ? (
          <Pressable onPress={() => router.push('/(tabs)/stock')}>
            <Card className="bg-destructive-light border-destructive/20 flex-row items-center gap-3">
              <View className="w-10 h-10 rounded-full bg-destructive/10 items-center justify-center">
                <Warning size={22} color={colors.light.destructive} />
              </View>
              <View className="flex-1">
                <Text className="text-destructive font-semibold text-sm">{t('{length} items running low', { length: lowStockItems.length })}</Text>
                <Text className="text-destructive/80 text-xs mt-0.5" numberOfLines={2}>{t('{value1} need restocking', { value1: lowStockItems.map((item) => item.name).join(', ') })}</Text>
              </View>
              <ChevronRight size={20} color={colors.light.destructive} />
            </Card>
          </Pressable>
        ) : (
          <Card>
            <Text className="text-muted-foreground text-sm">
              {productError ?? (loadingProducts ? t('Loading stock…') : products?.length ? t('No low-stock items.') : t('Add an item to track stock.'))}
            </Text>
          </Card>
        ))}

        {/* AI Assistant */}
        {permissions.canInventory && (
          <Pressable
            onPress={() => router.push({ pathname: '/inventory/add', params: { mode: 'ai' } })}
            className="active:opacity-90"
          >
            <Card className="gap-3 border-primary/20">
              <View className="flex-row items-center justify-between">
                <View className="flex-row items-center gap-2">
                  <View className="w-8 h-8 rounded-full bg-primary-light items-center justify-center">
                    <Sparkles size={16} color={colors.light.primary} />
                  </View>
                  <Text className="text-base font-bold text-foreground">{t('AI Assistant')}</Text>
                </View>
                <Badge variant="success">{t('New')}</Badge>
              </View>
              <Text className="text-muted-foreground text-sm leading-5">{t('“Banarasi kurtis, sizes L and XL, qty 25 each, cost ₹1200, price ₹2499.”')}</Text>
              <View className="flex-row items-center gap-1">
                <Text className="text-primary text-sm font-semibold">{t('Prefill the Add Item form from a description')}</Text>
                <ChevronRight size={16} color={colors.light.primary} />
              </View>
            </Card>
          </Pressable>
        )}

        {/* Recent Invoices */}
        {permissions.canBill && (
          <View className="gap-3">
            <View className="flex-row items-center justify-between">
              <Text className="text-xs font-semibold text-muted-foreground uppercase tracking-[0.6px]">{t('Recent Invoices')}</Text>
              <Pressable onPress={() => router.push('/invoices')}>
                <Text className="text-primary text-sm font-semibold">{t('See all')}</Text>
              </Pressable>
            </View>

            <Card className="p-0 overflow-hidden">
              {!recentInvoices.length && (
                <Text className="p-4 text-muted-foreground">
                  {invoiceError ?? (loadingInvoices ? t('Loading invoices…') : t('No invoices yet.'))}
                </Text>
              )}
              {recentInvoices.map((invoice, index) => {
                const customerName = invoice.customer?.name ?? t('Walk-in customer');
                const initial = customerName.charAt(0).toUpperCase();
                const isLast = index === recentInvoices.length - 1;
                return (
                  <Pressable
                    key={invoice.id}
                    onPress={() => router.push({ pathname: '/invoice/success', params: { id: invoice.id } })}
                    className={`flex-row items-center justify-between p-4 ${
                      !isLast ? 'border-b border-border' : ''
                    }`}
                  >
                    <View className="flex-row items-center gap-3">
                      <View className="w-10 h-10 rounded-full bg-primary-light items-center justify-center">
                        <Text className="text-primary font-bold text-base">{initial}</Text>
                      </View>
                      <View>
                        <Text className="text-foreground font-semibold text-sm">
                          {customerName}
                        </Text>
                        <Text className="text-muted-foreground text-xs">{invoice.invoiceNumber}</Text>
                      </View>
                    </View>
                    <View className="items-end gap-1">
                      <Text className="text-foreground font-bold text-sm">
                        {formatCurrency(invoice.total)}
                      </Text>
                      <InvoiceStatusBadge status={invoice.status} />
                    </View>
                  </Pressable>
                );
              })}
            </Card>
          </View>
        )}
      </View>
    </ScreenWrapper>
  );
}
