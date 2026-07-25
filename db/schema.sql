-- BillMint app tables on Turso (libSQL / SQLite).
-- Money is integer PAISE (₹1 = 100). Ownership (user_id) references the Better
-- Auth `user` table but is enforced in the API layer, not via DB constraints.
-- Better Auth's own tables (user/session/account/verification) are created by
-- `npx @better-auth/cli migrate`; run that before this script.

create table if not exists products (
  id                  text primary key,
  user_id             text not null,
  name                text not null,
  code                text,
  category            text,
  -- Flexible variant dimensions: JSON array of {name, values[]}, e.g.
  -- [{"name":"Size","values":["S","M"]},{"name":"Color","values":["Red"]}].
  -- Empty '[]' = a simple product with no options. Any business's dimensions
  -- (Size, Color, Weight, Material, Flavour, …) live here; the clothing-only
  -- `sizes`/`colors` columns below are LEGACY (kept for back-compat, no longer
  -- written — see db/backfill-options.mjs which migrates them into `options`).
  options             text not null default '[]',
  sizes               text not null default '[]',   -- LEGACY: JSON array of size labels
  colors              text not null default '[]',   -- LEGACY: JSON array of colour labels
  qty                 integer not null default 0,    -- maintained total = sum(product_variants.qty)
  unit                text not null default 'pcs',
  cost_paise          integer not null default 0,    -- default cost for every variant (paise)
  sell_paise          integer not null default 0,    -- default sell price for every variant (paise)
  low_stock_threshold integer not null default 5,
  gst_rate            integer not null default 0,    -- GST percent (0/5/12/18/28); tax is added ON TOP of sell_paise
  created_at          text not null,
  updated_at          text not null,
  embedding           F32_BLOB(1024),  -- Voyage multimodal vector for image scan; null until embedded
  image_uri           text             -- small product photo (data URI) for photo↔photo scan + display
);
create index if not exists products_user_idx on products (user_id);
create unique index if not exists products_user_code_uidx
  on products (user_id, code) where code is not null;

-- Per-variant stock: one row per combination of the product's options. A
-- "simple" product (no options) has exactly one row with attributes = '{}'. The
-- product's total stock (products.qty) is the sum of its variants' qty.
create table if not exists product_variants (
  id         text primary key,
  product_id text not null references products (id) on delete cascade,
  -- Flexible variant values: JSON object keyed by option name, e.g.
  -- {"Size":"L","Color":"Red"}. '{}' for a simple product. `label` is the
  -- denormalized display, e.g. "L · Red" (built from attributes).
  attributes text not null default '{}',
  label      text,
  sell_paise integer,   -- per-variant sell override in paise; null = inherit products.sell_paise
  cost_paise integer,   -- per-variant cost override in paise; null = inherit products.cost_paise
  size       text,   -- LEGACY: null when the product has no size dimension
  color      text,   -- LEGACY: null when the product has no colour dimension
  qty        integer not null default 0,
  created_at text not null,
  updated_at text not null
);
create index if not exists product_variants_product_idx on product_variants (product_id);

create table if not exists customers (
  id         text primary key,
  user_id    text not null,
  name       text not null,
  phone      text,
  created_at text not null,
  updated_at text not null
);
create index if not exists customers_user_idx on customers (user_id);

create table if not exists invoices (
  id             text primary key,
  user_id        text not null,
  customer_id    text references customers (id) on delete set null,
  customer_name  text,
  status         text not null default 'draft' check (status in ('draft','sent','paid')),
  subtotal_paise integer not null default 0,
  discount_paise integer not null default 0,
  tax_paise      integer not null default 0,      -- GST summed across lines (prices are tax-exclusive)
  total_paise    integer not null default 0,      -- subtotal - discount + tax
  created_at     text not null,
  updated_at     text not null
);
create index if not exists invoices_user_idx on invoices (user_id, created_at);

create table if not exists invoice_items (
  id               text primary key,
  invoice_id       text not null references invoices (id) on delete cascade,
  product_id       text,
  variant_id       text,              -- which product_variants row was sold (for exact drawdown)
  name             text not null,
  variant          text,              -- display label snapshot, e.g. "L · Red"
  qty              integer not null default 1,
  unit_price_paise integer not null default 0,
  -- Rate snapshotted at sale time: a later edit to the product must not restate
  -- an issued bill. tax_paise is this line's share after any invoice discount.
  gst_rate         integer not null default 0,
  tax_paise        integer not null default 0,
  total_paise      integer not null default 0
);
create index if not exists invoice_items_invoice_idx on invoice_items (invoice_id);
