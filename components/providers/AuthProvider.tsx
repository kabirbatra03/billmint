import { useEffect, useState, useRef } from 'react';
import { useRouter, useSegments, usePathname } from 'expo-router';
import { View, ActivityIndicator } from 'react-native';
import { useSession } from '@/lib/auth';
import { colors } from '@/constants/colors';

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const { data: session, isPending } = useSession();
  const segments = useSegments();
  const pathname = usePathname();
  const router = useRouter();
  const [ready, setReady] = useState(false);
  const hasRedirected = useRef(false);
  const prevSessionRef = useRef(session);

  useEffect(() => {
    if (isPending) return;

    // Reset the redirect guard whenever the auth state flips so sign-out/sign-in
    // cycles continue to route the user correctly.
    if (prevSessionRef.current !== session) {
      hasRedirected.current = false;
      prevSessionRef.current = session;
    }

    const inAuthGroup = segments[0] === '(auth)';
    const inOnboarding = segments[0] === '(onboarding)';

    // Only redirect once to prevent race conditions during navigator setup.
    if (hasRedirected.current) return;

    const target = !session && !inAuthGroup && !inOnboarding
      ? '/(onboarding)/language'
      : session && (inAuthGroup || inOnboarding)
      ? '/(tabs)'
      : null;

    if (!target) {
      setReady(true);
      return;
    }

    hasRedirected.current = true;

    // Defer the navigation action until the navigator has committed its initial
    // state. Using requestAnimationFrame avoids cross-navigator replace issues
    // (e.g. GO_BACK not handled) during the first render pass.
    const frame = requestAnimationFrame(() => {
      const isCrossGroupRedirect =
        target === '/(tabs)'
          ? inAuthGroup || inOnboarding
          : target === '/(onboarding)/language' && segments[0] === '(tabs)';

      if (isCrossGroupRedirect) {
        // navigate avoids trying to pop the only screen in the source stack,
        // which is what triggers the "GO_BACK not handled" warning.
        router.navigate(target as any);
      } else {
        router.replace(target as any);
      }

      // Show children once the redirect has been dispatched.
      setReady(true);
    });

    return () => cancelAnimationFrame(frame);
  }, [session, isPending, segments, pathname, router]);

  if (isPending || !ready) {
    return (
      <View className="flex-1 items-center justify-center bg-background">
        <ActivityIndicator size="large" color={colors.light.primary} />
      </View>
    );
  }

  return <>{children}</>;
}
