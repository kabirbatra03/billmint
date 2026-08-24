import { useCallback, useRef } from 'react';
import { useFocusEffect, useRouter } from 'expo-router';
import { View } from 'react-native';

export default function ScanTabPlaceholder() {
  const router = useRouter();
  const hasRedirected = useRef(false);

  useFocusEffect(
    useCallback(() => {
      // Only redirect the first time the scan tab is focused to avoid loops
      // when the user returns from the scan modal.
      if (hasRedirected.current) return;
      hasRedirected.current = true;

      // Push the full-screen scan modal on top of the tabs navigator.
      router.push('/scan' as any);
    }, [router])
  );

  return <View className="flex-1 bg-background" />;
}
