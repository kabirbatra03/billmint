import { View } from 'react-native';
import { Text } from './text';
import { colors } from '@/theme/tokens';

/** Uppercase section header row with optional trailing action (e.g. "See all"). */
export function SectionLabel({ title, action, onAction }: { title: string; action?: string; onAction?: () => void }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
      <Text variant="overline" style={{ letterSpacing: 0.6 }}>
        {title}
      </Text>
      {action ? (
        <Text variant="captionStrong" color={colors.teal} onPress={onAction}>
          {action}
        </Text>
      ) : null}
    </View>
  );
}
