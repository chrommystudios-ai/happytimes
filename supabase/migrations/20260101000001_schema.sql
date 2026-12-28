-- Happy Times schema (Phase 2)
create extension if not exists pgcrypto;

create type public.user_role as enum ('customer', 'admin');
create type public.order_status as enum
  ('placed','confirmed','baking','decorating','out_for_delivery','delivered','cancelled');
create type public.option_type as enum ('shape','tier','filling','frosting','topping','candle');
create type public.category_kind as enum ('cake','brownie');

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text,
  phone text,
  role public.user_role not null default 'customer',
  created_at timestamptz not null default now()
);

create table public.categories (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null,
  kind public.category_kind not null default 'cake',
  sort_order int not null default 0
);

create table public.products (
  id uuid primary key default gen_random_uuid(),
  category_id uuid not null references public.categories(id) on delete restrict,
  slug text not null unique,
  name text not null,
  description text not null default '',
  image_url text,
  active boolean not null default true,
  sort_order int not null default 0,
  created_at timestamptz not null default now()
);

-- Exact stored prices. 1.5 kg and 2 kg are derived in place_order().
create table public.product_prices (
  product_id uuid not null references public.products(id) on delete cascade,
  weight_kg numeric(2,1) not null check (weight_kg in (0.5, 1)),
  price numeric(10,2) not null check (price >= 0),
  primary key (product_id, weight_kg)
);

create table public.custom_options (
  id uuid primary key default gen_random_uuid(),
  type public.option_type not null,
  name text not null,
  extra_price numeric(10,2) not null default 0 check (extra_price >= 0),
  needs_72h boolean not null default false,  -- counts as custom/tiered: 72h notice
  active boolean not null default true,
  sort_order int not null default 0,
  unique (type, name)
);

create table public.settings (
  id int primary key default 1 check (id = 1),
  daily_capacity int not null default 5 check (daily_capacity >= 0),
  delivery_fee numeric(10,2) not null default 60 check (delivery_fee >= 0),
  eggless_surcharge numeric(10,2) not null default 0 check (eggless_surcharge >= 0),
  -- empty array = every pincode accepted (until the owner supplies the list)
  serviceable_pincodes text[] not null default '{}',
  time_slots text[] not null default array['10-12','12-2','2-4','4-6','6-8'],
  standard_lead_hours int not null default 48,
  custom_lead_hours int not null default 72
);

create table public.blocked_dates (
  blocked_on date primary key,
  reason text
);

create sequence public.order_number_seq;

create table public.orders (
  id uuid primary key default gen_random_uuid(),
  order_seq bigint not null default nextval('public.order_number_seq'),
  order_number text generated always as ('HT-' || lpad(order_seq::text, 6, '0')) stored,
  user_id uuid not null references auth.users(id) on delete restrict,
  idempotency_key uuid not null,
  status public.order_status not null default 'placed',
  customer_name text not null,
  phone text not null,
  address text not null,
  landmark text,
  pincode text not null,
  delivery_date date not null,
  time_slot text not null,
  occasion text,
  occasion_date date,
  person_name text,
  notes text,
  is_custom boolean not null default false,
  payment_method text not null default 'cod' check (payment_method = 'cod'),
  subtotal numeric(10,2) not null,
  delivery_fee numeric(10,2) not null,
  total numeric(10,2) not null,
  created_at timestamptz not null default now(),
  unique (order_seq),
  unique (user_id, idempotency_key)
);
create index orders_user_idx on public.orders (user_id, created_at desc);
create index orders_date_idx on public.orders (delivery_date) where status <> 'cancelled';

create table public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  product_id uuid references public.products(id) on delete set null,
  product_name text not null,
  weight_kg numeric(2,1) not null check (weight_kg in (0.5, 1, 1.5, 2)),
  quantity int not null check (quantity between 1 and 10),
  unit_price numeric(10,2) not null,
  egg text not null default 'egg' check (egg in ('egg','eggless')),
  options jsonb not null default '[]'::jsonb,   -- snapshot of chosen options
  message text check (char_length(message) <= 30),
  message_colour text check (char_length(message_colour) <= 30),
  reference_photo_path text,
  item_notes text
);
create index order_items_order_idx on public.order_items (order_id);

create table public.order_status_history (
  id bigint generated always as identity primary key,
  order_id uuid not null references public.orders(id) on delete cascade,
  status public.order_status not null,
  changed_by uuid,
  changed_at timestamptz not null default now()
);
create index order_status_history_order_idx on public.order_status_history (order_id, changed_at);
