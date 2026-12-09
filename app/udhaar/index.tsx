import { useRouter } from 'expo-router';
import { Pressable, Text, View } from 'react-native';
import { Button } from '@/components/ui/Button';
import { Header } from '@/components/ui/Header';
import { ScreenWrapper } from '@/components/ui/ScreenWrapper';
import { formatCurrency } from '@/constants/catalog';
import { useBillingSession } from '@/lib/billing-session';
import { useUdhaarCustomers } from '@/lib/merchant-data';
import type { UdhaarSummary } from '@/lib/udhaar';
import { useLanguage } from '@/components/providers/LanguageProvider';

function CustomerRow({ customer }: { customer: UdhaarSummary }) {
  const { t } = useLanguage();
  const router = useRouter();
  return (
    <Pressable accessibilityRole="button"
      className="flex-row items-center gap-3 rounded-2xl border border-border bg-card px-4 py-3 active:opacity-80"
      onPress={() => router.push({ pathname: '/udhaar/[id]', params: { id: customer.id } })}>
      <View className="flex-1">
        <Text className="font-semibold text-foreground">{customer.name}</Text>
        {customer.phone && <Text className="text-sm text-muted-foreground">{customer.phone}</Text>}
      </View>
      <Text className="font-bold text-primary">
        {customer.balanceDue > 0 ? formatCurrency(customer.balanceDue) : t('Settled')}
      </Text>
    </Pressable>
  );
}

export default function UdhaarScreen() {
  const { t } = useLanguage();
  const { online } = useBillingSession();
  const { data, error, loading, refresh, pendingCount } = useUdhaarCustomers();
  const pending = data?.filter((customer) => customer.balanceDue > 0);
  const settled = data?.filter((customer) => customer.balanceDue === 0);

  return (
    <ScreenWrapper>
      <Header title={t('Udhaar')} />
      <View className="gap-3 px-4 py-4">
        {pendingCount > 0 && (
          <Text className="text-sm text-amber-900">
            {pendingCount === 1 ? t('One udhaar invoice is waiting to sync and not included yet.')
              : t('{count} udhaar invoices are waiting to sync and not included yet.', { count: pendingCount })}
          </Text>
        )}
        {!online ? <Text className="text-muted-foreground">{t('Reconnect to view current udhaar balances.')}</Text>
          : loading ? <Text className="text-muted-foreground">{t('Loading udhaar balances…')}</Text>
          : error ? (
            <>
              <Text className="text-destructive">{error}</Text>
              <Button variant="outline" onPress={refresh}>{t('Try again')}</Button>
            </>
          ) : (
            <>
              <Text className="text-lg font-bold text-foreground">{t('Pending balances')}</Text>
              {pending?.length
                ? pending.map((customer) => <CustomerRow key={customer.id} customer={customer} />)
                : <Text className="text-muted-foreground">{t('No pending udhaar balances.')}</Text>}
              {!!settled?.length && (
                <>
                  <Text className="mt-3 text-lg font-bold text-foreground">{t('Settled customers')}</Text>
                  {settled.map((customer) => <CustomerRow key={customer.id} customer={customer} />)}
                </>
              )}
            </>
          )}
      </View>
    </ScreenWrapper>
  );
}
