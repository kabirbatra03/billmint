import 'react-native-url-polyfill/auto';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { AppState } from 'react-native';
import { createClient } from '@supabase/supabase-js';

const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL;
// Publishable key (sb_publishable_...) — safe to ship in the app because RLS
// gates every table. This is NOT the secret key; that never leaves the server.
const supabasePublishableKey = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

if (!supabaseUrl || !supabasePublishableKey) {
  throw new Error(
    'Missing Supabase env vars. Copy .env.example to .env.local and set ' +
      'EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY, then restart Expo with --clear.',
  );
}

// Dev-only: log every network call to Supabase (auth, REST, Edge Functions) to
// the Metro terminal so we can watch what the app is doing. Stripped in prod.
const loggingFetch: typeof fetch = async (input, init) => {
  const started = Date.now();
  const url =
    typeof input === 'string' ? input : input instanceof URL ? input.toString() : (input as Request).url;
  const method = (init?.method ?? (input as Request)?.method ?? 'GET').toUpperCase();
  const path = url.replace(supabaseUrl ?? '', '');
  try {
    const res = await fetch(input as RequestInfo, init);
    console.log(`[net] ${method} ${path} → ${res.status} · ${Date.now() - started}ms`);
    return res;
  } catch (e) {
    console.log(`[net] ${method} ${path} → FAILED · ${(e as Error).message}`);
    throw e;
  }
};

export const supabase = createClient(supabaseUrl, supabasePublishableKey, {
  auth: {
    storage: AsyncStorage,
    autoRefreshToken: true,
    persistSession: true,
    // No URL-based session detection on native (only relevant on web).
    detectSessionInUrl: false,
  },
  ...(__DEV__ ? { global: { fetch: loggingFetch } } : {}),
});

// Keep the session's access token fresh only while the app is in the
// foreground; stop the timer in the background to avoid needless work.
AppState.addEventListener('change', (state) => {
  if (state === 'active') {
    supabase.auth.startAutoRefresh();
  } else {
    supabase.auth.stopAutoRefresh();
  }
});
