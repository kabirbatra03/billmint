// Native Google sign-in: opens the OS account picker via the Google SDK, gets an
// ID token on-device, and hands it to Better Auth (which verifies the token's
// audience against the client IDs configured in lib/auth.ts). On web there is no
// native SDK, so we fall back to Better Auth's server-side browser redirect flow.
//
// The @react-native-google-signin/google-signin package is a NATIVE module that
// is NOT present in Expo Go — importing it at module load calls
// TurboModuleRegistry.getEnforcing('RNGoogleSignin') and crashes the whole app.
// So we load it lazily and degrade gracefully (email/password still works, and
// native Google sign-in works in a dev build).

import { Platform } from 'react-native';
import Constants, { ExecutionEnvironment } from 'expo-constants';
import { authClient } from '@/lib/auth-client';

// In Expo Go the native module is absent. We must NOT even require() it there —
// Metro's dev error overlay surfaces a factory throw even if we catch it — so
// gate on the runtime up front and only require it in a dev/standalone build.
const IS_EXPO_GO = Constants.executionEnvironment === ExecutionEnvironment.StoreClient;

type GoogleModule = typeof import('@react-native-google-signin/google-signin');
let googleMod: GoogleModule | null | undefined;

function loadGoogle(): GoogleModule | null {
  if (googleMod !== undefined) return googleMod;
  if (IS_EXPO_GO) {
    googleMod = null;
    return null;
  }
  try {
    // require (not a static import) so the native module is only touched at call
    // time, and only in a build that actually has it.
    googleMod = require('@react-native-google-signin/google-signin') as GoogleModule;
  } catch {
    googleMod = null;
  }
  return googleMod;
}

let configured = false;
function ensureConfigured(GoogleSignin: GoogleModule['GoogleSignin']) {
  if (configured) return;
  GoogleSignin.configure({
    // Web client ID is the token audience Better Auth verifies against; the iOS
    // client ID lets the native iOS flow issue a token. Both are public.
    webClientId: process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID,
    iosClientId: process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID,
  });
  configured = true;
}

export type GoogleResult = { ok: boolean; cancelled?: boolean; error?: string; unavailable?: boolean };

/** Whether native Google sign-in can run here (false in Expo Go, where the
 *  native module is absent). Use it to hide/disable the Google button. */
export function isGoogleSignInAvailable(): boolean {
  return Platform.OS === 'web' || loadGoogle() !== null;
}

export async function signInWithGoogle(): Promise<GoogleResult> {
  // Web: no native module — use the server-side redirect flow instead.
  if (Platform.OS === 'web') {
    const { error } = await authClient.signIn.social({ provider: 'google', callbackURL: '/' });
    return { ok: !error, error: error?.message };
  }

  const g = loadGoogle();
  if (!g) {
    return {
      ok: false,
      unavailable: true,
      error: 'Google sign-in needs a dev build — not available in Expo Go. Use email/password here.',
    };
  }
  const { GoogleSignin, isErrorWithCode, statusCodes } = g;

  try {
    ensureConfigured(GoogleSignin);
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
