// Paperless invoice delivery. Free channels (WhatsApp / SMS) are plain-text
// deep links via Linking — no backend, no per-message cost. "Share PDF" renders
// a branded invoice with expo-print and hands it to the native share sheet
// (a wa.me link can't attach a file, so a document goes through Sharing).
import { Linking, Platform } from 'react-native';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import * as Clipboard from 'expo-clipboard';
import { formatPaise } from '@/lib/format';

/** One line of a completed sale (a snapshot — independent of the cart). */
export type SaleLine = { name: string; variant: string | null; qty: number; unit_price_paise: number };

/** A completed sale, captured at generate-time so bill-success can render and
 *  deliver it after the cart has been cleared. */
export type Sale = {
  invoiceId: string;
  invoiceNo: string;
  customerName: string;
  customerPhone: string | null;
  items: SaleLine[];
  subtotalPaise: number;
  discountPaise: number;
  taxPaise: number;
  totalPaise: number;
  createdAt: string; // ISO
};

/** Short human reference derived from the invoice uuid (the DB has no serial). */
export function shortInvoiceNo(id: string): string {
  return 'INV-' + id.replace(/-/g, '').slice(0, 6).toUpperCase();
}

/** "13 Jul 2026" */
export function formatSaleDate(iso: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime())
    ? ''
    : d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
}

/** Normalise an Indian phone to wa.me form (country code, digits only, no +).
 *  Returns '' when there's no usable number — wa.me then opens the chat picker. */
export function toWaNumber(phone: string | null | undefined): string {
  if (!phone) return '';
  let digits = phone.replace(/\D/g, '');
  if (digits.length === 10) digits = '91' + digits; // bare Indian mobile
  else if (digits.length === 11 && digits.startsWith('0')) digits = '91' + digits.slice(1);
  return digits;
}

/** Plain-text invoice for a chat message. Uses WhatsApp's *bold* markers, which
 *  degrade to literal asterisks harmlessly on SMS. */
export function buildInvoiceText(sale: Sale, shopName: string): string {
  const lines: string[] = [];
  lines.push(`*${shopName || 'Invoice'}*`);
  lines.push(`${sale.invoiceNo} · ${formatSaleDate(sale.createdAt)}`);
  lines.push('');
  for (const it of sale.items) {
    const name = it.variant ? `${it.name} (${it.variant})` : it.name;
    lines.push(`${it.qty} × ${name} — ${formatPaise(it.qty * it.unit_price_paise)}`);
  }
  lines.push('');
  lines.push(`Subtotal: ${formatPaise(sale.subtotalPaise)}`);
  if (sale.discountPaise > 0) lines.push(`Discount: -${formatPaise(sale.discountPaise)}`);
  if (sale.taxPaise > 0) lines.push(`GST: +${formatPaise(sale.taxPaise)}`);
  lines.push(`*Total: ${formatPaise(sale.totalPaise)}*`);
  lines.push('');
  lines.push('Thank you for your business! 🙏');
  return lines.join('\n');
}

// TODO(pdf): richer invoice format — shop logo/address/GSTIN header, per-item
// HSN + tax columns, a sequential invoice number, terms/UPI-QR footer, and
// multi-page handling for long bills. Current layout is a clean MVP.
/** Branded HTML for the PDF. Self-contained inline styles (no external assets). */
export function buildInvoiceHtml(sale: Sale, shopName: string): string {
  const rows = sale.items
    .map((it) => {
      const name = it.variant ? `${it.name} <span style="color:#64748b">· ${it.variant}</span>` : it.name;
      return `<tr>
        <td>${name}</td>
        <td style="text-align:center">${it.qty}</td>
        <td style="text-align:right">${formatPaise(it.unit_price_paise)}</td>
        <td style="text-align:right">${formatPaise(it.qty * it.unit_price_paise)}</td>
      </tr>`;
    })
    .join('');
  const discountRow =
    sale.discountPaise > 0
      ? `<tr><td>Discount</td><td style="text-align:right;color:#059669">- ${formatPaise(sale.discountPaise)}</td></tr>`
      : '';
  const taxRow =
    sale.taxPaise > 0
      ? `<tr><td>GST</td><td style="text-align:right">+ ${formatPaise(sale.taxPaise)}</td></tr>`
      : '';
  return `<!DOCTYPE html><html><head><meta charset="utf-8" />
    <style>
      * { font-family: -apple-system, Helvetica, Arial, sans-serif; -webkit-print-color-adjust: exact; }
      body { margin: 0; padding: 40px; color: #0f172a; }
      .head { background: #0d9488; color: #fff; border-radius: 16px; padding: 24px 28px; }
      .head h1 { margin: 0; font-size: 26px; }
      .head .sub { opacity: .9; margin-top: 4px; font-size: 13px; }
      .meta { display: flex; justify-content: space-between; margin: 28px 4px 12px; font-size: 13px; color: #475569; }
      table { width: 100%; border-collapse: collapse; }
      thead td { font-size: 11px; text-transform: uppercase; letter-spacing: .5px; color: #94a3b8; padding: 0 0 8px; }
      tbody td { padding: 12px 0; border-top: 1px solid #e2e8f0; font-size: 14px; }
      .totals { margin-top: 16px; }
      .totals table td { padding: 6px 0; font-size: 14px; }
      .grand td { border-top: 2px solid #0f172a; padding-top: 12px; font-size: 18px; font-weight: 700; }
      .grand .amt { color: #0d9488; }
      .foot { margin-top: 40px; text-align: center; color: #94a3b8; font-size: 12px; }
    </style></head><body>
    <div class="head"><h1>${shopName || 'Invoice'}</h1><div class="sub">Tax Invoice</div></div>
    <div class="meta">
      <div><strong>Billed to</strong><br/>${sale.customerName}${sale.customerPhone ? `<br/>${sale.customerPhone}` : ''}</div>
      <div style="text-align:right"><strong>${sale.invoiceNo}</strong><br/>${formatSaleDate(sale.createdAt)}</div>
    </div>
    <table>
      <thead><tr><td>Item</td><td style="text-align:center">Qty</td><td style="text-align:right">Rate</td><td style="text-align:right">Amount</td></tr></thead>
      <tbody>${rows}</tbody>
    </table>
    <div class="totals"><table>
      <tr><td>Subtotal</td><td style="text-align:right">${formatPaise(sale.subtotalPaise)}</td></tr>
      ${discountRow}
      ${taxRow}
      <tr class="grand"><td>Total</td><td class="amt" style="text-align:right">${formatPaise(sale.totalPaise)}</td></tr>
    </table></div>
    <div class="foot">Thank you for your business!</div>
  </body></html>`;
}

/** Open WhatsApp with the invoice text pre-filled to the customer (or the chat
 *  picker if there's no number). Throws if WhatsApp/the URL can't be opened. */
export async function sendWhatsApp(sale: Sale, shopName: string): Promise<void> {
  const url = `https://wa.me/${toWaNumber(sale.customerPhone)}?text=${encodeURIComponent(buildInvoiceText(sale, shopName))}`;
  await Linking.openURL(url);
}

/** Open the SMS composer with the invoice text (and recipient, if known). */
export async function sendSMS(sale: Sale, shopName: string): Promise<void> {
  const sep = Platform.OS === 'ios' ? '&' : '?';
  const url = `sms:${sale.customerPhone ?? ''}${sep}body=${encodeURIComponent(buildInvoiceText(sale, shopName))}`;
  await Linking.openURL(url);
}

/** Copy the invoice text to the clipboard. */
export async function copyInvoice(sale: Sale, shopName: string): Promise<void> {
  await Clipboard.setStringAsync(buildInvoiceText(sale, shopName));
}

/** Render the invoice PDF and open the native share sheet (attach in WhatsApp,
 *  Mail, Files, etc.). Returns false when sharing isn't available on device. */
export async function shareInvoicePdf(sale: Sale, shopName: string): Promise<boolean> {
  const { uri } = await Print.printToFileAsync({ html: buildInvoiceHtml(sale, shopName) });
  if (!(await Sharing.isAvailableAsync())) return false;
  await Sharing.shareAsync(uri, {
    mimeType: 'application/pdf',
    dialogTitle: `Invoice ${sale.invoiceNo}`,
    UTI: 'com.adobe.pdf',
  });
  return true;
}
