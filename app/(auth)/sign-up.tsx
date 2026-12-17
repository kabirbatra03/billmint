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
import { signUp } from '@/lib/auth';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { User, Lock, Eye, EyeOff, Users } from '@/components/ui/icons';
import { useLanguage } from '@/components/providers/LanguageProvider';
import { isJoinCode, normalizeJoinCode, setPendingJoinCode } from '@/lib/shop-access';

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

export default function SignUpScreen() {
  const { t } = useLanguage();
  const router = useRouter();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [joinCode, setJoinCode] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSignUp = async () => {
    if (!name.trim() || !email.trim() || !password) {
      setError(t('Please fill in all fields.'));
      return;
    }
    if (password !== confirm) {
      setError(t('Passwords do not match.'));
      return;
    }
    if (password.length < 8) {
      setError(t('Password must be at least 8 characters.'));
      return;
    }
    const cleanJoinCode = normalizeJoinCode(joinCode);
    if (cleanJoinCode && !isJoinCode(cleanJoinCode)) {
      setError(t('Enter a valid 6-digit join code.'));
      return;
    }

    setLoading(true);
    setError(null);
    setPendingJoinCode(cleanJoinCode || null);
    try {
      const result = await signUp.email({
        name: name.trim(),
        email: email.trim(),
        password,
      });
      if (result.error) {
        setPendingJoinCode(null);
        setError(result.error.message ?? t('Could not create account. Please try again.'));
      }
    } catch (err: any) {
      setPendingJoinCode(null);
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
              <Text className="text-2xl font-bold text-foreground">{t('Create your account')}</Text>
              <Text className="text-sm text-muted-foreground">{t('Start your free trial')}</Text>
            </View>
          </View>

          {/* Form */}
          <View className="gap-4">
            <Input
              label={t('Full Name')}
              placeholder="Arjun Mehta"
              value={name}
              onChangeText={setName}
              leftIcon={<User size={20} color="#64748b" />}
            />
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
              <Text className="text-xs font-medium text-muted-foreground uppercase tracking-wider">{t('Password')}</Text>
              <PasswordInput value={password} onChangeText={setPassword} placeholder={t('Password')} />
            </View>
            <View className="gap-2">
              <Text className="text-xs font-medium text-muted-foreground uppercase tracking-wider">{t('Confirm Password')}</Text>
              <PasswordInput
                value={confirm}
                onChangeText={setConfirm}
                placeholder={t('Confirm password')}
              />
            </View>
            <Input
              label={t('Shop Join Code (Optional)')}
              placeholder={t('6-digit code from shop owner')}
              value={joinCode}
              onChangeText={(value) => setJoinCode(normalizeJoinCode(value))}
              keyboardType="number-pad"
              maxLength={6}
              leftIcon={<Users size={20} color="#64748b" />}
            />

            {error && (
              <Text className="text-sm text-destructive text-center">{error}</Text>
            )}

            <Button onPress={handleSignUp} loading={loading} size="lg" className="w-full">{t('Create Account')}</Button>
          </View>

          {/* Footer */}
          <Pressable
            onPress={() => router.push('/(auth)/sign-in')}
            className="self-center"
          >
            <Text className="text-sm text-muted-foreground">{t('Already have an account?')}{' '}<Text className="text-primary font-semibold">{t('Sign in')}</Text>
            </Text>
          </Pressable>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
