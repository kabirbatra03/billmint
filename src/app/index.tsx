import { Redirect } from 'expo-router';
import { useAuth } from '@/providers/auth-provider';

export default function Index() {
  const { session, user } = useAuth();
  if (!session) return <Redirect href="/language" />;
  // Google sign-ups land here before finishing their shop details.
  if (!user?.profile_completed) return <Redirect href="/complete-profile" />;
  return <Redirect href="/(tabs)" />;
}
