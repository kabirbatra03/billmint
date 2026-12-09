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
import { signIn, useSession } from '@/lib/auth';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { User, Lock, Eye, EyeOff } from '@/components/ui/icons';
import { useLanguage } from '@/components/providers/LanguageProvider';

function PasswordInput({
  value,
  onChangeText,
  placeholder,
}: {
  value: string;
  onChangeText: (text: string) => void;
  placeholder: string;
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

export default function SignInScreen() {
  const { t } = useLanguage();
  const router = useRouter();
  const { refetch } = useSession();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSignIn = async () => {
    if (!email.trim() || !password) {
      setError(t('Please enter your email and password.'));
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const result = await signIn.email({
        email: email.trim(),
        password,
        fetchOptions: { disableSignal: true },
      });
      if (result.error) {
        setError(result.error.message ?? t('Sign in failed. Please try again.'));
      } else {
        await refetch();
      }
    } catch (err: any) {
      setError(err?.message ?? t('Something went wrong. Please try again.'));
    } finally {
      setLoading(false);
    }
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
              <Text className="text-2xl font-bold text-foreground">{t('Welcome back')}</Text>
              <Text className="text-sm text-muted-foreground">{t('Sign in to your BillMint account')}</Text>
            </View>
          </View>

          {/* Form */}
          <View className="gap-4">
            <Input
              label={t('Email')}
              placeholder="you@example.com"
              value={email}
              onChangeText={setEmail}
              keyboardType="email-address"
              autoCapitalize="none"
              leftIcon={<User size={20} color="#64748b" />}
            />
            <View className="gap-2">
              <PasswordInput value={password} onChangeText={setPassword} placeholder={t('Password')} />
              <Pressable
                onPress={() => alert(t('Forgot password flow coming soon.'))}
                className="self-end"
              >
                <Text className="text-sm text-primary font-medium">{t('Forgot password?')}</Text>
              </Pressable>
            </View>

            {error && (
              <Text className="text-sm text-destructive text-center">{error}</Text>
            )}

            <Button onPress={handleSignIn} loading={loading} size="lg" className="w-full">{t('Sign In')}</Button>
          </View>

          {/* Footer */}
          <Pressable
            onPress={() => router.push('/(auth)/sign-up')}
            className="self-center"
          >
            <Text className="text-sm text-muted-foreground">{t('New to BillMint?')}{' '}<Text className="text-primary font-semibold">{t('Create account')}</Text>
            </Text>
          </Pressable>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
