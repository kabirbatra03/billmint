import { createContext, useContext } from 'react';
import { EMPTY_PERMISSIONS, type ShopContext } from '@/lib/shop-access';

export type BillingSessionValue = {
  owner?: string;
  online: boolean;
  shop?: ShopContext;
  shopLoading: boolean;
  joinCodeError?: string;
  clearJoinCodeError: () => void;
  refreshShop: () => Promise<ShopContext | undefined>;
};

export const BillingSessionContext = createContext<BillingSessionValue>({
  online: true,
  shopLoading: false,
  clearJoinCodeError: () => {},
  refreshShop: async () => undefined,
});

export function useBillingSession() {
  return useContext(BillingSessionContext);
}

export function useShopPermissions() {
  const { shop, shopLoading, refreshShop } = useBillingSession();
  return {
    shop,
    role: shop?.role,
    permissions: shop?.permissions ?? EMPTY_PERMISSIONS,
    shopLoading,
    refreshShop,
  };
}
