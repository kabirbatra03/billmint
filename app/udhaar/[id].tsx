import { useRef, useState } from 'react';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Keyboard, Linking, Platform, Share, Text, View } from 'react-native';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Header } from '@/components/ui/Header';
import { Input } from '@/components/ui/Input';
import { ScreenWrapper } from '@/components/ui/ScreenWrapper';
import { formatCurrency } from '@/constants/catalog';
import { api } from '@/lib/api';
import { useBillingSession } from '@/lib/billing-session';
import { useUdhaarLedger } from '@/lib/merchant-data';
import { parsePaymentAmount, reminderMessage, reminderPhone, reminderUrl } from '@/lib/udhaar';
import { useLanguage } from '@/components/providers/LanguageProvider';
import { formatDate } from '@/lib/i18n';

export default function UdhaarCustomerScreen() {
  const { language, t } = useLanguage();
  const displayDate = (value: string) => formatDate(language, new Date(value), { day: 'numeric', month: 'short', year: 'numeric' });
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { owner, online } = useBillingSession();
  const { data: ledger, error, loading, reload, refresh } = useUdhaarLedger(id);
  const [amountInput, setAmountInput] = useState('');
  const [paymentStatus, setPaymentStatus] = useState<{ message: string; error?: true }>();
  const [saving, setSaving] = useState(false);
  const submitting = useRef(false);
  const [showReminder, setShowReminder] = useState(false);
  const amount = parsePaymentAmount(amountInput);
  const validAmount = amount !== undefined && amount > 0 && amount <= (ledger?.balanceDue ?? 0);
  const phone = reminderPhone(ledger?.customer.phone ?? null);
  const message = ledger ? reminderMessage(ledger.customer, ledger.balanceDue, ledger.shop) : '';

  async function recordRepayment() {
    if (!owner || !id || !online || !validAmount || submitting.current) return;
    submitting.current = true;
    setSaving(true);
    setPaymentStatus(undefined);
    setShowReminder(false);
    Keyboard.dismiss();
    try {
      await api(`/api/udhaar/${encodeURIComponent(id)}`, {
        method: 'POST',
        headers: { 'X-BillMint-Owner': owner },
        body: JSON.stringify({ amount }),
      });
      setAmountInput('');
      setPaymentStatus({ message: t('Recorded {amount} repayment.', { amount: formatCurrency(amount) }) });
    } catch (error) {
      setPaymentStatus({ error: true, message: error instanceof Error ? error.message : t('Could not record repayment.') });
    } finally {
      reload();
      submitting.current = false;
      setSaving(false);
    }
  }

  async function sendReminder(channel: 'whatsapp' | 'sms' | 'share') {
    if (!ledger || !online || ledger.balanceDue <= 0 || submitting.current) return;
    setShowReminder(false);
    if (phone && channel !== 'share') {
      try {
        await Linking.openURL(reminderUrl(channel, phone, message, Platform.OS === 'ios'));
        return;
      } catch {
        // Use the share sheet if the device cannot open the requested channel.
      }
    }
    try {
      await Share.share({ message });
    } catch (error) {
      if (!(error instanceof Error && error.name === 'AbortError')) setShowReminder(true);
    }
  }

  return (
    <ScreenWrapper>
      <Header title={t('Customer Udhaar')} />
      <View className="gap-4 px-4 py-4">
        {paymentStatus && <Text accessibilityLiveRegion="polite"
          className={paymentStatus.error ? 'text-destructive' : 'text-primary'}>{paymentStatus.message}</Text>}
        {!online ? <Text className="text-muted-foreground">{t('Reconnect to view this balance or record a repayment.')}</Text>
          : ledger ? (
            <>
              <Card className="gap-1">
                <Text className="text-lg font-bold text-foreground">{ledger.customer.name}</Text>
                {ledger.customer.phone && <Text className="text-muted-foreground">{ledger.customer.phone}</Text>}
                <Text className="mt-3 text-sm text-muted-foreground">{t('Balance due')}</Text>
                <Text className="text-3xl font-bold text-primary">{formatCurrency(ledger.balanceDue)}</Text>
              </Card>

              {ledger.balanceDue > 0 && (
                <>
                  <Card className="gap-3">
                    <Text className="text-lg font-bold text-foreground">{t('Record repayment')}</Text>
                    <Text className="text-sm text-muted-foreground">{t('Applied to the oldest outstanding bills first.')}</Text>
                    <Input label={t('Repayment amount (₹)')} accessibilityLabel={t('Repayment amount')} placeholder="0.00"
                      keyboardType="decimal-pad" value={amountInput} onChangeText={setAmountInput}
                      onSubmitEditing={recordRepayment} editable={!saving} />
                    {!!amountInput && !validAmount && (
                      <Text className="text-sm text-destructive">{t('Enter an amount up to {amount}.', { amount: formatCurrency(ledger.balanceDue) })}</Text>
                    )}
                    <Button disabled={!validAmount || !owner} loading={saving} onPress={recordRepayment}>{t('Record repayment')}</Button>
                  </Card>

                  <Card className="gap-3">
                    <Text className="text-lg font-bold text-foreground">{t('Send payment reminder')}</Text>
                    {!phone && <Text className="text-sm text-muted-foreground">{t('No usable phone number. Share the reminder instead.')}</Text>}
                    <View className="flex-row gap-2">
                      <Button className="flex-1" size="sm" variant="outline" disabled={!phone || saving}
                        onPress={() => void sendReminder('whatsapp')}>WhatsApp</Button>
                      <Button className="flex-1" size="sm" variant="outline" disabled={!phone || saving}
                        onPress={() => void sendReminder('sms')}>SMS</Button>
                    </View>
                    <Button size="sm" variant="outline" disabled={saving} onPress={() => void sendReminder('share')}>{t('Share reminder')}</Button>
                    {showReminder && <Text selectable className="text-foreground">{message}</Text>}
                  </Card>
                </>
              )}

              <Card className="gap-3">
                <Text className="text-lg font-bold text-foreground">{t('Outstanding invoices')}</Text>
                {!ledger.invoices.length && <Text className="text-muted-foreground">{t('All invoices are settled.')}</Text>}
                {ledger.invoices.map((invoice) => (
                  <View key={invoice.id} className="flex-row items-center justify-between gap-2 border-t border-border pt-3">
                    <View className="flex-1">
                      <Text className="font-semibold text-foreground">{invoice.invoiceNumber}</Text>
                      <Text className="text-sm text-muted-foreground">{displayDate(invoice.issueDate)}</Text>
                    </View>
                    <Button size="sm" variant="ghost"
                      onPress={() => router.push({ pathname: '/invoice/success', params: { id: invoice.id, source: 'history' } })}>{t('{amount} due', { amount: formatCurrency(invoice.balanceDue) })}</Button>
                  </View>
                ))}
              </Card>
              <Card className="gap-3">
                <Text className="text-lg font-bold text-foreground">{t('Repayment history')}</Text>
                {!ledger.repayments.length && <Text className="text-muted-foreground">{t('No repayments recorded yet.')}</Text>}
                {ledger.repayments.map((repayment) => (
                  <View key={repayment.id} className="flex-row justify-between border-t border-border pt-3">
                    <Text className="text-muted-foreground">{displayDate(repayment.createdAt)}</Text>
                    <Text className="font-semibold text-foreground">{formatCurrency(repayment.amount)}</Text>
                  </View>
                ))}
              </Card>
            </>
          ) : error ? (
            <>
              <Text className="text-destructive">{error}</Text>
              <Button variant="outline" onPress={refresh}>{t('Try again')}</Button>
            </>
          ) : <Text className="text-muted-foreground">{loading ? t('Loading customer balance…') : t('Customer not found.')}</Text>}
      </View>
    </ScreenWrapper>
  );
}
