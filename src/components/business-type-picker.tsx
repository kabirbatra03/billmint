// A friendly grid of business-type cards. Used at first-run (signup /
// complete-profile) and in Settings to change it later. Purely presentational —
// the parent owns the selected value and decides how to persist it.
import { Pressable, View } from 'react-native';
import { Text } from '@/components/ui/text';
import { Icon } from '@/components/ui/icon';
import { colors, radius } from '@/theme/tokens';
import { SELECTABLE_BUSINESS_TYPES, type BusinessType } from '@/lib/business-types';

export function BusinessTypePicker({
  value,
  onSelect,
}: {
  value: BusinessType | null;
  onSelect: (id: BusinessType) => void;
}) {
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
      {SELECTABLE_BUSINESS_TYPES.map((b) => {
        const active = value === b.id;
        return (
          <Pressable
            key={b.id}
            onPress={() => onSelect(b.id)}
            style={{
              width: '47%',
              flexGrow: 1,
              backgroundColor: active ? colors.tintTeal : colors.card,
              borderWidth: 1.5,
              borderColor: active ? colors.teal : colors.border,
              borderRadius: radius.md,
              borderCurve: 'continuous',
              padding: 14,
              gap: 6,
            }}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
              <Text style={{ fontSize: 26 }}>{b.emoji}</Text>
              {active ? <Icon name="check-circle" size={18} color={colors.teal} /> : null}
            </View>
            <Text variant="bodyStrong" color={active ? colors.teal : colors.textPrimary}>
              {b.label}
            </Text>
            <Text variant="caption" color={colors.textSecondary}>
              {b.tagline}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}
