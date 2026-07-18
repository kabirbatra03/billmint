import { useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Text } from '@/components/ui/text';
import { Icon } from '@/components/ui/icon';
import { GradientCard } from '@/components/ui/card';
import { colors, gradients, radius } from '@/theme/tokens';
import { authClient } from '@/lib/auth-client';
import { apiFetch } from '@/lib/api';
import { useAuth } from '@/providers/auth-provider';
import { BusinessTypePicker } from '@/components/business-type-picker';
import { getBusinessType, type BusinessType } from '@/lib/business-types';

function TextField({
  label,
  icon,
  value,
  onChangeText,
  placeholder,
  keyboardType,
  secure,
}: {
  label: string;
  icon: string;
  value: string;
  onChangeText: (t: string) => void;
  placeholder: string;
  keyboardType?: 'phone-pad';
  secure?: boolean;
}) {
  const [reveal, setReveal] = useState(false);
  return (
    <View style={{ gap: 8 }}>
      <Text variant="overline" style={{ letterSpacing: 0.4 }}>
        {label}
      </Text>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: colors.tintSlate, borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, borderCurve: 'continuous', paddingHorizontal: 14, height: 52 }}>
        <Icon name={icon} size={18} color={colors.textTertiary} />
        <TextInput
          value={value}
          onChangeText={onChangeText}
          placeholder={placeholder}
          placeholderTextColor={colors.textTertiary}
          keyboardType={keyboardType ?? 'default'}
          secureTextEntry={secure && !reveal}
          autoCapitalize={keyboardType || secure ? 'none' : 'words'}
          autoCorrect={false}
          style={{ flex: 1, fontFamily: 'PlusJakartaSans_600SemiBold', fontSize: 16, color: colors.textPrimary }}
        />
        {secure ? (
          <Pressable onPress={() => setReveal((r) => !r)} hitSlop={8}>
            <Icon name={reveal ? 'eye-off' : 'eye'} size={18} color={colors.textTertiary} />
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

export default function CompleteProfile() {
  const insets = useSafeAreaInsets();
  const { user } = useAuth();
  // owner_name is seeded from the Google profile; shop_name starts blank so the
  // vendor types their real one (the server placeholder is intentionally ignored).
  const [shopName, setShopName] = useState('');
  const [ownerName, setOwnerName] = useState(user?.owner_name ?? '');
  const [phone, setPhone] = useState(user?.phone ?? '');
  const [businessType, setBusinessType] = useState<BusinessType>(getBusinessType(user?.business_type).id);
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Password is optional — it just lets a Google vendor also sign in with email.
  const wantsPassword = password.length > 0;
  const passwordMismatch = wantsPassword && confirm.length > 0 && password !== confirm;
  const passwordValid = !wantsPassword || (password.length >= 8 && password === confirm);
  const valid = shopName.trim().length > 0 && ownerName.trim().length > 0 && passwordValid;

  async function save() {
    if (!valid || loading) return;
    setLoading(true);
    setError(null);
    try {
      // Set the password first (if given); only then mark the profile complete,
      // so a failed password write doesn't let the vendor slip past the step.
      if (wantsPassword) {
        await apiFetch('/api/set-password', { method: 'POST', body: JSON.stringify({ password }) });
      }
      const { error } = await authClient.updateUser({
        shop_name: shopName.trim(),
        owner_name: ownerName.trim(),
        phone: phone.trim() || undefined,
        business_type: businessType,
        profile_completed: true,
      });
      if (error) {
        setError(error.message ?? 'Could not save. Please try again.');
        return;
      }
      // profile_completed flips → the root guard swaps this screen for the tabs.
    } catch (e) {
      setError((e as Error)?.message ?? 'Could not save. Please try again.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <View style={{ flex: 1, backgroundColor: colors.pageBg }}>
      <ScrollView
        contentContainerStyle={{ paddingTop: insets.top + 24, paddingHorizontal: 28, paddingBottom: insets.bottom + 24 }}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        <View style={{ alignItems: 'center', gap: 6, marginBottom: 28 }}>
          <View style={{ width: 64, height: 64, borderRadius: 20, borderCurve: 'continuous', backgroundColor: colors.teal, alignItems: 'center', justifyContent: 'center', marginBottom: 8 }}>
            <Icon name="shopping-bag" size={28} color={colors.white} />
          </View>
          <Text variant="title">Set up your shop</Text>
          <Text variant="body" style={{ textAlign: 'center' }}>
            Just one more step, {user?.owner_name?.split(' ')[0] || 'there'} — tell us about your store.
          </Text>
        </View>

        <View style={{ gap: 16 }}>
          <TextField label="Shop Name" icon="home" value={shopName} onChangeText={setShopName} placeholder="e.g. Zara Fashion House" />
          <TextField label="Owner Name" icon="user" value={ownerName} onChangeText={setOwnerName} placeholder="e.g. Arjun Mehta" />
          <TextField label="Phone (optional)" icon="phone" value={phone} onChangeText={setPhone} placeholder="e.g. 98765 43210" keyboardType="phone-pad" />

          <View style={{ gap: 10 }}>
            <Text variant="overline" style={{ letterSpacing: 0.4 }}>
              What do you sell?
            </Text>
            <BusinessTypePicker value={businessType} onSelect={setBusinessType} />
          </View>

          <View style={{ height: 1, backgroundColor: colors.border, marginVertical: 4 }} />
          <Text variant="caption" color={colors.textSecondary} style={{ marginTop: -4 }}>
            Set a password so you can also sign in with email — or skip it and keep using Google.
          </Text>
          <TextField label="Password (optional)" icon="lock" value={password} onChangeText={setPassword} placeholder="At least 8 characters" secure />
          {wantsPassword ? (
            <TextField label="Confirm Password" icon="lock" value={confirm} onChangeText={setConfirm} placeholder="Re-enter password" secure />
          ) : null}
          {passwordMismatch ? (
            <Text variant="caption" color={colors.alertText}>
              Passwords don’t match.
            </Text>
          ) : null}

          {error ? (
            <Text variant="caption" color={colors.alertText}>
              {error}
            </Text>
          ) : null}

          <Pressable onPress={save} disabled={!valid || loading} style={{ opacity: valid ? 1 : 0.5, marginTop: 4 }}>
            <GradientCard colors={gradients.revenue} style={{ height: 52, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center' }}>
              {loading ? (
                <ActivityIndicator color={colors.white} />
              ) : (
                <Text variant="bodyStrong" color={colors.white} style={{ fontSize: 16 }}>
                  Continue
                </Text>
              )}
            </GradientCard>
          </Pressable>
        </View>
      </ScrollView>
    </View>
  );
}
