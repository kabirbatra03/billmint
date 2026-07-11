import { createContext, useContext, useMemo, useState, type ReactNode } from 'react';

export type CartItem = {
  key: string; // stable line id (product+variant)
  product_id: string | null;
  variant_id: string | null; // the exact size×colour variant sold, for stock drawdown
  name: string;
  variant: string | null;
  qty: number;
  unit_price_paise: number;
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
  subtotalPaise: number;
  count: number;
};

const CartContext = createContext<CartState | undefined>(undefined);

const lineKey = (productId: string | null, name: string, variantId: string | null, variant: string | null) =>
  `${productId ?? name}|${variantId ?? variant ?? ''}`;

export function CartProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<CartItem[]>([]);
  const [customer, setCustomer] = useState<CartCustomer | null>(null);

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

  const subtotalPaise = useMemo(() => items.reduce((s, i) => s + i.qty * i.unit_price_paise, 0), [items]);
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
    subtotalPaise,
    count,
  };

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart() {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error('useCart must be used within a CartProvider');
  return ctx;
}
