import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { View, ActivityIndicator } from 'react-native';
import { useFonts, PlusJakartaSans_400Regular, PlusJakartaSans_500Medium, PlusJakartaSans_600SemiBold, PlusJakartaSans_700Bold } from '@expo-google-fonts/plus-jakarta-sans';
import { AuthProvider } from '@/components/providers/AuthProvider';
import { LanguageProvider } from '@/components/providers/LanguageProvider';
import { colors } from '@/constants/colors';
import '@/global.css';

export default function RootLayout() {
  const [fontsLoaded] = useFonts({
    PlusJakartaSans_400Regular,
    PlusJakartaSans_500Medium,
    PlusJakartaSans_600SemiBold,
    PlusJakartaSans_700Bold,
  });

  if (!fontsLoaded) {
    return (
      <View className="flex-1 items-center justify-center bg-background">
        <ActivityIndicator size="large" color={colors.light.primary} />
      </View>
    );
  }

  return (
    <LanguageProvider>
      <SafeAreaProvider>
        <AuthProvider>
          {(signedIn) => (
            <Stack screenOptions={{ headerShown: false }}>
              <Stack.Protected guard={!signedIn}>
                <Stack.Screen name="(onboarding)" />
                <Stack.Screen name="(auth)" />
              </Stack.Protected>
              <Stack.Protected guard={signedIn}>
                <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
                <Stack.Screen name="invoices" />
                <Stack.Screen name="udhaar/index" />
                <Stack.Screen name="udhaar/[id]" />
                <Stack.Screen name="marketplaces/index" />
                <Stack.Screen name="reports" />
                <Stack.Screen
                  name="scan"
                  options={{ presentation: 'fullScreenModal', headerShown: false }}
                />
                <Stack.Screen
                  name="scan/quick-bill"
                  options={{ presentation: 'modal', headerShown: false }}
                />
                <Stack.Screen
                  name="product/[id]"
                  options={{ presentation: 'modal', headerShown: false }}
                />
                <Stack.Screen
                  name="inventory/add"
                  options={{ presentation: 'modal', headerShown: false }}
                />
                <Stack.Screen
                  name="inventory/edit"
                  options={{ presentation: 'modal', headerShown: false }}
                />
                <Stack.Screen name="inventory/supplier-bill" options={{ presentation: 'modal' }} />
                <Stack.Screen
                  name="customer/select"
                  options={{ presentation: 'modal', headerShown: false }}
                />
                <Stack.Screen
                  name="invoice/review"
                  options={{ presentation: 'modal', headerShown: false }}
                />
                <Stack.Screen
                  name="invoice/success"
                  options={{ presentation: 'fullScreenModal', headerShown: false }}
                />
                <Stack.Screen
                  name="settings"
                  options={{ presentation: 'modal', headerShown: false }}
                />
                <Stack.Screen name="inventory/search" options={{ presentation: 'modal' }} />
                <Stack.Screen name="scan/matches" />
              </Stack.Protected>
            </Stack>
          )}
        </AuthProvider>
        <StatusBar style="auto" />
      </SafeAreaProvider>
    </LanguageProvider>
  );
}
