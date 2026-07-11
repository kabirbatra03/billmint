// Native Google sign-in: opens the OS account picker via the Google SDK, gets an
// ID token on-device, and hands it to Better Auth (which verifies the token's
// audience against the client IDs configured in lib/auth.ts). On web there is no
// native SDK, so we fall back to Better Auth's server-side browser redirect flow.

import { Platform } from 'react-native';
import {
  GoogleSignin,
  isErrorWithCode,
  statusCodes,
} from '@react-native-google-signin/google-signin';
import { authClient } from '@/lib/auth-client';

let configured = false;

function ensureConfigured() {
  if (configured) return;
  GoogleSignin.configure({
    // Web client ID is the token audience Better Auth verifies against; the iOS
    // client ID lets the native iOS flow issue a token. Both are public.
    webClientId: process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID,
    iosClientId: process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID,
  });
  configured = true;
}

export type GoogleResult = { ok: boolean; cancelled?: boolean; error?: string };

export async function signInWithGoogle(): Promise<GoogleResult> {
  // Web: no native module — use the server-side redirect flow instead.
  if (Platform.OS === 'web') {
    const { error } = await authClient.signIn.social({ provider: 'google', callbackURL: '/' });
    return { ok: !error, error: error?.message };
  }

  try {
    ensureConfigured();
    await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });

    const response = await GoogleSignin.signIn();
    if (response.type === 'cancelled') return { ok: false, cancelled: true };

    const idToken = response.data?.idToken;
    if (!idToken) return { ok: false, error: 'No ID token returned from Google.' };

    // Better Auth verifies the token and creates/updates the vendor row
    // (see mapProfileToUser in lib/auth.ts for the seeded shop_name/owner_name).
    const { error } = await authClient.signIn.social({
      provider: 'google',
      idToken: { token: idToken },
    });
    return { ok: !error, error: error?.message };
  } catch (e) {
    if (isErrorWithCode(e)) {
      // User dismissed the sheet or a sign-in is already running — not an error.
      if (e.code === statusCodes.SIGN_IN_CANCELLED || e.code === statusCodes.IN_PROGRESS) {
        return { ok: false, cancelled: true };
      }
      if (e.code === statusCodes.PLAY_SERVICES_NOT_AVAILABLE) {
        return { ok: false, error: 'Google Play Services is not available on this device.' };
      }
    }
    return { ok: false, error: (e as Error)?.message ?? 'Google sign-in failed.' };
  }
}
