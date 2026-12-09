import { Badge } from '@/components/ui/Badge';
import { useLanguage } from '@/components/providers/LanguageProvider';
import type { Message } from '@/lib/i18n';
import type { InvoiceStatus } from '@/types';

const labels = {
  draft: 'Draft',
  unsent: 'Unsent',
  sent: 'Sent',
  paid: 'Paid',
  overdue: 'Overdue',
  cancelled: 'Cancelled',
} satisfies Record<InvoiceStatus, Message>;

export function InvoiceStatusBadge({ status, className }: { status: InvoiceStatus; className?: string }) {
  const { t } = useLanguage();
  return (
    <Badge
      variant={status === 'paid' ? 'success' : status === 'unsent' ? 'secondary' : 'primary'}
      className={className}
    >
      {t(labels[status])}
    </Badge>
  );
}
