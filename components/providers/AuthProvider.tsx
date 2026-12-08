import { useEffect, useLayoutEffect, useRef } from 'react';
import { View, ActivityIndicator, AppState } from 'react-native';
import { useNetworkState } from 'expo-network';
import { useSession } from '@/lib/auth';
import { BillingSessionContext } from '@/lib/billing-session';
import { colors } from '@/constants/colors';
import { cacheBillingSession, cachedBillingSession, refreshBillingResource, syncBilling, useBillingSnapshot } from '@/lib/offline-billing';
import { useCartStore } from '@/store/cartStore';

export function AuthProvider({ children }: { children: (signedIn: boolean) => React.ReactNode }) {
  const { data: session, isPending, error, refetch } = useSession();
  const network = useNetworkState();
  const online = network.isConnected !== false && network.isInternetReachable !== false;
  const failureStatus = error && 'status' in error ? Number(error.status) : 0;
  const unavailable = Boolean(error && (!failureStatus || failureStatus >= 500));
  const fallback = useRef(false);
  const navigatorMounted = useRef(false);
  const owner = session?.user.id ?? (unavailable || (isPending && fallback.current)
    ? cachedBillingSession()?.owner : undefined);
  const previousOwner = useRef(owner);
  const { data } = useBillingSnapshot(owner);
  const pending = data.pending.length;

  useLayoutEffect(() => {
    if (!isPending) fallback.current = unavailable && Boolean(owner);
    if (isPending && !owner) return;
    navigatorMounted.current = true;
    if (previousOwner.current === owner) return;
    useCartStore.getState().clearCart();
    previousOwner.current = owner;
  }, [isPending, owner, unavailable]);

  useLayoutEffect(() => {
    if (isPending || unavailable) return;
    try {
      cacheBillingSession(session
        ? { owner: session.user.id, expiresAt: new Date(session.session.expiresAt).getTime() }
        : null);
    } catch {
      // The live session remains usable even if device storage is unavailable.
    }
  }, [isPending, session, unavailable]);

  useEffect(() => {
    if (!online) return;
    if (unavailable) {
      const timer = setInterval(() => void refetch(), 15_000);
      return () => clearInterval(timer);
    }
  }, [online, unavailable, refetch]);

  useEffect(() => {
    if (!online || !owner) return;
    const refresh = () => {
      void syncBilling(owner).then(() => refreshBillingResource(owner, 'products'));
      void refreshBillingResource(owner, 'customers');
      void refreshBillingResource(owner, 'profile');
    };
    refresh();
    const foreground = AppState.addEventListener('change', (state) => {
      if (state === 'active') refresh();
    });
    const timer = setInterval(refresh, pending ? 15_000 : 60_000);
    return () => {
      foreground.remove();
      clearInterval(timer);
    };
  }, [online, owner, pending]);

  if (isPending && !owner && !navigatorMounted.current) {
    return (
      <View className="flex-1 items-center justify-center bg-background">
        <ActivityIndicator size="large" color={colors.light.primary} />
      </View>
    );
  }

  return (
    <BillingSessionContext.Provider value={{ owner, online: online && !unavailable }}>
      {children(Boolean(owner))}
    </BillingSessionContext.Provider>
  );
}
