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
  sizes               text not null default '[]',   -- JSON array of size labels
  qty                 integer not null default 0,
  unit                text not null default 'pcs',
  cost_paise          integer not null default 0,
  sell_paise          integer not null default 0,
  low_stock_threshold integer not null default 5,
  created_at          text not null,
  updated_at          text not null
);
create index if not exists products_user_idx on products (user_id);
create unique index if not exists products_user_code_uidx
  on products (user_id, code) where code is not null;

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
  total_paise    integer not null default 0,
  created_at     text not null,
  updated_at     text not null
);
create index if not exists invoices_user_idx on invoices (user_id, created_at);

create table if not exists invoice_items (
  id               text primary key,
  invoice_id       text not null references invoices (id) on delete cascade,
  product_id       text,
  name             text not null,
  variant          text,
  qty              integer not null default 1,
  unit_price_paise integer not null default 0,
  total_paise      integer not null default 0
);
create index if not exists invoice_items_invoice_idx on invoice_items (invoice_id);
