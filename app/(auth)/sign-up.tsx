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

export default function SignUpScreen() {
  const router = useRouter();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSignUp = async () => {
    if (!name.trim() || !email.trim() || !password) {
      setError('Please fill in all fields.');
      return;
    }
    if (password !== confirm) {
      setError('Passwords do not match.');
      return;
    }
    if (password.length < 8) {
      setError('Password must be at least 8 characters.');
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const result = await signUp.email({
        name: name.trim(),
        email: email.trim(),
        password,
        callbackURL: '/(tabs)',
      });
      if (result.error) {
        setError(result.error.message ?? 'Could not create account. Please try again.');
      } else {
        router.replace('/(tabs)');
      }
    } catch (err: any) {
      setError(err?.message ?? 'Something went wrong. Please try again.');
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
              <Text className="text-2xl font-bold text-foreground">Create your account</Text>
              <Text className="text-sm text-muted-foreground">Start your free trial</Text>
            </View>
          </View>

          {/* Form */}
          <View className="gap-4">
            <Input
              label="Full Name"
              placeholder="Arjun Mehta"
              value={name}
              onChangeText={setName}
              leftIcon={<User size={20} color="#64748b" />}
            />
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
              <Text className="text-xs font-medium text-muted-foreground uppercase tracking-wider">
                Password
              </Text>
              <PasswordInput value={password} onChangeText={setPassword} placeholder="Password" />
            </View>
            <View className="gap-2">
              <Text className="text-xs font-medium text-muted-foreground uppercase tracking-wider">
                Confirm Password
              </Text>
              <PasswordInput
                value={confirm}
                onChangeText={setConfirm}
                placeholder="Confirm password"
              />
            </View>

            {error && (
              <Text className="text-sm text-destructive text-center">{error}</Text>
            )}

            <Button onPress={handleSignUp} loading={loading} size="lg" className="w-full">
              Create Account
            </Button>
          </View>

          {/* Footer */}
          <Pressable
            onPress={() => router.push('/(auth)/sign-in')}
            className="self-center"
          >
            <Text className="text-sm text-muted-foreground">
              Already have an account?{' '}
              <Text className="text-primary font-semibold">Sign in</Text>
            </Text>
          </Pressable>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
