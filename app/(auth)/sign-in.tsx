import { useState } from 'react';
import { useRouter } from 'expo-router';
import {
  View,
  Text,
  TextInput,
  Pressable,
  ScrollView,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { signIn } from '@/lib/auth';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { User, Lock, Eye, EyeOff } from '@/components/ui/icons';

function PasswordInput({
  value,
  onChangeText,
  placeholder = 'Password',
}: {
  value: string;
  onChangeText: (text: string) => void;
  placeholder?: string;
}) {
  const [visible, setVisible] = useState(false);
  return (
    <View className="flex-row items-center bg-card border border-border rounded-xl px-4 py-3 gap-3">
      <Lock size={20} color="#64748b" />
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor="#94a3b8"
        secureTextEntry={!visible}
        className="flex-1 text-foreground text-base"
      />
      <Pressable onPress={() => setVisible((v) => !v)}>
        {visible ? <EyeOff size={20} color="#64748b" /> : <Eye size={20} color="#64748b" />}
      </Pressable>
    </View>
  );
}

function OrDivider() {
  return (
    <View className="flex-row items-center gap-3">
      <View className="flex-1 h-px bg-border" />
      <Text className="text-xs text-muted-foreground uppercase tracking-wider">or continue with</Text>
      <View className="flex-1 h-px bg-border" />
    </View>
  );
}

export default function SignInScreen() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSignIn = async () => {
    if (!email.trim() || !password) {
      setError('Please enter your email and password.');
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const result = await signIn.email({
        email: email.trim(),
        password,
        callbackURL: '/(tabs)',
      });
      if (result.error) {
        setError(result.error.message ?? 'Sign in failed. Please try again.');
      } else {
        router.replace('/(tabs)');
      }
    } catch (err: any) {
      setError(err?.message ?? 'Something went wrong. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleGoogle = async () => {
    try {
      await signIn.social({ provider: 'google', callbackURL: '/(tabs)' });
    } catch {
      // eslint-disable-next-line no-alert
      alert('Google sign-in is not configured yet.');
    }
  };

  const handleOtp = () => {
    // eslint-disable-next-line no-alert
    alert('OTP sign-in coming soon.');
  };

  return (
    <SafeAreaView className="flex-1 bg-background">
      <ScrollView
        className="flex-1"
        contentContainerClassName="flex-grow justify-center px-6 py-8"
        keyboardShouldPersistTaps="handled"
      >
        <View className="gap-6">
          {/* Header */}
          <View className="items-center gap-3">
            <View className="w-16 h-16 rounded-2xl bg-primary items-center justify-center">
              <Text className="text-primary-foreground text-3xl font-bold">B</Text>
            </View>
            <View className="items-center gap-1">
              <Text className="text-2xl font-bold text-foreground">Welcome back</Text>
              <Text className="text-sm text-muted-foreground">Sign in to your BillMint account</Text>
            </View>
          </View>

          {/* Form */}
          <View className="gap-4">
            <Input
              label="Email / Phone"
              placeholder="you@example.com"
              value={email}
              onChangeText={setEmail}
              keyboardType="email-address"
              autoCapitalize="none"
              leftIcon={<User size={20} color="#64748b" />}
            />
            <View className="gap-2">
              <PasswordInput value={password} onChangeText={setPassword} />
              <Pressable
                onPress={() => alert('Forgot password flow coming soon.')}
                className="self-end"
              >
                <Text className="text-sm text-primary font-medium">Forgot password?</Text>
              </Pressable>
            </View>

            {error && (
              <Text className="text-sm text-destructive text-center">{error}</Text>
            )}

            <Button onPress={handleSignIn} loading={loading} size="lg" className="w-full">
              Sign In
            </Button>
          </View>

          <OrDivider />

          {/* Social / OTP */}
          <View className="flex-row gap-3">
            <Button
              variant="outline"
              size="md"
              className="flex-1"
              onPress={handleGoogle}
            >
              <Text className="text-lg mr-2">G</Text> Google
            </Button>
            <Button
              variant="outline"
              size="md"
              className="flex-1"
              onPress={handleOtp}
            >
              <Text className="text-lg mr-2">🔢</Text> OTP
            </Button>
          </View>

          {/* Footer */}
          <Pressable
            onPress={() => router.push('/(auth)/sign-up')}
            className="self-center"
          >
            <Text className="text-sm text-muted-foreground">
              New to BillMint?{' '}
              <Text className="text-primary font-semibold">Create account</Text>
            </Text>
          </Pressable>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
