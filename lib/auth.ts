import { createAuthClient } from 'better-auth/react';
import { expoClient } from '@better-auth/expo/client';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

export const nativeApiOrigin = process.env.EXPO_PUBLIC_BETTER_AUTH_URL ?? 'http://localhost:8081';

const authClient = createAuthClient({
  baseURL: Platform.OS === 'web' ? undefined : nativeApiOrigin,
  plugins: [
    expoClient({
      scheme: 'billmint',
      storage: SecureStore,
    }),
  ],
});

export { authClient };
export const { signIn, signUp, signOut, useSession } = authClient;
