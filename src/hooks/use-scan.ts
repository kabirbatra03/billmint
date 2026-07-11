import { useMutation } from '@tanstack/react-query';
import { apiFetch } from '@/lib/api';
import type { ScanResult } from '@/app/api/scan+api';

export type { ScanResult, ScanMatch } from '@/app/api/scan+api';

/** Send a captured photo to the AI scan route and get ranked catalog matches. */
export function useScanProduct() {
  return useMutation({
    mutationFn: (input: { image: string; media_type?: string }) =>
      apiFetch<ScanResult>('/api/scan', { method: 'POST', body: JSON.stringify(input) }),
  });
}
