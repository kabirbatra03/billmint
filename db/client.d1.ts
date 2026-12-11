import { env } from 'cloudflare:workers';
import { drizzle } from 'drizzle-orm/d1';
import type { Database } from './database';
import * as schema from './schema';

export const db: Database = drizzle(env.DB, { schema });
