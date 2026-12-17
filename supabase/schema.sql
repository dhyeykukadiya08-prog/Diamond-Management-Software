-- =====================================================================
-- Diamond Ledger — Supabase database schema
-- Run this whole file once in: Supabase Dashboard → SQL Editor → New query → Run
-- Safe to re-run (uses IF NOT EXISTS / DROP POLICY IF EXISTS).
-- Every row belongs to the logged-in user (owner_id), and Row Level Security
-- makes sure each account can only see and change its own data.
-- =====================================================================

create extension if not exists pgcrypto;

-- ---------- Parties & brokers ----------
create table if not exists public.parties (
  id          uuid primary key default gen_random_uuid(),
  owner_id    uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name        text not null,
  phone       text,
  type        text not null check (type in ('party','broker')),  -- party = customer / seller
  notes       text,
  created_at  timestamptz not null default now()
);

-- ---------- Purchases (each purchase = one lot in stock) ----------
create table if not exists public.purchases (
  id              uuid primary key default gen_random_uuid(),
  owner_id        uuid not null default auth.uid() references auth.users(id) on delete cascade,
  date            date not null,
  lot_no          text not null,
  seller_id       uuid not null references public.parties(id) on delete restrict,
  broker_id       uuid references public.parties(id) on delete restrict,
  diamond_type    text not null default 'loose' check (diamond_type in ('loose','certified')),
  shape           text,
  cert_lab        text,
  cert_no         text,
  quality         text,               -- old free-text field, kept for earlier entries
  color           text,
  clarity         text,
  length_mm       numeric(8,2),
  width_mm        numeric(8,2),
  carat           numeric(14,3) not null check (carat > 0),
  price_per_ct    numeric(16,2) not null check (price_per_ct >= 0),
  gross           numeric(18,2) not null default 0,
  discount_type   text not null default 'pct' check (discount_type in ('pct','amt')),
  discount_value  numeric(16,3) not null default 0,
  discount_amt    numeric(18,2) not null default 0,
  net_amount      numeric(18,2) not null default 0,
  broker_pct      numeric(8,3)  not null default 0,
  broker_amt      numeric(18,2) not null default 0,
  due_days        integer,
  due_date        date,
  notes           text,
  created_at      timestamptz not null default now()
);
-- (for databases created before the size columns existed)
alter table public.purchases add column if not exists length_mm numeric(8,2);
alter table public.purchases add column if not exists width_mm  numeric(8,2);
alter table public.purchases add column if not exists color     text;
alter table public.purchases add column if not exists clarity   text;

-- ---------- Sales (each sale takes carats from one lot) ----------
create table if not exists public.sales (
  id              uuid primary key default gen_random_uuid(),
  owner_id        uuid not null default auth.uid() references auth.users(id) on delete cascade,
  date            date not null,
  purchase_id     uuid not null references public.purchases(id) on delete restrict,
  customer_id     uuid not null references public.parties(id) on delete restrict,
  broker_id       uuid references public.parties(id) on delete restrict,
  carat           numeric(14,3) not null check (carat > 0),
  price_per_ct    numeric(16,2) not null check (price_per_ct >= 0),
  gross           numeric(18,2) not null default 0,
  discount_type   text not null default 'pct' check (discount_type in ('pct','amt')),
  discount_value  numeric(16,3) not null default 0,
  discount_amt    numeric(18,2) not null default 0,
  net_amount      numeric(18,2) not null default 0,
  broker_pct      numeric(8,3)  not null default 0,
  broker_amt      numeric(18,2) not null default 0,
  due_days        integer,
  due_date        date,
  notes           text,
  created_at      timestamptz not null default now()
);

-- ---------- Payments / Rojmel (every rupee in or out) ----------
create table if not exists public.payments (
  id          uuid primary key default gen_random_uuid(),
  owner_id    uuid not null default auth.uid() references auth.users(id) on delete cascade,
  date        date not null,
  direction   text not null check (direction in ('in','out')),
  party_id    uuid references public.parties(id) on delete restrict,
  category    text not null,
  mode        text not null default 'Cash',
  amount      numeric(18,2) not null check (amount > 0),
  note        text,
  created_at  timestamptz not null default now()
);

-- ---------- Returns ----------
-- kind = 'sale'     → customer returned goods, ref_id = sales.id
-- kind = 'purchase' → we returned goods to seller, ref_id = purchases.id
create table if not exists public.returns (
  id          uuid primary key default gen_random_uuid(),
  owner_id    uuid not null default auth.uid() references auth.users(id) on delete cascade,
  date        date not null,
  kind        text not null check (kind in ('sale','purchase')),
  ref_id      uuid not null,
  carat       numeric(14,3) not null check (carat > 0),
  amount      numeric(18,2) not null default 0,
  reason      text,
  created_at  timestamptz not null default now()
);

-- ---------- Indexes ----------
create index if not exists parties_owner_idx   on public.parties(owner_id);
create index if not exists purchases_owner_idx on public.purchases(owner_id, date);
create index if not exists sales_owner_idx     on public.sales(owner_id, date);
create index if not exists sales_lot_idx       on public.sales(purchase_id);
create index if not exists payments_owner_idx  on public.payments(owner_id, date);
create index if not exists returns_owner_idx   on public.returns(owner_id, ref_id);

-- ---------- Table permissions for logged-in users ----------
-- (Newer Supabase projects don't grant these automatically.
--  Row Level Security below still limits each user to their own rows.)
grant usage on schema public to authenticated;
grant select, insert, update, delete on
  public.parties, public.purchases, public.sales, public.payments, public.returns
  to authenticated;

-- ---------- Row Level Security ----------
alter table public.parties   enable row level security;
alter table public.purchases enable row level security;
alter table public.sales     enable row level security;
alter table public.payments  enable row level security;
alter table public.returns   enable row level security;

do $$
declare t text;
begin
  foreach t in array array['parties','purchases','sales','payments','returns'] loop
    execute format('drop policy if exists "owner access" on public.%I', t);
    execute format(
      'create policy "owner access" on public.%I for all to authenticated
         using (owner_id = auth.uid()) with check (owner_id = auth.uid())', t);
  end loop;
end $$;
