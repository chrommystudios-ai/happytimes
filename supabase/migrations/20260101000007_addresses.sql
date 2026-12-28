-- Saved delivery addresses for signed-in customers (Stage 2)
create table if not exists public.user_addresses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  label text not null default 'Home',
  recipient_name text not null,
  phone text not null,
  address text not null,
  landmark text,
  pincode text not null check (pincode ~ '^[0-9]{6}$'),
  is_default boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists user_addresses_user_idx on public.user_addresses (user_id, is_default desc, created_at desc);

alter table public.user_addresses enable row level security;

drop policy if exists user_addresses_select on public.user_addresses;
drop policy if exists user_addresses_insert on public.user_addresses;
drop policy if exists user_addresses_update on public.user_addresses;
drop policy if exists user_addresses_delete on public.user_addresses;

create policy user_addresses_select on public.user_addresses for select to authenticated
  using ((select auth.uid()) = user_id);
create policy user_addresses_insert on public.user_addresses for insert to authenticated
  with check ((select auth.uid()) = user_id);
create policy user_addresses_update on public.user_addresses for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy user_addresses_delete on public.user_addresses for delete to authenticated
  using ((select auth.uid()) = user_id);
