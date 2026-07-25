import { useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { Text } from '@/components/ui/text';
import { Icon } from '@/components/ui/icon';
import { GradientCard } from '@/components/ui/card';
import { GoogleButton, OrDivider } from '@/components/ui/social-auth';
import { colors, gradients, radius } from '@/theme/tokens';
import { authClient } from '@/lib/auth-client';
import { signInWithGoogle } from '@/lib/social-google';
import { BusinessTypePicker } from '@/components/business-type-picker';
import { DEFAULT_BUSINESS_TYPE, type BusinessType } from '@/lib/business-types';

function TextField({
  label,
  icon,
  value,
  onChangeText,
  placeholder,
  secure,
  email,
}: {
  label: string;
  icon: string;
  value: string;
  onChangeText: (t: string) => void;
  placeholder: string;
  secure?: boolean;
  email?: boolean;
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
          secureTextEntry={secure && !reveal}
          keyboardType={email ? 'email-address' : 'default'}
          autoCapitalize={email || secure ? 'none' : 'sentences'}
          autoCorrect={false}
          style={{ flex: 1, fontFamily: 'PlusJakartaSans_500Medium', fontSize: 15, color: colors.textPrimary }}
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

export default function Signup() {
  const insets = useSafeAreaInsets();
  const [shopName, setShopName] = useState('');
  const [ownerName, setOwnerName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [businessType, setBusinessType] = useState<BusinessType>(DEFAULT_BUSINESS_TYPE);
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const emailValid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
  const passwordRules = [
    { label: 'At least 8 characters', ok: password.length >= 8 },
    { label: 'An uppercase letter', ok: /[A-Z]/.test(password) },
    { label: 'A lowercase letter', ok: /[a-z]/.test(password) },
    { label: 'A number', ok: /[0-9]/.test(password) },
    { label: 'A special character', ok: /[^A-Za-z0-9]/.test(password) },
  ];
  const passwordOk = passwordRules.every((r) => r.ok);
  const valid = shopName.trim().length > 0 && ownerName.trim().length > 0 && emailValid && passwordOk;

  async function createAccount() {
    if (!valid || loading) return;
    setLoading(true);
    setError(null);
    // shop_name / owner_name are Better Auth additionalFields stored on the user
    // row. autoSignIn is on, so a session is issued immediately (no email step).
    const { error } = await authClient.signUp.email({
      email: email.trim(),
      password,
      name: ownerName.trim(),
      shop_name: shopName.trim(),
      owner_name: ownerName.trim(),
      business_type: businessType,
    });
    setLoading(false);
    if (error) {
      const m = (error.message ?? '').toLowerCase();
      if (m.includes('exist') || m.includes('already')) {
        setError('An account with this email already exists — try signing in.');
      } else {
        setError(error.message ?? 'Could not create account. Please try again.');
      }
      return;
    }
    // Session store updates → the root layout's auth guard routes into the app.
  }

  async function onGoogle() {
    if (googleLoading) return;
    setGoogleLoading(true);
    setError(null);
    // Native account picker → ID token → Better Auth. Google can't supply
    // shop_name/owner_name, so the server seeds placeholders from the profile
    // (see mapProfileToUser in lib/auth.ts). On success the root guard routes in.
    const res = await signInWithGoogle();
    setGoogleLoading(false);
    if (!res.ok && !res.cancelled) setError(res.error ?? 'Google sign-in failed. Please try again.');
  }

  return (
    <View style={{ flex: 1, backgroundColor: colors.pageBg }}>
      <View style={{ paddingTop: insets.top + 8, paddingHorizontal: 24, paddingBottom: 8, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <Pressable onPress={() => router.back()} hitSlop={8} style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: colors.card, alignItems: 'center', justifyContent: 'center' }}>
          <Icon name="chevron-left" size={22} color={colors.textPrimary} />
        </Pressable>
      </View>

      <ScrollView contentContainerStyle={{ paddingHorizontal: 28, paddingBottom: insets.bottom + 24 }} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
        <View style={{ gap: 6, marginBottom: 24 }}>
          <Text variant="title">Create account</Text>
          <Text variant="body">Set up your shop in under a minute</Text>
        </View>

        <View style={{ gap: 16 }}>
          <TextField label="Shop Name" icon="home" value={shopName} onChangeText={setShopName} placeholder="e.g. Zara Fashion House" />
          <TextField label="Owner Name" icon="user" value={ownerName} onChangeText={setOwnerName} placeholder="e.g. Arjun Mehta" />
          <TextField label="Email" icon="mail" value={email} onChangeText={setEmail} placeholder="you@example.com" email />
          <View style={{ gap: 8 }}>
            <TextField label="Password" icon="lock" value={password} onChangeText={setPassword} placeholder="At least 8 characters" secure />
            {password.length > 0 ? (
              <View style={{ gap: 4, paddingHorizontal: 2 }}>
                {passwordRules.map((r) => (
                  <View key={r.label} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    <Icon name={r.ok ? 'check-circle' : 'circle'} size={13} color={r.ok ? colors.emerald : colors.textTertiary} />
                    <Text variant="caption" color={r.ok ? colors.emerald700 : colors.textTertiary}>
                      {r.label}
                    </Text>
                  </View>
                ))}
              </View>
            ) : null}
          </View>

          <View style={{ gap: 10 }}>
            <Text variant="overline" style={{ letterSpacing: 0.4 }}>
              What do you sell?
            </Text>
            <BusinessTypePicker value={businessType} onSelect={setBusinessType} />
          </View>

          {error ? (
            <Text variant="caption" color={colors.alertText}>
              {error}
            </Text>
          ) : null}

          <Pressable onPress={createAccount} disabled={!valid || loading} style={{ opacity: valid ? 1 : 0.5, marginTop: 4 }}>
            <GradientCard colors={gradients.revenue} style={{ height: 52, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center' }}>
              {loading ? (
                <ActivityIndicator color={colors.white} />
              ) : (
                <Text variant="bodyStrong" color={colors.white} style={{ fontSize: 16 }}>
                  Create Account
                </Text>
              )}
            </GradientCard>
          </Pressable>

          <OrDivider />
          <GoogleButton onPress={onGoogle} loading={googleLoading} disabled={loading} />

          <Text variant="body" style={{ textAlign: 'center', marginTop: 8 }}>
            Already have an account?{' '}
            <Text variant="bodyStrong" color={colors.teal} onPress={() => router.back()}>
              Sign in
            </Text>
          </Text>
        </View>
      </ScrollView>
    </View>
  );
}
