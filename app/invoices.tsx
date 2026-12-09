import { useRouter } from 'expo-router';
import { Pressable, Text, View } from 'react-native';
import { InvoiceStatusBadge } from '@/components/InvoiceStatusBadge';
import { Card } from '@/components/ui/Card';
import { Header } from '@/components/ui/Header';
import { ScreenWrapper } from '@/components/ui/ScreenWrapper';
import { formatCurrency } from '@/constants/catalog';
import { useInvoices } from '@/lib/merchant-data';
import { useLanguage } from '@/components/providers/LanguageProvider';
import { formatDate } from '@/lib/i18n';

export default function InvoicesScreen() {
  const { language, t } = useLanguage();
  const router = useRouter();
  const { data: invoices, error, loading } = useInvoices();

  return (
    <ScreenWrapper className="bg-background">
      <Header title={t('Invoices & Bills')} />
      <View className="gap-3 px-4 py-4">
        {!invoices?.length && (
          <Text className="text-center text-muted-foreground py-6">
            {error ?? (loading ? t('Loading invoices…') : t('No invoices yet.'))}
          </Text>
        )}
        {invoices?.map((invoice) => (
          <Pressable key={invoice.id} onPress={() => router.push({
            pathname: '/invoice/success',
            params: { id: invoice.id, source: 'history' },
          })}>
            <Card className="flex-row items-center justify-between gap-4">
              <View className="flex-1 gap-1">
                <Text className="font-semibold text-foreground">{invoice.invoiceNumber}</Text>
                <Text className="text-sm text-muted-foreground" numberOfLines={1}>
                  {invoice.customer?.name ?? t('Walk-in customer')}
                </Text>
                <Text className="text-xs text-muted-foreground">
                  {formatDate(language, new Date(invoice.issueDate))}
                </Text>
              </View>
              <View className="items-end gap-1">
                <Text className="font-bold text-foreground">{formatCurrency(invoice.total)}</Text>
                {invoice.pendingSync
                  ? <Text className="text-amber-900">{t('Not synced')}</Text>
                  : <InvoiceStatusBadge status={invoice.status} />}
              </View>
            </Card>
          </Pressable>
        ))}
      </View>
    </ScreenWrapper>
  );
}
