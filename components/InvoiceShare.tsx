import { useState } from 'react';
import { Platform, Text } from 'react-native';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { api } from '@/lib/api';
import { invoiceDocument } from '@/lib/invoice-document';
import type { InvoiceData } from '@/lib/merchant-data';
import { shareInvoice } from '@/lib/share-invoice';
import { useLanguage } from '@/components/providers/LanguageProvider';

export function InvoiceShare({ invoice, issuer, paymentQr, loadingPayment, onSent }: {
  invoice: InvoiceData;
  issuer?: string;
  paymentQr: string | null;
  loadingPayment: boolean;
  onSent: () => void;
}) {
  const { t } = useLanguage();
  const [pending, setPending] = useState<'share' | 'sent'>();
  const [offered, setOffered] = useState(false);
  const [error, setError] = useState<string>();
  const web = Platform.OS === 'web';

  async function handleShare() {
    setPending('share');
    setError(undefined);
    setOffered(false);
    try {
      await shareInvoice(invoiceDocument(invoice, issuer, paymentQr), invoice.invoiceNumber);
      setOffered(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : t('Could not open invoice sharing.'));
    } finally {
      setPending(undefined);
    }
  }

  async function handleMarkSent() {
    setPending('sent');
    setError(undefined);
    try {
      await api(`/api/invoices/${encodeURIComponent(invoice.id)}`, { method: 'PATCH' });
      onSent();
    } catch (err) {
      setError(err instanceof Error ? err.message : t('Could not mark the invoice as sent.'));
    } finally {
      setPending(undefined);
    }
  }

  return (
    <Card className="gap-3">
      <Text className="font-semibold text-foreground">{t('Send to customer')}</Text>
      <Text className="text-sm text-muted-foreground">
        {web
          ? t('Choose Save as PDF in the print dialog, then attach the file in WhatsApp or another app.')
          : t('Choose WhatsApp or another app from your phone’s share sheet to send the PDF.')}
      </Text>
      <Button onPress={handleShare} loading={pending === 'share' || loadingPayment} disabled={pending === 'sent'}>
        {web ? t('Print / Save as PDF') : t('Share invoice PDF')}
      </Button>
      {offered && invoice.status === 'unsent' && (
        <>
          <Text className="text-sm text-muted-foreground">{t('Already shared the PDF with your customer? Confirm to update the invoice status.')}</Text>
          <Button onPress={handleMarkSent} variant="outline" loading={pending === 'sent'}>{t('Mark as sent')}</Button>
        </>
      )}
      {error && <Text accessibilityRole="alert" className="text-sm text-destructive">{error}</Text>}
    </Card>
  );
}
