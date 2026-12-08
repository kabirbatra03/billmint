import type { InvoiceData } from './merchant-data';

export function isUpiId(value: string) {
  return value.length <= 255 && /^[a-z0-9][a-z0-9._-]*@[a-z0-9][a-z0-9.-]*$/i.test(value);
}

export function upiPaymentUri(
  upiId: string | null | undefined,
  payeeName: string | undefined,
  amount: number,
  invoiceNumber: string,
) {
  const formattedAmount = amount.toFixed(2);
  if (!upiId || !isUpiId(upiId) || !/^\d+\.\d{2}$/.test(formattedAmount) || formattedAmount === '0.00') return null;

  const name = payeeName?.trim();
  const params = {
    pa: upiId,
    pn: name && name.length <= 99 ? name : upiId,
    am: formattedAmount,
    cu: 'INR',
    tn: invoiceNumber,
    tr: invoiceNumber,
  };
  return `upi://pay?${Object.entries(params).map(([key, value]) => `${key}=${encodeURIComponent(value)}`).join('&')}`;
}

export function invoiceUpiPaymentUri(
  upiId: string | null | undefined,
  payeeName: string | undefined,
  invoice: Pick<InvoiceData, 'invoiceNumber' | 'total' | 'balanceDue' | 'metadata'>,
) {
  const balanceDue = invoice.balanceDue ?? 0;
  const paidAtCheckout = invoice.metadata?.paidAtCheckout;
  const openedOnCredit = typeof paidAtCheckout === 'number' ? paidAtCheckout < invoice.total : balanceDue > 0;
  return upiPaymentUri(upiId, payeeName, openedOnCredit ? balanceDue : invoice.total, invoice.invoiceNumber);
}
