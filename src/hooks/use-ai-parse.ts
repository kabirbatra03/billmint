import { useMutation } from '@tanstack/react-query';
import { apiFetch } from '@/lib/api';
import type { ParsedInventoryItem } from '@/lib/ai-parse';

// The canonical ParsedInventoryItem shape lives in the server-only parser
// (src/lib/ai-parse.ts); re-export it here for screens (type-only, so the
// server module is never bundled into the app).
export type { ParsedInventoryItem } from '@/lib/ai-parse';

// A typed description or a spoken one (base64 clip + its MIME type).
export type ParseInput = { text: string } | { audio: string; mimeType: string };

/** Parse a spoken/typed product description into structured inventory fields. */
export function useParseInventoryItem() {
  return useMutation({
    mutationFn: (input: ParseInput): Promise<ParsedInventoryItem> =>
      apiFetch<ParsedInventoryItem>('/api/ai-parse', {
        method: 'POST',
        body: JSON.stringify(input),
      }),
  });
}

// --- Bill natural-language parsing (quick-bill) — deferred, separate track. ---

export type ParsedBillItem = {
  product_id: string; // "" when no confident catalog match
  name: string;
  variant: string;
  qty: number;
  unit_price_rupees: number;
};

type CatalogEntry = { id: string; name: string; sell_rupees: number };

export function useParseBillItems() {
  return useMutation({
    mutationFn: async (_input: { text: string; products?: CatalogEntry[] }): Promise<ParsedBillItem[]> => {
      throw new Error('Bill AI parsing is not wired yet.');
    },
  });
}
