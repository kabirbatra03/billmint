import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiFetch } from '@/lib/api';
import { useAuth } from '@/providers/auth-provider';
import type { DraftInvoiceItem, Invoice, InvoiceItem, InvoiceStatus } from '@/types/db';

const KEY = 'invoices';

/** Recent invoices, newest first. */
export function useInvoices() {
  const { user } = useAuth();
  return useQuery({
    queryKey: [KEY, user?.id],
    enabled: !!user,
    queryFn: () => apiFetch<Invoice[]>('/api/invoices'),
  });
}

/** A single invoice with its line items and (if a saved customer) their phone. */
export type InvoiceDetail = Invoice & { customer_phone: string | null; items: InvoiceItem[] };

export function useInvoice(id?: string) {
  const { user } = useAuth();
  return useQuery({
    queryKey: [KEY, user?.id, id],
    enabled: !!user && !!id,
    queryFn: () => apiFetch<InvoiceDetail>(`/api/invoices/${id}`),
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
 * Persists a bill atomically via POST /api/invoices: the invoice header, its
 * line items, and the stock drawdown all commit in one libSQL write batch (or
 * not at all). Returns the new invoice id.
 */
export function useCreateInvoice() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: CreateInvoiceInput): Promise<string> => {
      const res = await apiFetch<{ id: string }>('/api/invoices', {
        method: 'POST',
        body: JSON.stringify(input),
      });
      return res.id;
    },
    onSuccess: () => {
      // Stock changed too, so refresh both lists.
      qc.invalidateQueries({ queryKey: [KEY] });
      qc.invalidateQueries({ queryKey: ['products'] });
    },
  });
}
