import { Badge } from '@/components/ui/Badge';
import type { InvoiceStatus } from '@/types';

export function InvoiceStatusBadge({ status, className }: { status: InvoiceStatus; className?: string }) {
  return (
    <Badge
      variant={status === 'paid' ? 'success' : status === 'unsent' ? 'secondary' : 'primary'}
      className={className}
    >
      {status.charAt(0).toUpperCase() + status.slice(1)}
    </Badge>
  );
}
