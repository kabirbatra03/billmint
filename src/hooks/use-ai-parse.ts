import { useMutation } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';

/** Parsed product from natural language (money in rupees; convert to paise on save). */
export type ParsedInventoryItem = {
  name: string;
  category: string;
  qty: number;
  unit: string;
  sizes: string[];
  cost_rupees: number;
  sell_rupees: number;
};

export type ParsedBillItem = {
  product_id: string; // "" when Claude found no confident catalog match
  name: string;
  variant: string;
  qty: number;
  unit_price_rupees: number;
};

type CatalogEntry = { id: string; name: string; sell_rupees: number };

/**
 * Parse a vendor's spoken/typed line into one product via the ai-parse Edge
 * Function (Claude key stays server-side). Powers the add-item[AI] flow.
 */
export function useParseInventoryItem() {
  return useMutation({
    mutationFn: async (text: string): Promise<ParsedInventoryItem> => {
      const { data, error } = await supabase.functions.invoke('ai-parse', {
        body: { mode: 'inventory_item', text },
      });
      if (error) throw error;
      return data.data as ParsedInventoryItem;
    },
  });
}

/**
 * Parse a spoken/typed order into line items, matched against the vendor's
 * catalog so real SKUs + prices come back. Powers the quick-bill flow.
 */
export function useParseBillItems() {
  return useMutation({
    mutationFn: async (input: { text: string; products?: CatalogEntry[] }): Promise<ParsedBillItem[]> => {
      const { data, error } = await supabase.functions.invoke('ai-parse', {
        body: { mode: 'bill_items', text: input.text, products: input.products ?? [] },
      });
      if (error) throw error;
      return data.data.items as ParsedBillItem[];
    },
  });
}
