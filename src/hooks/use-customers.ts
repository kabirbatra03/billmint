import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiFetch } from '@/lib/api';
import { useAuth } from '@/providers/auth-provider';
import type { Customer, NewCustomer } from '@/types/db';

const KEY = 'customers';

/** The vendor's customers, alphabetical. */
export function useCustomers() {
  const { user } = useAuth();
  return useQuery({
    queryKey: [KEY, user?.id],
    enabled: !!user,
    queryFn: () => apiFetch<Customer[]>('/api/customers'),
  });
}

export function useAddCustomer() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: NewCustomer) =>
      apiFetch<Customer>('/api/customers', { method: 'POST', body: JSON.stringify(input) }),
    onSuccess: () => qc.invalidateQueries({ queryKey: [KEY] }),
  });
}
