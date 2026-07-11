// One-off migration: add the `profile_completed` flag to the Better Auth `user`
// table (used to gate the profile-completion step for Google sign-ups).
// Run once:  node db/add-profile-completed.mjs
//
// - Adds the column with DEFAULT 1 so all EXISTING users are treated complete.
// - Resets current Google-only users to 0 so the new second step is testable.

import fs from 'fs';
import { createClient } from '@libsql/client';

const env = Object.fromEntries(
  fs.readFileSync('.env.local', 'utf8')
    .split('\n')
    .filter((l) => l && !l.startsWith('#') && l.includes('='))
    .map((l) => { const i = l.indexOf('='); return [l.slice(0, i).trim(), l.slice(i + 1).trim()]; })
);
const c = createClient({ url: env.TURSO_DATABASE_URL, authToken: env.TURSO_AUTH_TOKEN });

const cols = await c.execute('pragma table_info(user)');
if (cols.rows.some((r) => r.name === 'profile_completed')) {
  console.log('profile_completed already exists — skipping ADD COLUMN');
} else {
  await c.execute('alter table user add column profile_completed integer not null default 1');
  console.log('Added profile_completed column (default 1).');
}

const r = await c.execute(
  "update user set profile_completed = 0 where id in (select userId from account where providerId = 'google')",
);
console.log('Reset Google users to incomplete. rows affected:', r.rowsAffected);

const check = await c.execute('select email, shop_name, profile_completed from user order by profile_completed');
console.log('\n=== user profile_completed ===');
for (const u of check.rows) console.log(`${u.profile_completed}  ${u.email}  (${u.shop_name})`);
