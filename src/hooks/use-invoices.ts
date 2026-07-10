import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/providers/auth-provider';
import type { DraftInvoiceItem, Invoice, InvoiceStatus } from '@/types/db';

const KEY = 'invoices';

/** Recent invoices, newest first. */
export function useInvoices() {
  const { user } = useAuth();
  return useQuery({
    queryKey: [KEY, user?.id],
    enabled: !!user,
    queryFn: async (): Promise<Invoice[]> => {
      const { data, error } = await supabase
        .from('invoices')
        .select('*')
        .order('created_at', { ascending: false });
      if (error) throw error;
      return data as Invoice[];
    },
  });
}

export type CreateInvoiceInput = {
  customerId?: string | null;
  customerName?: string | null;
  status?: InvoiceStatus;
  discountPaise?: number;
  items: DraftInvoiceItem[];
};

/**
 * Persists a bill atomically via the create_invoice RPC: the invoice header,
 * its line items, and the stock drawdown all commit together (or not at all).
 * Returns the new invoice id.
 */
export function useCreateInvoice() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: CreateInvoiceInput): Promise<string> => {
      const { data, error } = await supabase.rpc('create_invoice', {
        p_customer_id: input.customerId ?? null,
        p_customer_name: input.customerName ?? null,
        p_status: input.status ?? 'draft',
        p_discount_paise: input.discountPaise ?? 0,
        p_items: input.items.map((it) => ({
          product_id: it.product_id ?? null,
          name: it.name,
          variant: it.variant ?? null,
          qty: it.qty,
          unit_price_paise: it.unit_price_paise,
        })),
      });
      if (error) throw error;
      return data as string;
    },
    onSuccess: () => {
      // Stock changed too, so refresh both lists.
      qc.invalidateQueries({ queryKey: [KEY] });
      qc.invalidateQueries({ queryKey: ['products'] });
    },
  });
}
