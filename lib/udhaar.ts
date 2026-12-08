import { roundMoney } from './money';
import { formatCurrency } from '../constants/catalog';

export type UdhaarCustomer = { id: string; name: string; phone: string | null };
export type UdhaarSummary = UdhaarCustomer & { balanceDue: number };
export type UdhaarLedger = {
  customer: UdhaarCustomer;
  balanceDue: number;
  invoices: { id: string; invoiceNumber: string; issueDate: string; total: number; paidAmount: number; balanceDue: number }[];
  repayments: { id: string; amount: number; createdAt: string }[];
  shop: { name: string; gstin: string | null };
};

export function isMoneyAmount(amount: unknown): amount is number {
  return typeof amount === 'number' && amount >= 0 &&
    Number.isSafeInteger(Math.round(amount * 100)) && roundMoney(amount) === amount;
}

export function parsePaymentAmount(input: string) {
  const text = input.trim();
  const amount = Number(text);
  return /^(?:\d+(?:\.\d{0,2})?|\.\d{1,2})$/.test(text) && isMoneyAmount(amount) ? amount : undefined;
}

export function checkoutPayment(total: number, amount: unknown, hasCustomer: boolean):
  { paidAmount: number; balanceDue: number } | { error: string } {
  const paidAmount = amount === undefined ? total : amount;
  if (!isMoneyAmount(paidAmount) || paidAmount > total) {
    return { error: 'Enter a valid payment amount up to the invoice total.' };
  }
  const balanceDue = roundMoney(total - paidAmount);
  if (balanceDue > 0 && !hasCustomer) return { error: 'Choose a customer for an udhaar bill.' };
  return { paidAmount, balanceDue };
}

export function reminderPhone(phone: string | null) {
  const value = (phone ?? '').trim().replace(/[\s().-]/g, '');
  const digits = value.startsWith('+') ? value.slice(1)
    : value.startsWith('00') ? value.slice(2)
    : /^0?\d{10}$/.test(value) ? `91${value.slice(-10)}` : value;
  return /^[1-9]\d{7,14}$/.test(digits) ? digits : undefined;
}

export function reminderMessage(customer: UdhaarCustomer, balanceDue: number, shop: UdhaarLedger['shop']) {
  const sender = shop.gstin ? `${shop.name} (GSTIN: ${shop.gstin})` : shop.name;
  return `Hi ${customer.name}, a friendly reminder that ${formatCurrency(balanceDue)} is pending on your udhaar balance with ${sender}. Please pay when you can. Thank you!`;
}

export function reminderUrl(channel: 'whatsapp' | 'sms', digits: string, message: string, ios = false) {
  const text = encodeURIComponent(message);
  return channel === 'whatsapp' ? `https://wa.me/${digits}?text=${text}` : `sms:+${digits}${ios ? '&' : '?'}body=${text}`;
}
