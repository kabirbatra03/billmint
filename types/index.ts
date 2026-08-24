export type InvoiceStatus = 'draft' | 'sent' | 'paid' | 'overdue' | 'cancelled';
export type StockTransactionType = 'in' | 'out' | 'adjustment';

export interface Address {
  street?: string;
  city?: string;
  state?: string;
  postalCode?: string;
  country?: string;
}

export interface ProductMetadata {
  [key: string]: unknown;
}
