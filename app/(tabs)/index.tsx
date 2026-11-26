import { View, Text, Pressable } from 'react-native';
import { useRouter } from 'expo-router';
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
import { catalogSummary } from '@/lib/catalog';
import { useInvoices, useProducts } from '@/lib/merchant-data';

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
  const router = useRouter();
  const { data: session } = useSession();
  const { data: invoices, loading: loadingInvoices, error: invoiceError } = useInvoices();
  const { data: products, loading: loadingProducts, error: productError } = useProducts();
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
            <Text className="text-xs font-bold text-primary uppercase tracking-[0.6px]">
              BILLMINT
            </Text>
            <Text className="text-2xl font-bold text-foreground">Welcome, {session?.user.name || 'merchant'} 👋</Text>
            <Text className="text-sm text-muted-foreground">{today.toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</Text>
          </View>
          <Pressable
            onPress={() => router.push('/(tabs)/more' as any)}
            className="w-10 h-10 rounded-full bg-muted items-center justify-center active:opacity-80"
          >
            <Settings size={20} color={colors.light.mutedForeground} />
          </Pressable>
        </View>

        {/* Revenue Card */}
        <Card className="bg-primary border-primary gap-4">
          <View>
            <Text className="text-white/80 text-sm font-medium">Today's Sales</Text>
            <Text className="text-white text-4xl font-bold mt-1">
              {invoices ? formatCurrency(revenue) : '—'}
            </Text>
          </View>

          <View className="flex-row justify-between">
            <View className="gap-1">
              <Text className="text-xl font-bold text-white">{invoices ? todaysInvoices.length : '—'}</Text>
              <Text className="text-xs text-white/80">Orders</Text>
            </View>
            <View className="gap-1">
              <Text className="text-xl font-bold text-white">{invoices ? itemsSold : '—'}</Text>
              <Text className="text-xs text-white/80">Items Sold</Text>
            </View>
            <View className="gap-1">
              <Text className="text-xl font-bold text-white">
                {invoices ? formatCurrency(todaysInvoices.length ? revenue / todaysInvoices.length : 0) : '—'}
              </Text>
              <Text className="text-xs text-white/80">Avg Order</Text>
            </View>
          </View>

        </Card>

        {/* Quick Actions */}
        <View className="gap-3">
          <Text className="text-xs font-semibold text-muted-foreground uppercase tracking-[0.6px]">
            Quick Actions
          </Text>
          <View className="flex-row gap-3">
            <QuickActionCard
              label="Scan"
              icon={QrCode}
              bgClass="bg-primary"
              iconBgClass="bg-white/20"
              onPress={() => router.push('/scan' as any)}
            />
            <QuickActionCard
              label="Invoice"
              icon={FileText}
              bgClass="bg-[#059669]"
              iconBgClass="bg-white/20"
              onPress={() => router.push('/(tabs)/cart')}
            />
          </View>
          <View className="flex-row gap-3">
            <QuickActionCard
              label="Add Item"
              icon={Package}
              bgClass="bg-[#f59e0b]"
              iconBgClass="bg-white/20"
              onPress={() => router.push('/inventory/add' as any)}
            />
            <QuickActionCard
              label="Quick Bill"
              icon={Sparkles}
              bgClass="bg-[#f97316]"
              iconBgClass="bg-white/20"
              onPress={() => router.push('/scan/quick-bill')}
            />
          </View>
        </View>

        {/* Low Stock Alert */}
        {lowStockItems.length ? (
          <Pressable onPress={() => router.push('/(tabs)/stock')}>
            <Card className="bg-destructive-light border-destructive/20 flex-row items-center gap-3">
              <View className="w-10 h-10 rounded-full bg-destructive/10 items-center justify-center">
                <Warning size={22} color={colors.light.destructive} />
              </View>
              <View className="flex-1">
                <Text className="text-destructive font-semibold text-sm">
                  {lowStockItems.length} items running low
                </Text>
                <Text className="text-destructive/80 text-xs mt-0.5" numberOfLines={2}>
                  {lowStockItems.map((item) => item.name).join(', ')} need restocking
                </Text>
              </View>
              <ChevronRight size={20} color={colors.light.destructive} />
            </Card>
          </Pressable>
        ) : (
          <Card>
            <Text className="text-muted-foreground text-sm">
              {productError ?? (loadingProducts ? 'Loading stock…' : products?.length ? 'No low-stock items.' : 'Add an item to track stock.')}
            </Text>
          </Card>
        )}

        {/* AI Assistant */}
        <Pressable
          onPress={() => router.push('/inventory/add' as any)}
          className="active:opacity-90"
        >
          <Card className="gap-3 border-primary/20">
            <View className="flex-row items-center justify-between">
              <View className="flex-row items-center gap-2">
                <View className="w-8 h-8 rounded-full bg-primary-light items-center justify-center">
                  <Sparkles size={16} color={colors.light.primary} />
                </View>
                <Text className="text-base font-bold text-foreground">AI Assistant</Text>
              </View>
              <Badge variant="success">New</Badge>
            </View>
            <Text className="text-muted-foreground text-sm leading-5">
              “Add 50 Banarasi kurtis in size L and XL at ₹1200 cost, ₹2499 selling price.”
            </Text>
            <View className="flex-row items-center gap-1">
              <Text className="text-primary text-sm font-semibold">
                Update inventory with natural language
              </Text>
              <ChevronRight size={16} color={colors.light.primary} />
            </View>
          </Card>
        </Pressable>

        {/* Recent Invoices */}
        <View className="gap-3">
          <View className="flex-row items-center justify-between">
            <Text className="text-xs font-semibold text-muted-foreground uppercase tracking-[0.6px]">
              Recent Invoices
            </Text>
            <Pressable onPress={() => router.push('/invoices')}>
              <Text className="text-primary text-sm font-semibold">See all</Text>
            </Pressable>
          </View>

          <Card className="p-0 overflow-hidden">
            {!recentInvoices.length && (
              <Text className="p-4 text-muted-foreground">
                {invoiceError ?? (loadingInvoices ? 'Loading invoices…' : 'No invoices yet.')}
              </Text>
            )}
            {recentInvoices.map((invoice, index) => {
              const customerName = invoice.customer?.name ?? 'Walk-in customer';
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
                    <Badge
                      variant={invoice.status === 'paid' ? 'success' : 'primary'}
                      className="capitalize"
                    >
                      {invoice.status}
                    </Badge>
                  </View>
                </Pressable>
              );
            })}
          </Card>
        </View>
      </View>
    </ScreenWrapper>
  );
}
