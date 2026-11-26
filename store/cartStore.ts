import { create } from 'zustand';
import { invoiceTotals, roundMoney } from '@/lib/money';

export interface CartItem {
  id: string;
  productId: string;
  productVariantId?: string;
  name: string;
  description: string;
  size?: string;
  quantity: number;
  unitPrice: number;
  taxRate?: number;
  total: number;
  image?: string;
}

interface CartState {
  items: CartItem[];
  customerId: string | null;
  discountPercent: number;
  sendVia: 'whatsapp' | 'email' | 'sms';
  addItem: (item: Omit<CartItem, 'id' | 'total'>) => void;
  updateQuantity: (id: string, quantity: number) => void;
  removeItem: (id: string) => void;
  clearCart: () => void;
  setCustomer: (customerId: string | null) => void;
  setDiscount: (percent: number) => void;
  setSendVia: (via: 'whatsapp' | 'email' | 'sms') => void;
  subtotal: () => number;
  total: () => number;
}

export const useCartStore = create<CartState>((set, get) => ({
  items: [],
  customerId: null,
  discountPercent: 0,
  sendVia: 'whatsapp',

  addItem: (item) => {
    const id = `${item.productId}-${item.productVariantId ?? 'default'}-${Date.now()}`;
    const total = roundMoney(item.quantity * item.unitPrice);
    set((state) => ({ items: [...state.items, { ...item, id, total }] }));
  },

  updateQuantity: (id, quantity) => {
    set((state) => ({
      items: state.items.map((item) =>
        item.id === id ? { ...item, quantity, total: roundMoney(quantity * item.unitPrice) } : item
      ),
    }));
  },

  removeItem: (id) => {
    set((state) => ({ items: state.items.filter((item) => item.id !== id) }));
  },

  clearCart: () => set({ items: [], customerId: null, discountPercent: 0, sendVia: 'whatsapp' }),

  setCustomer: (customerId) => set({ customerId }),
  setDiscount: (percent) => set({ discountPercent: percent }),
  setSendVia: (via) => set({ sendVia: via }),

  subtotal: () => roundMoney(get().items.reduce((sum, item) => sum + item.total, 0)),
  total: () => invoiceTotals(get().items, get().discountPercent).total,
}));
