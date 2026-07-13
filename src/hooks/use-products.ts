import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiFetch } from '@/lib/api';
import { useAuth } from '@/providers/auth-provider';
import type { DraftVariant, NewProduct, Product } from '@/types/db';

const KEY = 'products';

/** All of the vendor's products, newest first. */
export function useProducts() {
  const { user } = useAuth();
  return useQuery({
    queryKey: [KEY, user?.id],
    enabled: !!user,
    queryFn: () => apiFetch<Product[]>('/api/products'),
  });
}

export function useAddProduct() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: NewProduct) =>
      apiFetch<Product>('/api/products', { method: 'POST', body: JSON.stringify(input) }),
    onSuccess: () => qc.invalidateQueries({ queryKey: [KEY] }),
  });
}

// The PATCH route accepts editable Product columns plus a full variant set to
// replace (qty is re-derived) and an optional new base64 photo to re-embed.
type ProductPatch = Omit<Partial<Product>, 'variants'> & { id: string; variants?: DraftVariant[]; image?: string };

export function useUpdateProduct() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...patch }: ProductPatch) =>
      apiFetch<Product>(`/api/products/${id}`, { method: 'PATCH', body: JSON.stringify(patch) }),
    onSuccess: () => qc.invalidateQueries({ queryKey: [KEY] }),
  });
}

export function useDeleteProduct() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => apiFetch<void>(`/api/products/${id}`, { method: 'DELETE' }),
    onSuccess: () => qc.invalidateQueries({ queryKey: [KEY] }),
  });
}
