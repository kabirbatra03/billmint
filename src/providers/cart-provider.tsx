import { createContext, useContext, useMemo, useState, type ReactNode } from 'react';
import type { Sale } from '@/lib/delivery';
import { computeBillTotals } from '@/lib/tax';

export type CartItem = {
  key: string; // stable line id (product+variant)
  product_id: string | null;
  variant_id: string | null; // the exact size×colour variant sold, for stock drawdown
  name: string;
  image_uri?: string | null; // product thumbnail (data URI) for the cart/review rows
  variant: string | null;
  qty: number;
  unit_price_paise: number;
  gst_rate: number; // the product's GST percent, snapshotted when added
};

export type CartCustomer = { id: string | null; name: string; phone?: string | null };

type CartState = {
  items: CartItem[];
  customer: CartCustomer | null;
  addItem: (input: Omit<CartItem, 'key' | 'qty'> & { qty?: number }) => void;
  incQty: (key: string) => void;
  decQty: (key: string) => void;
  removeItem: (key: string) => void;
  setCustomer: (c: CartCustomer | null) => void;
  clear: () => void;
  completeSale: (sale: Sale) => void; // record the finished sale, then empty the cart
  lastSale: Sale | null; // the most recent generated invoice, for the success/delivery screen
  subtotalPaise: number;
  /** GST on the undiscounted cart — bill review recomputes it against the discount. */
  taxPaise: number;
  /** subtotal + tax (no discount; that is entered at bill review). */
  totalPaise: number;
  count: number;
};

const CartContext = createContext<CartState | undefined>(undefined);

const lineKey = (productId: string | null, name: string, variantId: string | null, variant: string | null) =>
  `${productId ?? name}|${variantId ?? variant ?? ''}`;

export function CartProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<CartItem[]>([]);
  const [customer, setCustomer] = useState<CartCustomer | null>(null);
  const [lastSale, setLastSale] = useState<Sale | null>(null);

  function addItem(input: Omit<CartItem, 'key' | 'qty'> & { qty?: number }) {
    const key = lineKey(input.product_id, input.name, input.variant_id, input.variant);
    setItems((prev) => {
      const existing = prev.find((i) => i.key === key);
      if (existing) {
        return prev.map((i) => (i.key === key ? { ...i, qty: i.qty + (input.qty ?? 1) } : i));
      }
      return [...prev, { ...input, key, qty: input.qty ?? 1 }];
    });
  }

  const incQty = (key: string) => setItems((prev) => prev.map((i) => (i.key === key ? { ...i, qty: i.qty + 1 } : i)));
  const decQty = (key: string) =>
    setItems((prev) =>
      prev.flatMap((i) => (i.key === key ? (i.qty <= 1 ? [] : [{ ...i, qty: i.qty - 1 }]) : [i])),
    );
  const removeItem = (key: string) => setItems((prev) => prev.filter((i) => i.key !== key));

  function clear() {
    setItems([]);
    setCustomer(null);
  }

  function completeSale(sale: Sale) {
    setLastSale(sale);
    setItems([]);
    setCustomer(null);
  }

  const totals = useMemo(() => computeBillTotals(items), [items]);
  const { subtotalPaise, taxPaise, totalPaise } = totals;
  const count = useMemo(() => items.reduce((s, i) => s + i.qty, 0), [items]);

  const value: CartState = {
    items,
    customer,
    addItem,
    incQty,
    decQty,
    removeItem,
    setCustomer,
    clear,
    completeSale,
    lastSale,
    subtotalPaise,
    taxPaise,
    totalPaise,
    count,
  };

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart() {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error('useCart must be used within a CartProvider');
  return ctx;
}
