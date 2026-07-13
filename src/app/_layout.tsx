import { useEffect } from 'react';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import {
  useFonts,
  PlusJakartaSans_400Regular,
  PlusJakartaSans_500Medium,
  PlusJakartaSans_600SemiBold,
  PlusJakartaSans_700Bold,
} from '@expo-google-fonts/plus-jakarta-sans';
import { AuthProvider, useAuth } from '@/providers/auth-provider';
import { QueryProvider } from '@/providers/query-provider';
import { CartProvider } from '@/providers/cart-provider';
import { ScanProvider } from '@/providers/scan-provider';

SplashScreen.preventAutoHideAsync();

function RootNavigator() {
  const { session, user, initializing } = useAuth();
  const authed = !!session;
  // Google sign-ups are authed but haven't set their shop details yet.
  const needsProfile = authed && !user?.profile_completed;

  useEffect(() => {
    if (!initializing) SplashScreen.hideAsync();
  }, [initializing]);

  // Keep the splash up until we know whether the user is signed in, so we
  // never flash the onboarding flow at an already-authenticated vendor.
  if (initializing) return null;

  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: '#f1f5f9' } }}>
      <Stack.Screen name="index" />

      <Stack.Protected guard={!authed}>
        <Stack.Screen name="(onboarding)" />
      </Stack.Protected>

      <Stack.Protected guard={needsProfile}>
        <Stack.Screen name="complete-profile" />
      </Stack.Protected>

      <Stack.Protected guard={authed && !needsProfile}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="add-item" options={{ presentation: 'modal' }} />
        <Stack.Screen name="product-search" options={{ presentation: 'modal' }} />
        <Stack.Screen name="scan-result" options={{ presentation: 'modal' }} />
        <Stack.Screen name="variant-select" options={{ presentation: 'modal' }} />
        <Stack.Screen name="customer-select" options={{ presentation: 'modal' }} />
        <Stack.Screen name="bill-review" />
        <Stack.Screen name="bill-success" options={{ presentation: 'modal', gestureEnabled: false }} />
        <Stack.Screen name="quick-bill" options={{ presentation: 'modal' }} />
        <Stack.Screen name="settings" />
      </Stack.Protected>
    </Stack>
  );
}

export default function RootLayout() {
  const [loaded] = useFonts({
    PlusJakartaSans_400Regular,
    PlusJakartaSans_500Medium,
    PlusJakartaSans_600SemiBold,
    PlusJakartaSans_700Bold,
  });

  if (!loaded) return null;

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <StatusBar style="dark" />
        <QueryProvider>
          <AuthProvider>
            <CartProvider>
              <ScanProvider>
                <RootNavigator />
              </ScanProvider>
            </CartProvider>
          </AuthProvider>
        </QueryProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
