import { useState } from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { Screen } from '@/components/ui/screen';
import { Text } from '@/components/ui/text';
import { Icon } from '@/components/ui/icon';
import { GradientCard } from '@/components/ui/card';
import { colors, gradients, radius } from '@/theme/tokens';
import { authClient } from '@/lib/auth-client';
import { useProfile } from '@/hooks/use-profile';
import { BusinessTypePicker } from '@/components/business-type-picker';
import { getBusinessType, type BusinessType } from '@/lib/business-types';

export default function BusinessTypeScreen() {
  const insets = useSafeAreaInsets();
  const { data: profile } = useProfile();
  const current = getBusinessType(profile?.business_type).id;
  const [selected, setSelected] = useState<BusinessType>(current);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const changed = selected !== current;

  async function save() {
    if (!changed || saving) return;
    setSaving(true);
    setError(null);
    try {
      const { error } = await authClient.updateUser({ business_type: selected });
      if (error) {
        setError(error.message ?? 'Could not save. Please try again.');
        return;
      }
      router.back();
    } catch (e) {
      setError((e as Error)?.message ?? 'Could not save. Please try again.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <View style={{ flex: 1, backgroundColor: colors.pageBg }}>
      <View style={{ backgroundColor: colors.card, paddingTop: insets.top + 8, paddingBottom: 12, paddingHorizontal: 16, borderBottomWidth: 1, borderBottomColor: colors.border, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <Pressable onPress={() => router.back()} hitSlop={8} style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: colors.tintSlate, alignItems: 'center', justifyContent: 'center' }}>
          <Icon name="chevron-left" size={22} color={colors.textPrimary} />
        </Pressable>
        <Text variant="title">Business Type</Text>
      </View>

      <Screen scroll contentStyle={{ padding: 16, gap: 16, paddingTop: 16 }}>
        <Text variant="body" color={colors.textSecondary}>
          This tailors your Add Item screen — the sizes, colours, units and categories
          suggested for your shop. You can change it anytime.
        </Text>

        <BusinessTypePicker value={selected} onSelect={setSelected} />

        {error ? (
          <Text variant="caption" color={colors.alertText}>
            {error}
          </Text>
        ) : null}

        <Pressable onPress={save} disabled={!changed || saving} style={{ opacity: changed ? 1 : 0.5, marginTop: 4 }}>
          <GradientCard colors={gradients.revenue} style={{ height: 52, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center' }}>
            {saving ? (
              <ActivityIndicator color={colors.white} />
            ) : (
              <Text variant="bodyStrong" color={colors.white} style={{ fontSize: 16 }}>
                Save
              </Text>
            )}
          </GradientCard>
        </Pressable>
      </Screen>
    </View>
  );
}
