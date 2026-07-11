import { useState } from 'react';
import { ActivityIndicator, Pressable, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { Text } from '@/components/ui/text';
import { Icon } from '@/components/ui/icon';
import { GradientCard } from '@/components/ui/card';
import { GoogleButton, OrDivider } from '@/components/ui/social-auth';
import { colors, gradients, radius } from '@/theme/tokens';
import { authClient } from '@/lib/auth-client';
import { apiFetch } from '@/lib/api';
import { signInWithGoogle } from '@/lib/social-google';

function Field({
  label,
  icon,
  value,
  onChangeText,
  placeholder,
  secure,
  email,
  invalid,
}: {
  label: string;
  icon: string;
  value: string;
  onChangeText: (t: string) => void;
  placeholder: string;
  secure?: boolean;
  email?: boolean;
  invalid?: boolean;
}) {
  const [reveal, setReveal] = useState(false);
  return (
    <View style={{ gap: 8 }}>
      <Text variant="overline" style={{ letterSpacing: 0.4 }}>
        {label}
      </Text>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: colors.tintSlate, borderWidth: 1, borderColor: invalid ? colors.alertText : colors.border, borderRadius: radius.md, borderCurve: 'continuous', paddingHorizontal: 14, height: 52 }}>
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
          autoComplete={email ? 'email' : secure ? 'password' : 'off'}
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

export default function Login() {
  const insets = useSafeAreaInsets();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const emailValid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
  const valid = emailValid && password.length >= 6;

  async function signIn() {
    if (!valid || loading) return;
    setLoading(true);
    setError(null);
    const { error } = await authClient.signIn.email({ email: email.trim(), password });
    setLoading(false);
    if (error) {
      const m = (error.message ?? '').toLowerCase();
      if (error.status === 401 || m.includes('invalid') || m.includes('password')) {
        // The failure may just mean this email is a Google-only account with no
        // password. Check, and point the vendor at the right button if so.
        const hint = await apiFetch<{ socialOnly: boolean; google: boolean }>('/api/account-provider', {
          method: 'POST',
          body: JSON.stringify({ email: email.trim() }),
        }).catch(() => null);
        if (hint?.google) {
          setError('You signed up with Google. Tap “Continue with Google” below to sign in.');
        } else {
          setError('Wrong email or password. New to BillMint? Tap “Create account” below.');
        }
      } else {
        setError(error.message ?? 'Sign in failed. Please try again.');
      }
      return;
    }
    // The session store updates → the root layout's auth guard routes to the app.
  }

  async function onGoogle() {
    if (googleLoading) return;
    setGoogleLoading(true);
    setError(null);
    // Native account picker → ID token → Better Auth. On success the session
    // store updates and the root guard routes in, same as email sign-in.
    const res = await signInWithGoogle();
    setGoogleLoading(false);
    if (!res.ok && !res.cancelled) setError(res.error ?? 'Google sign-in failed. Please try again.');
  }

  return (
    <View style={{ flex: 1, backgroundColor: colors.pageBg, paddingTop: insets.top, paddingBottom: insets.bottom, paddingHorizontal: 28, justifyContent: 'center' }}>
      <View style={{ alignItems: 'center', gap: 6, marginBottom: 28 }}>
        <View style={{ width: 64, height: 64, borderRadius: 20, borderCurve: 'continuous', backgroundColor: colors.teal, alignItems: 'center', justifyContent: 'center', marginBottom: 8 }}>
          <Text variant="title" color={colors.white}>
            B
          </Text>
        </View>
        <Text variant="title">Welcome back</Text>
        <Text variant="body">Sign in to your BillMint account</Text>
      </View>

      <View style={{ gap: 16 }}>
        <Field label="Email" icon="mail" value={email} onChangeText={setEmail} placeholder="you@example.com" email invalid={!!error} />
        <Field label="Password" icon="lock" value={password} onChangeText={setPassword} placeholder="Your password" secure invalid={!!error} />

        {error ? (
          <Text variant="caption" color={colors.alertText}>
            {error}
          </Text>
        ) : null}

        <Pressable onPress={signIn} disabled={!valid || loading} style={{ opacity: valid ? 1 : 0.5 }}>
          <GradientCard colors={gradients.revenue} style={{ height: 52, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center' }}>
            {loading ? (
              <ActivityIndicator color={colors.white} />
            ) : (
              <Text variant="bodyStrong" color={colors.white} style={{ fontSize: 16 }}>
                Sign In
              </Text>
            )}
          </GradientCard>
        </Pressable>

        <OrDivider />
        <GoogleButton onPress={onGoogle} loading={googleLoading} disabled={loading} />

        <Text variant="body" style={{ textAlign: 'center', marginTop: 8 }}>
          New to BillMint?{' '}
          <Text variant="bodyStrong" color={colors.teal} onPress={() => router.push('/signup')}>
            Create account
          </Text>
        </Text>
      </View>
    </View>
  );
}
