import { createAuthClient } from 'better-auth/react';
import { expoClient } from '@better-auth/expo/client';
import * as SecureStore from 'expo-secure-store';

const authClient = createAuthClient({
  baseURL: process.env.EXPO_PUBLIC_BETTER_AUTH_URL ?? 'http://localhost:8081',
  plugins: [
    expoClient({
      scheme: 'billmint',
      storage: SecureStore,
    }),
  ],
});

export { authClient };
export const { signIn, signUp, signOut, useSession } = authClient;
