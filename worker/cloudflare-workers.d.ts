declare module 'cloudflare:workers' {
  export const env: {
    DB: Parameters<typeof import('drizzle-orm/d1').drizzle>[0];
    BETTER_AUTH_SECRET?: string;
    BETTER_AUTH_URL?: string;
  };
}
