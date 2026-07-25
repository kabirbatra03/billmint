// Row shapes mirroring the Turso (libSQL) schema (money in integer paise).

/** A variant dimension the vendor defined for a product, e.g.
 *  { name: 'Size', values: ['S','M','L'] } or { name: 'Weight', values: ['1kg'] }.
 *  A product with no options is "simple" (options: []). */
export type ProductOption = { name: string; values: string[] };

/** One variant — a combination of the product's options — with its own stock.
 *  `attributes` maps each option name to the chosen value, e.g.
 *  { Size: 'L', Color: 'Red' }; `{}` for a simple product. */
export type ProductVariant = {
  id: string;
  product_id: string;
  attributes: Record<string, string>;
  label: string | null;        // display, e.g. "L · Red"; null for a simple product
  qty: number;
  sell_paise: number | null;   // per-variant sell override; null = inherit product default
  cost_paise: number | null;   // per-variant cost override; null = inherit product default
  /** @deprecated legacy clothing axes — use `attributes`. Kept during migration. */
  size?: string | null;
  /** @deprecated legacy clothing axes — use `attributes`. Kept during migration. */
  color?: string | null;
};

export type Product = {
  id: string;
  user_id: string;
  name: string;
  code: string | null;
  category: string | null;
  options: ProductOption[];     // vendor-defined variant dimensions ([] = simple product)
  qty: number;                  // maintained total = sum of variants' qty
  unit: string;
  cost_paise: number;           // default cost applied to every variant (paise)
  sell_paise: number;           // default sell price applied to every variant (paise)
  low_stock_threshold: number;
  gst_rate: number;            // GST percent added ON TOP of sell_paise at billing
  created_at: string;
  updated_at: string;
  variants: ProductVariant[];
  image_uri: string | null;     // small product photo (data URI) for scan + display
  /** @deprecated legacy — use `options`. Kept during migration. */
  sizes: string[];
  /** @deprecated legacy — use `options`. Kept during migration. */
  colors: string[];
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
  tax_paise: number;           // GST summed across lines
  total_paise: number;         // subtotal - discount + tax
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
  gst_rate: number;            // rate snapshotted at sale time
  tax_paise: number;           // this line's tax, after its share of any discount
  total_paise: number;
};

/** A variant as entered in the Add Item form (server assigns the id). The server
 *  accepts either `attributes` (new) or legacy `size`/`color` and normalizes; it
 *  derives `label` when omitted. `sell_paise`/`cost_paise` override the product
 *  default for this variant when set. */
export type DraftVariant = {
  attributes?: Record<string, string>;
  label?: string | null;
  qty: number;
  sell_paise?: number | null;
  cost_paise?: number | null;
  /** @deprecated legacy — use `attributes`. Kept during migration. */
  size?: string | null;
  /** @deprecated legacy — use `attributes`. Kept during migration. */
  color?: string | null;
};

/** Insert payloads: server fills id/user_id/timestamps. `image` is a base64 JPEG
 *  of the product photo — the server embeds it (photo↔photo scan) and stores it
 *  as image_uri. */
export type NewProduct = Omit<
  Product,
  'id' | 'user_id' | 'created_at' | 'updated_at' | 'variants' | 'image_uri' | 'options' | 'sizes' | 'colors'
> & {
  // The new Add-Item form sends `options`; legacy callers may still send
  // sizes/colors (the server derives options from them). All optional.
  options?: ProductOption[];
  sizes?: string[];
  colors?: string[];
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
  /** Rate for this line; omitted means 0% (the server still recomputes tax). */
  gst_rate?: number | null;
};
