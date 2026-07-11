import { useMutation } from '@tanstack/react-query';

// NOTE: AI parsing is deferred in the Turso/Better Auth migration. The screens
// don't call these yet. When resumed, add an `/api/ai-parse+api.ts` route that
// proxies Claude (server-side ANTHROPIC_API_KEY) and point these hooks at it.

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
  product_id: string; // "" when no confident catalog match
  name: string;
  variant: string;
  qty: number;
  unit_price_rupees: number;
};

type CatalogEntry = { id: string; name: string; sell_rupees: number };

const NOT_WIRED = 'AI parsing is not configured yet.';

export function useParseInventoryItem() {
  return useMutation({
    mutationFn: async (_text: string): Promise<ParsedInventoryItem> => {
      throw new Error(NOT_WIRED);
    },
  });
}

export function useParseBillItems() {
  return useMutation({
    mutationFn: async (_input: { text: string; products?: CatalogEntry[] }): Promise<ParsedBillItem[]> => {
      throw new Error(NOT_WIRED);
    },
  });
}
