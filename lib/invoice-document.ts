import { formatCurrency } from '@/constants/catalog';
import { gstStateName, invoiceGstRows } from '@/lib/gst';
import type { InvoiceData } from '@/lib/merchant-data';

const entities: Record<string, string> = {
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
};

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (character) => entities[character]);
}

export function invoiceDocument(invoice: InvoiceData, issuer: string | undefined, paymentQr: string | null) {
  const number = escapeHtml(invoice.invoiceNumber);
  const date = new Date(invoice.issueDate).toLocaleDateString('en-IN', {
    day: 'numeric', month: 'short', year: 'numeric',
  });
  const discount = invoice.metadata?.discountAmount;
  const supplyCode = invoice.placeOfSupply;
  const supplyName = supplyCode && gstStateName(supplyCode);
  const items = invoice.items.map((item) => {
    const { size, hsn, taxRate } = item.metadata ?? {};
    const description = typeof size === 'string' && size !== 'Default'
      ? `${item.description} · ${size}` : item.description;
    return `<tr>
      <td>${escapeHtml(description)}</td>
      <td>${typeof hsn === 'string' && hsn.trim() ? escapeHtml(hsn) : '—'}</td>
      <td class="numeric">${item.quantity}</td>
      <td class="numeric">${formatCurrency(item.unitPrice)}</td>
      <td class="numeric">${typeof taxRate === 'number' ? `${taxRate}%` : '—'}</td>
      <td class="numeric">${formatCurrency(item.total)}</td>
    </tr>`;
  }).join('');

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <title>${number}</title>
  <style>
    @page { size: A4; margin: 16mm; }
    body { font: 14px/1.5 Arial, sans-serif; color: #172033; margin: 0; overflow-wrap: anywhere; }
    header { border-bottom: 2px solid #0d9488; padding-bottom: 16px; }
    h1 { font-size: 28px; margin: 0; }
    p { margin: 2px 0; }
    .details { margin: 18px 0; }
    table { width: 100%; border-collapse: collapse; }
    th, td { padding: 8px 5px; text-align: left; border-bottom: 1px solid #cbd5e1; }
    thead { display: table-header-group; }
    tr, .totals${paymentQr ? ', .upi-payment' : ''} { break-inside: avoid; }
    .numeric { text-align: right; white-space: nowrap; }
    .totals { width: 48%; min-width: 200px; margin: 18px 0 0 auto; }
    .total { font-size: 17px; font-weight: bold; }
    ${paymentQr ? `.upi-payment { margin: 18px 0 0; text-align: right; }
    .upi-payment svg { display: inline-block; width: 48mm; height: 48mm; }` : ''}
  </style>
</head>
<body>
  <header>
    <h1>Invoice ${number}</h1>
    ${issuer ? `<p>Issued by ${escapeHtml(issuer)}</p>` : ''}
    ${invoice.shopGstin ? `<p><strong>Shop GSTIN:</strong> ${escapeHtml(invoice.shopGstin)}</p>` : ''}
    <p>${date}</p>
  </header>
  <div class="details">
    <p><strong>Bill to:</strong> ${escapeHtml(invoice.customer?.name ?? 'Walk-in customer')}</p>
    ${supplyCode && supplyName ? `<p><strong>Place of supply:</strong> ${escapeHtml(supplyName)} (${escapeHtml(supplyCode)})</p>` : ''}
  </div>
  <table>
    <thead><tr><th>Item</th><th>HSN</th><th class="numeric">Qty</th><th class="numeric">Unit price</th><th class="numeric">GST</th><th class="numeric">Amount</th></tr></thead>
    <tbody>${items}</tbody>
  </table>
  <table class="totals">
    <tr><th>Subtotal</th><td class="numeric">${formatCurrency(invoice.subtotal)}</td></tr>
    ${typeof discount === 'number' && discount > 0
      ? `<tr><th>Discount</th><td class="numeric">−${formatCurrency(discount)}</td></tr>` : ''}
    ${invoiceGstRows(invoice).map(([label, amount]) =>
      `<tr><th>${label}</th><td class="numeric">${formatCurrency(amount)}</td></tr>`).join('')}
    <tr class="total"><th>Total</th><td class="numeric">${formatCurrency(invoice.total)}</td></tr>
    ${invoice.balanceDue ? `<tr><th>Paid</th><td class="numeric">${formatCurrency(invoice.paidAmount ?? 0)}</td></tr>
    <tr><th>Balance due</th><td class="numeric">${formatCurrency(invoice.balanceDue)}</td></tr>` : ''}
  </table>
  ${paymentQr ? `<section class="upi-payment">
    <p><strong>Scan to pay with UPI</strong></p>
    <div role="img" aria-label="UPI payment QR code">${paymentQr}</div>
  </section>` : ''}
</body>
</html>`;
}
