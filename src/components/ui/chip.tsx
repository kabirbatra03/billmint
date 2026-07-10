import { Pressable } from 'react-native';
import { colors, radius } from '@/theme/tokens';
import { Text } from './text';

export interface ChipProps {
  label: string;
  active?: boolean;
  onPress?: () => void;
}

/** Filter/selection pill — category chips, unit chips, GST chips. */
export function Chip({ label, active = false, onPress }: ChipProps) {
  return (
    <Pressable
      onPress={onPress}
      style={{
        backgroundColor: active ? colors.teal : colors.card,
        borderColor: active ? colors.teal : colors.border,
        borderWidth: 1,
        borderRadius: radius.pill,
        paddingHorizontal: 16,
        paddingVertical: 8,
      }}
    >
      <Text variant="captionStrong" color={active ? colors.white : colors.textSecondary} style={{ fontSize: 13 }}>
        {label}
      </Text>
    </Pressable>
  );
}
