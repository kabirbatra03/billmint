// Row shapes mirroring the Supabase schema (money in integer paise).

export type Product = {
  id: string;
  user_id: string;
  name: string;
  code: string | null;
  category: string | null;
  sizes: string[];
  qty: number;
  unit: string;
  cost_paise: number;
  sell_paise: number;
  low_stock_threshold: number;
  created_at: string;
  updated_at: string;
};

export type Customer = {
  id: string;
  user_id: string;
  name: string;
  phone: string | null;
  created_at: string;
  updated_at: string;
};

export type InvoiceStatus = 'draft' | 'sent' | 'paid';

export type Invoice = {
  id: string;
  user_id: string;
  customer_id: string | null;
  customer_name: string | null;
  status: InvoiceStatus;
  subtotal_paise: number;
  discount_paise: number;
  total_paise: number;
  created_at: string;
  updated_at: string;
};

export type InvoiceItem = {
  id: string;
  invoice_id: string;
  product_id: string | null;
  name: string;
  variant: string | null;
  qty: number;
  unit_price_paise: number;
  total_paise: number;
};

/** Insert payloads: server fills id/user_id/timestamps. */
export type NewProduct = Omit<Product, 'id' | 'user_id' | 'created_at' | 'updated_at'>;
export type NewCustomer = Omit<Customer, 'id' | 'user_id' | 'created_at' | 'updated_at'>;

/** One row of a bill before it is persisted. */
export type DraftInvoiceItem = {
  product_id?: string | null;
  name: string;
  variant?: string | null;
  qty: number;
  unit_price_paise: number;
};
