// Row shapes mirroring the Turso (libSQL) schema (money in integer paise).

/** One size×colour combination of a product, with its own stock. */
export type ProductVariant = {
  id: string;
  product_id: string;
  size: string | null;   // null when the product has no size dimension
  color: string | null;  // null when the product has no colour dimension
  qty: number;
};

export type Product = {
  id: string;
  user_id: string;
  name: string;
  code: string | null;
  category: string | null;
  sizes: string[];
  colors: string[];
  qty: number;           // maintained total = sum of variants' qty
  unit: string;
  cost_paise: number;
  sell_paise: number;
  low_stock_threshold: number;
  created_at: string;
  updated_at: string;
  variants: ProductVariant[];
  image_uri: string | null;  // small product photo (data URI) for scan + display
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
  variant_id: string | null;
  name: string;
  variant: string | null;
  qty: number;
  unit_price_paise: number;
  total_paise: number;
};

/** A variant as entered in the Add Item form (server assigns the id). */
export type DraftVariant = {
  size: string | null;
  color: string | null;
  qty: number;
};

/** Insert payloads: server fills id/user_id/timestamps. `image` is a base64 JPEG
 *  of the product photo — the server embeds it (photo↔photo scan) and stores it
 *  as image_uri. */
export type NewProduct = Omit<
  Product,
  'id' | 'user_id' | 'created_at' | 'updated_at' | 'variants' | 'image_uri'
> & {
  variants: DraftVariant[];
  image?: string;
};
export type NewCustomer = Omit<Customer, 'id' | 'user_id' | 'created_at' | 'updated_at'>;

/** One row of a bill before it is persisted. */
export type DraftInvoiceItem = {
  product_id?: string | null;
  variant_id?: string | null;
  name: string;
  variant?: string | null;
  qty: number;
  unit_price_paise: number;
};
