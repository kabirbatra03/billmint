# BillMint — Agent Guide

## Stack
- **Expo SDK 53** with **Expo Router v4** (file-based routing)
- **React Native 0.86** + **React 19**
- **TypeScript**
- **NativeWind v4** + **Tailwind CSS v3** (CSS-first v4 was incompatible with react-native-css runtime)
- **BetterAuth** for authentication (`lib/auth.ts`, `lib/auth-server.ts`, `app/api/auth/[...auth]+api.ts`)
- **Drizzle ORM** + **better-sqlite3** for local relational DB
- **Zustand** for client state (`store/cartStore.ts`)

## Design System
- Primary: teal `#0d9488` (`bg-primary`, `text-primary`)
- Background: `#f8fafc`
- Cards: white with rounded-2xl and border-border
- Use components in `components/ui/` (Button, Input, Card, Badge, Header, ScreenWrapper, icons)
- Import React Native primitives from `react-native` directly (NativeWind v4 Babel plugin adds className support).

## Navigation
- Tabs: `Home` · `Stock` · `Scan` · `Cart` · `More` (`app/(tabs)/_layout.tsx`)
- Modals: `/scan`, `/scan/quick-bill`, `/inventory/add`, `/inventory/edit`, `/inventory/search`, `/product/[id]`, `/customer/select`, `/invoice/review`, `/invoice/success`, `/settings`
- Auth gate: `AuthProvider` redirects unauthenticated users to `/(onboarding)/language`.

## Database
- Schema: `db/schema.ts`
- Local SQLite file: `billmint.db`
- Migrations live in `drizzle/`
- Seed sample data: `pnpm db:seed`
- BetterAuth manages its own auth tables automatically.

## Package Manager
Use **pnpm**. `.npmrc` is configured to allow native dependency build scripts.

## Useful Commands
- `pnpm start` — start Expo dev server
- `pnpm typecheck` — TypeScript check
- `pnpm db:migrate` — apply Drizzle migrations
- `pnpm db:seed` — seed sample products & customers
- `pnpm db:studio` — open Drizzle Studio
- `pnpm exec expo export --platform ios` — verify iOS bundle

## Notes
- Use `as any` for Expo Router navigation paths only when typed routes are stale.
- Invoice creation persists to SQLite via `POST /api/invoices`.
- Product/customer mock data is also available in `constants/mockData.ts` for offline UI demos.
