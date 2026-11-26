import { useLayoutEffect, useRef } from 'react';
import { View, ActivityIndicator } from 'react-native';
import { useSession } from '@/lib/auth';
import { colors } from '@/constants/colors';
import { useCartStore } from '@/store/cartStore';

export function AuthProvider({ children }: { children: (signedIn: boolean) => React.ReactNode }) {
  const { data: session, isPending } = useSession();
  const owner = session?.user.id;
  const previousOwner = useRef(owner);

  useLayoutEffect(() => {
    if (isPending || previousOwner.current === owner) return;
    useCartStore.getState().clearCart();
    previousOwner.current = owner;
  }, [isPending, owner]);

  if (isPending) {
    return (
      <View className="flex-1 items-center justify-center bg-background">
        <ActivityIndicator size="large" color={colors.light.primary} />
      </View>
    );
  }

  return children(Boolean(owner));
}
