// Better Auth client — used by the app (login/signup, session, sign-out).
// Sessions cache in SecureStore so there's no loading flash on relaunch.

import { createAuthClient } from 'better-auth/react';
import { expoClient } from '@better-auth/expo/client';
import { inferAdditionalFields } from 'better-auth/client/plugins';
import * as SecureStore from 'expo-secure-store';

const baseURL = process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:8081';

export const authClient = createAuthClient({
  baseURL,
  plugins: [
    // Mirror the server's user.additionalFields so signUp accepts them and the
    // session user is typed with them (kept in sync manually — no server import,
    // which would bundle the Turso token into the app).
    inferAdditionalFields({
      user: {
        shop_name: { type: 'string' },
        owner_name: { type: 'string' },
        phone: { type: 'string', required: false },
        business_type: { type: 'string', required: false },
        profile_completed: { type: 'boolean', required: false },
        low_stock_threshold: { type: 'number', required: false },
        low_stock_alerts: { type: 'boolean', required: false },
      },
    }),
    expoClient({
      scheme: 'billmintnew',
      storagePrefix: 'billmint',
      storage: SecureStore,
    }),
  ],
});
