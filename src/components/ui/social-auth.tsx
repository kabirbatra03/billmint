import { ActivityIndicator, Pressable, View } from 'react-native';
import { Text } from '@/components/ui/text';
import { Icon } from '@/components/ui/icon';
import { colors, radius } from '@/theme/tokens';

/** "or" separator between email and social sign-in. */
export function OrDivider() {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, marginVertical: 4 }}>
      <View style={{ flex: 1, height: 1, backgroundColor: colors.border }} />
      <Text variant="caption" color={colors.textTertiary}>
        or
      </Text>
      <View style={{ flex: 1, height: 1, backgroundColor: colors.border }} />
    </View>
  );
}

/** Bordered "Continue with Google" button matching the onboarding design. */
export function GoogleButton({
  onPress,
  loading,
  disabled,
}: {
  onPress: () => void;
  loading?: boolean;
  disabled?: boolean;
}) {
  return (
    <Pressable onPress={onPress} disabled={disabled || loading} style={{ opacity: disabled ? 0.5 : 1 }}>
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 10,
          height: 52,
          borderRadius: radius.md,
          borderCurve: 'continuous',
          borderWidth: 1,
          borderColor: colors.border,
          backgroundColor: colors.white,
        }}
      >
        {loading ? (
          <ActivityIndicator color={colors.textSecondary} />
        ) : (
          <>
            <Icon name="google" family="mci" size={20} color="#4285F4" />
            <Text variant="bodyStrong" style={{ fontSize: 16 }}>
              Continue with Google
            </Text>
          </>
        )}
      </View>
    </Pressable>
  );
}
