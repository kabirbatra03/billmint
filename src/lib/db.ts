// libSQL (Turso) client — SERVER ONLY. Imported exclusively by +api.ts routes,
// so the auth token is never bundled into the app.

import { createClient } from '@libsql/client/web';

export const db = createClient({
  url: process.env.TURSO_DATABASE_URL!,
  authToken: process.env.TURSO_AUTH_TOKEN!,
});
