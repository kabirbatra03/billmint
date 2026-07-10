import { View } from 'react-native';
import { colors, radius } from '@/theme/tokens';
import { Text } from './text';

export interface BadgeProps {
  label: string;
  bg: string;
  color: string;
}

export function Badge({ label, bg, color }: BadgeProps) {
  return (
    <View style={{ backgroundColor: bg, borderRadius: radius.pill, paddingHorizontal: 8, paddingVertical: 2, alignSelf: 'flex-start' }}>
      <Text variant="captionStrong" color={color}>
        {label}
      </Text>
    </View>
  );
}

type Status = 'paid' | 'sent' | 'lowstock';

const STATUS: Record<Status, { bg: string; color: string; label: string }> = {
  paid: { bg: colors.paidBg, color: colors.paidText, label: 'Paid' },
  sent: { bg: colors.sentBg, color: colors.sentText, label: 'Sent' },
  lowstock: { bg: colors.lowStockBg, color: colors.lowStockText, label: 'Low' },
};

export function StatusBadge({ status, label }: { status: Status; label?: string }) {
  const s = STATUS[status];
  return <Badge label={label ?? s.label} bg={s.bg} color={s.color} />;
}
