import { useMemo } from 'react';
import { View, Text } from 'react-native';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { SvgXml } from 'react-native-svg';
import { InvoiceShare } from '@/components/InvoiceShare';
import { InvoiceStatusBadge } from '@/components/InvoiceStatusBadge';
import { ScreenWrapper } from '@/components/ui/ScreenWrapper';
import { Header } from '@/components/ui/Header';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Check } from '@/components/ui/icons';
import { formatCurrency } from '@/constants/catalog';
import { useSession } from '@/lib/auth';
import { useBillingSession } from '@/lib/billing-session';
import { invoiceGstRows } from '@/lib/gst';
import { useInvoice, useShopUpiId } from '@/lib/merchant-data';
import { invoiceUpiPaymentUri } from '@/lib/upi';
import { upiQrSvg } from '@/lib/upi-qr';
import { useLanguage } from '@/components/providers/LanguageProvider';
import { formatDate } from '@/lib/i18n';

export default function InvoiceSuccessScreen() {
  const { language, t } = useLanguage();
  const router = useRouter();
  const { id, source } = useLocalSearchParams<{ id?: string; source?: string }>();
  const { data: invoice, error, loading, refresh } = useInvoice(id);
  const { owner, online } = useBillingSession();
  const { data: session } = useSession();
  const { data: upiId, loading: loadingUpiId, error: upiError, refresh: refreshUpiId } = useShopUpiId();
  const issuer = session?.user.id === owner ? session?.user.name : undefined;
  const paymentUri = online && invoice && !invoice.pendingSync && !loading && !error
    ? invoiceUpiPaymentUri(upiId, issuer, invoice) : null;
  const paymentQr = useMemo(() => upiQrSvg(paymentUri), [paymentUri]);

  function handleBackHome() {
    router.dismissTo('/(tabs)');
  }

  return (
    <ScreenWrapper className="bg-background">
      <Header title={t('Saved Invoice')} onBack={source === 'history' ? undefined : handleBackHome} />

      <View className="px-4 py-6 gap-4">
        {invoice ? (
          <>
            <Card className="items-center gap-3">
              <View className="w-16 h-16 rounded-full bg-primary items-center justify-center">
                <Check size={30} color="#fff" />
              </View>
              <Text className={`text-center font-bold text-foreground ${invoice.pendingSync ? 'text-base' : 'text-2xl'}`}>
                {invoice.invoiceNumber}
              </Text>
              {invoice.pendingSync
                ? <Text className="text-amber-900">{t('Saved on this device · Not synced')}</Text>
                : <InvoiceStatusBadge status={invoice.status} className="self-center" />}
              {invoice.pendingSyncError && <Text className="text-center text-destructive">{invoice.pendingSyncError}</Text>}
              <Text className="text-base text-muted-foreground">{invoice.customer?.name ?? t('Walk-in customer')}</Text>
              <Text className="text-muted-foreground text-sm">
                {formatDate(language, new Date(invoice.issueDate), { day: 'numeric', month: 'short', year: 'numeric' })}
              </Text>
            </Card>

            <Card className="gap-3">
              {invoice.items.map((item) => {
                const size = item.metadata?.size;
                return (
                  <View key={item.id} className="flex-row items-center gap-3">
                    <View className="flex-1">
                      <Text className="text-foreground font-semibold">
                        {item.description}{typeof size === 'string' && size !== 'Default' ? ` · ${size}` : ''}
                      </Text>
                      <Text className="text-muted-foreground text-sm">{item.quantity} × {formatCurrency(item.unitPrice)}</Text>
                    </View>
                    <Text className="font-semibold text-foreground">{formatCurrency(item.total)}</Text>
                  </View>
                );
              })}
              <View className="gap-1 border-t border-border pt-3">
                <View className="flex-row justify-between">
                  <Text className="text-muted-foreground">{t('Subtotal')}</Text>
                  <Text className="text-foreground">{formatCurrency(invoice.subtotal)}</Text>
                </View>
                {typeof invoice.metadata?.discountAmount === 'number' && invoice.metadata.discountAmount > 0 && (
                  <View className="flex-row justify-between">
                    <Text className="text-muted-foreground">{t('Discount')}</Text>
                    <Text className="text-foreground">−{formatCurrency(invoice.metadata.discountAmount)}</Text>
                  </View>
                )}
                {invoiceGstRows(invoice).map(([label, amount]) => (
                  <View key={label} className="flex-row justify-between">
                    <Text className="text-muted-foreground">{label}</Text>
                    <Text className="text-foreground">{formatCurrency(amount)}</Text>
                  </View>
                ))}
              </View>
              <View className="flex-row justify-between border-t border-border pt-3">
                <Text className="text-foreground font-bold">{t('Total')}</Text>
                <Text className="text-primary text-xl font-bold">{formatCurrency(invoice.total)}</Text>
              </View>
              {Boolean(invoice.balanceDue) && (
                <>
                  <View className="flex-row justify-between">
                    <Text className="text-muted-foreground">{t('Paid')}</Text>
                    <Text className="text-foreground">{formatCurrency(invoice.paidAmount ?? 0)}</Text>
                  </View>
                  <View className="flex-row justify-between">
                    <Text className="font-semibold text-foreground">{t('Udhaar balance due')}</Text>
                    <Text className="font-semibold text-primary">{formatCurrency(invoice.balanceDue ?? 0)}</Text>
                  </View>
                </>
              )}
            </Card>
            {paymentQr && (
              <Card className="items-center gap-2">
                <Text className="font-semibold text-foreground">{t('Scan to pay with UPI')}</Text>
                <View accessible accessibilityRole="image" accessibilityLabel={t('UPI payment QR code for invoice {invoiceNumber}', { invoiceNumber: invoice.invoiceNumber })}>
                  <SvgXml xml={paymentQr} override={{ width: 200, height: 200 }} />
                </View>
                <Text className="text-center text-muted-foreground">{upiId}</Text>
              </Card>
            )}
            {online && upiError && (
              <Card className="gap-2">
                <Text className="text-sm text-muted-foreground">{t('Could not load UPI payment details.')}</Text>
                <Button onPress={refreshUpiId} variant="outline" size="sm">{t('Retry')}</Button>
              </Card>
            )}
            {!invoice.pendingSync && <InvoiceShare key={invoice.id} invoice={invoice} issuer={issuer}
              paymentQr={paymentQr} loadingPayment={loadingUpiId} onSent={refresh} />}
          </>
        ) : (
          <Text className="text-muted-foreground text-center">
            {error ?? (loading ? t('Loading invoice…') : t('Invoice not found.'))}
          </Text>
        )}
        <Button onPress={handleBackHome} variant="success" size="lg">{t('Back to Home')}</Button>
      </View>
    </ScreenWrapper>
  );
}
