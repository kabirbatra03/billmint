import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { View, Text, ActivityIndicator, AppState } from 'react-native';
import { useNetworkState } from 'expo-network';
import { signOut, useSession } from '@/lib/auth';
import { api, ApiError } from '@/lib/api';
import { BillingSessionContext } from '@/lib/billing-session';
import { colors } from '@/constants/colors';
import {
  allowBillingSignOut,
  cacheBillingSession,
  cachedBillingSession,
  clearBillingCache,
  refreshBillingResource,
  syncBilling,
  useBillingSnapshot,
} from '@/lib/offline-billing';
import { consumePendingJoinCode, isJoinCode, normalizeJoinCode, type ShopContext } from '@/lib/shop-access';
import { useCartStore } from '@/store/cartStore';
import { useLanguage } from '@/components/providers/LanguageProvider';
import { ScreenWrapper } from '@/components/ui/ScreenWrapper';
import { Card } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { Button } from '@/components/ui/Button';
import { Shield } from '@/components/ui/icons';
import { DeleteAccountSection } from '@/components/DeleteAccountSection';

function RevokedAccessScreen({
  owner,
  previousShopId,
  onJoined,
}: {
  owner: string;
  previousShopId: string;
  onJoined: (shop: ShopContext) => void;
}) {
  const { t } = useLanguage();
  const [code, setCode] = useState('');
  const [joining, setJoining] = useState(false);
  const [signingOutNow, setSigningOutNow] = useState(false);
  const [error, setError] = useState('');

  const handleJoin = async () => {
    const clean = normalizeJoinCode(code);
    if (!isJoinCode(clean)) {
      setError(t('Enter a valid 6-digit join code.'));
      return;
    }
    setError('');
    setJoining(true);
    try {
      const response = await api<{ shop: ShopContext }>('/api/shop/join', {
        method: 'POST',
        body: JSON.stringify({ code: clean }),
      });
      if (response.shop.shopId !== previousShopId) {
        await clearBillingCache(owner);
        useCartStore.getState().clearCart();
      }
      onJoined(response.shop);
    } catch (err) {
      setError(err instanceof Error ? err.message : t('Could not join shop.'));
    } finally {
      setJoining(false);
    }
  };

  const handleSignOut = async () => {
    setSigningOutNow(true);
    try {
      const result = await signOut();
      if (result.error) throw new Error(result.error.message ?? t('Could not sign out.'));
      await clearBillingCache(owner);
      cacheBillingSession(null);
      useCartStore.getState().clearCart();
    } catch (err) {
      setError(err instanceof Error ? err.message : t('Could not sign out.'));
    } finally {
      setSigningOutNow(false);
    }
  };

  return (
    <ScreenWrapper contentClassName="flex-grow justify-center px-6 py-8 gap-4">
      <Card className="p-6 items-center">
        <View className="w-14 h-14 rounded-2xl bg-red-50 items-center justify-center mb-4">
          <Shield size={28} color="#dc2626" />
        </View>
        <Text className="text-xl font-bold text-foreground text-center">
          {t('Shop access removed')}
        </Text>
        <Text className="text-sm text-muted-foreground text-center mt-2 leading-5">
          {t('Your shop owner removed your access. Enter a new 6-digit join code or sign out.')}
        </Text>

        <View className="w-full mt-5">
          <Input
            label={t('Shop Join Code')}
            placeholder="000000"
            value={code}
            onChangeText={(value) => setCode(normalizeJoinCode(value))}
            keyboardType="number-pad"
            error={error || undefined}
          />
        </View>

        <Button
          onPress={handleJoin}
          loading={joining}
          disabled={joining || signingOutNow}
          className="w-full mt-4"
        >
          {joining ? t('Joining shop...') : t('Join Shop')}
        </Button>

        <Button
          variant="outline"
          onPress={handleSignOut}
          loading={signingOutNow}
          disabled={joining || signingOutNow}
          className="w-full mt-3"
        >
          {signingOutNow ? t('Signing out...') : t('Sign Out')}
        </Button>
      </Card>

      <DeleteAccountSection />
    </ScreenWrapper>
  );
}

export function AuthProvider({ children }: { children: (signedIn: boolean) => React.ReactNode }) {
  const { data: session, isPending, error, refetch } = useSession();
  const network = useNetworkState();
  const online = network.isConnected !== false && network.isInternetReachable !== false;
  const failureStatus = error && 'status' in error ? Number(error.status) : 0;
  const unavailable = Boolean(error && (!failureStatus || failureStatus >= 500));
  const fallback = useRef(false);
  const navigatorMounted = useRef(false);
  const cached = cachedBillingSession();
  const owner = session?.user.id ?? (unavailable || (isPending && fallback.current)
    ? cached?.owner : undefined);
  const previousOwner = useRef(owner);
  const { data } = useBillingSnapshot(owner);
  const pending = data.pending.length;

  const [shop, setShop] = useState<ShopContext | undefined>(() =>
    owner && cached?.owner === owner ? cached.shop : undefined
  );
  const [shopLoading, setShopLoading] = useState(false);
  const [joinCodeError, setJoinCodeError] = useState<string | undefined>(undefined);
  const shopOwnerRef = useRef<string | undefined>(owner && cached?.owner === owner ? owner : undefined);

  useLayoutEffect(() => {
    if (!isPending) fallback.current = unavailable && Boolean(owner);
    if (isPending && !owner) return;
    navigatorMounted.current = true;
    if (previousOwner.current === owner) return;
    useCartStore.getState().clearCart();
    previousOwner.current = owner;
    setJoinCodeError(undefined);
    const nextCached = cachedBillingSession();
    if (owner && nextCached?.owner === owner && nextCached.shop) {
      setShop(nextCached.shop);
      shopOwnerRef.current = owner;
    } else {
      setShop(undefined);
      shopOwnerRef.current = undefined;
    }
  }, [isPending, owner, unavailable]);

  useLayoutEffect(() => {
    if (isPending || unavailable) return;
    try {
      cacheBillingSession(session
        ? {
          owner: session.user.id,
          expiresAt: new Date(session.session.expiresAt).getTime(),
          shop: shopOwnerRef.current === session.user.id ? shop : undefined,
        }
        : null);
    } catch {
      // The live session remains usable even if device storage is unavailable.
    }
  }, [isPending, session, shop, unavailable]);

  const persistShop = useCallback((forOwner: string, nextShop: ShopContext) => {
    shopOwnerRef.current = forOwner;
    setShop(nextShop);
    try {
      const current = cachedBillingSession();
      if (current && current.owner === forOwner) {
        cacheBillingSession({ ...current, shop: nextShop });
      }
    } catch {
      // Ignore storage errors.
    }
  }, []);

  const refreshShop = useCallback(async (): Promise<ShopContext | undefined> => {
    if (!owner || !online) return shop;
    setShopLoading(true);
    try {
      const pendingCode = consumePendingJoinCode();
      if (pendingCode) {
        try {
          const joined = await api<{ shop: ShopContext }>('/api/shop/join', {
            method: 'POST',
            body: JSON.stringify({ code: pendingCode }),
          });
          await clearBillingCache(owner);
          useCartStore.getState().clearCart();
          setJoinCodeError(undefined);
          persistShop(owner, joined.shop);
          return joined.shop;
        } catch (err) {
          setJoinCodeError(err instanceof Error ? err.message : 'Could not join shop with that code.');
        }
      }
      const response = await api<{ shop: ShopContext }>('/api/shop/me');
      const previousShopId =
        (shopOwnerRef.current === owner ? shop?.shopId : undefined) ??
        (cachedBillingSession()?.owner === owner ? cachedBillingSession()?.shop?.shopId : undefined);
      if (previousShopId && previousShopId !== response.shop.shopId) {
        await clearBillingCache(owner);
        useCartStore.getState().clearCart();
      }
      persistShop(owner, response.shop);
      return response.shop;
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        setShop(undefined);
      }
      return undefined;
    } finally {
      setShopLoading(false);
    }
  }, [online, owner, persistShop, shop]);

  useEffect(() => {
    if (!online) return;
    if (unavailable) {
      const timer = setInterval(() => void refetch(), 15_000);
      return () => clearInterval(timer);
    }
  }, [online, unavailable, refetch]);

  useEffect(() => {
    if (!online || !owner) return;
    void refreshShop();
  }, [online, owner]);

  useEffect(() => {
    if (!online || !owner || !shop || shop.status !== 'active') return;
    const { canBill, canInventory } = shop.permissions;
    const refresh = () => {
      if (canBill) {
        void syncBilling(owner).then(() => refreshBillingResource(owner, 'products'));
        void refreshBillingResource(owner, 'customers');
        void refreshBillingResource(owner, 'profile');
      } else if (canInventory) {
        void refreshBillingResource(owner, 'products');
      }
    };
    refresh();
    const foreground = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        void refreshShop();
        refresh();
      }
    });
    const timer = setInterval(refresh, pending ? 15_000 : 60_000);
    return () => {
      foreground.remove();
      clearInterval(timer);
    };
  }, [online, owner, pending, refreshShop, shop]);

  if ((isPending && !owner && !navigatorMounted.current) || (Boolean(owner) && !shop && shopLoading)) {
    return (
      <View className="flex-1 items-center justify-center bg-background">
        <ActivityIndicator size="large" color={colors.light.primary} />
      </View>
    );
  }

  return (
    <BillingSessionContext.Provider
      value={{
        owner,
        online: online && !unavailable,
        shop,
        shopLoading,
        joinCodeError,
        clearJoinCodeError: () => setJoinCodeError(undefined),
        refreshShop,
      }}
    >
      {owner && shop?.status === 'revoked' ? (
        <RevokedAccessScreen
          owner={owner}
          previousShopId={shop.shopId}
          onJoined={(nextShop) => persistShop(owner, nextShop)}
        />
      ) : (
        children(Boolean(owner))
      )}
    </BillingSessionContext.Provider>
  );
}
