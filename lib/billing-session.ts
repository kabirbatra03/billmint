import { createContext, useContext } from 'react';

export const BillingSessionContext = createContext<{ owner?: string; online: boolean }>({ online: true });

export function useBillingSession() {
  return useContext(BillingSessionContext);
}
