-- BillMint — Phase 2, Data + persistence
-- Inventory (products), customers, and billing (invoices + line items).
-- Everything is scoped to the owning vendor via user_id = auth.uid().
-- Money is stored as integer PAISE (₹1 = 100) to avoid floating-point drift.

-- ---------------------------------------------------------------------------
-- products
-- ---------------------------------------------------------------------------
create table if not exists public.products (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references auth.users (id) on delete cascade,
  name        text not null,
  code        text,
  category    text,
  sizes       text[] not null default '{}',
  qty         integer not null default 0,
  unit        text not null default 'pcs',
  cost_paise  integer not null default 0,
  sell_paise  integer not null default 0,
  low_stock_threshold integer not null default 5,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create index if not exists products_user_idx on public.products (user_id);
-- code is unique per vendor when present (barcode / SKU lookups)
create unique index if not exists products_user_code_uidx
  on public.products (user_id, code) where code is not null;

-- ---------------------------------------------------------------------------
-- customers
-- ---------------------------------------------------------------------------
create table if not exists public.customers (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references auth.users (id) on delete cascade,
  name        text not null,
  phone       text,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create index if not exists customers_user_idx on public.customers (user_id);

-- ---------------------------------------------------------------------------
-- invoices + line items
-- ---------------------------------------------------------------------------
create table if not exists public.invoices (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null references auth.users (id) on delete cascade,
  customer_id    uuid references public.customers (id) on delete set null,
  customer_name  text,                        -- snapshot at time of billing
  status         text not null default 'draft'
                 check (status in ('draft', 'sent', 'paid')),
  subtotal_paise integer not null default 0,
  discount_paise integer not null default 0,
  total_paise    integer not null default 0,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);

create index if not exists invoices_user_idx on public.invoices (user_id, created_at desc);

create table if not exists public.invoice_items (
  id               uuid primary key default gen_random_uuid(),
  invoice_id       uuid not null references public.invoices (id) on delete cascade,
  product_id       uuid references public.products (id) on delete set null,
  name             text not null,             -- snapshot; survives product edits
  variant          text,
  qty              integer not null default 1,
  unit_price_paise integer not null default 0,
  total_paise      integer not null default 0
);

create index if not exists invoice_items_invoice_idx on public.invoice_items (invoice_id);

-- ---------------------------------------------------------------------------
-- updated_at triggers (set_updated_at() defined in migration 0001)
-- ---------------------------------------------------------------------------
drop trigger if exists products_set_updated_at on public.products;
create trigger products_set_updated_at before update on public.products
  for each row execute function public.set_updated_at();

drop trigger if exists customers_set_updated_at on public.customers;
create trigger customers_set_updated_at before update on public.customers
  for each row execute function public.set_updated_at();

drop trigger if exists invoices_set_updated_at on public.invoices;
create trigger invoices_set_updated_at before update on public.invoices
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Row Level Security — vendors touch only their own rows.
-- ---------------------------------------------------------------------------
alter table public.products      enable row level security;
alter table public.customers     enable row level security;
alter table public.invoices      enable row level security;
alter table public.invoice_items enable row level security;

-- products / customers / invoices: full CRUD on own rows via user_id
do $$
declare t text;
begin
  foreach t in array array['products', 'customers', 'invoices'] loop
    execute format('drop policy if exists %I_own on public.%I', t, t);
    execute format(
      'create policy %I_own on public.%I for all using (auth.uid() = user_id) with check (auth.uid() = user_id)',
      t || '_own', t);
  end loop;
end $$;

-- invoice_items: ownership is inherited through the parent invoice
drop policy if exists invoice_items_own on public.invoice_items;
create policy invoice_items_own on public.invoice_items for all
  using (exists (
    select 1 from public.invoices i
    where i.id = invoice_items.invoice_id and i.user_id = auth.uid()))
  with check (exists (
    select 1 from public.invoices i
    where i.id = invoice_items.invoice_id and i.user_id = auth.uid()));
