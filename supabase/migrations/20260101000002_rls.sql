-- Row Level Security, grants and triggers

create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role = 'admin');
$$;
revoke all on function public.is_admin() from public;
grant execute on function public.is_admin() to anon, authenticated;

-- profile auto-created on signup (always a customer)
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  insert into public.profiles (id, full_name) values (new.id, new.raw_user_meta_data->>'full_name')
  on conflict (id) do nothing;
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- order status history
create or replace function public.log_order_status()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if tg_op = 'INSERT' or new.status is distinct from old.status then
    insert into public.order_status_history (order_id, status, changed_by)
    values (new.id, new.status, auth.uid());
  end if;
  return new;
end $$;
create trigger orders_status_log after insert or update of status on public.orders
  for each row execute function public.log_order_status();

alter table public.profiles enable row level security;
alter table public.categories enable row level security;
alter table public.products enable row level security;
alter table public.product_prices enable row level security;
alter table public.custom_options enable row level security;
alter table public.settings enable row level security;
alter table public.blocked_dates enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;
alter table public.order_status_history enable row level security;

-- Profiles: own row; role can never be changed by a user (column grant + policy)
revoke insert, update, delete on public.profiles from anon, authenticated;
grant update (full_name, phone) on public.profiles to authenticated;
create policy profiles_select on public.profiles for select to authenticated
  using (id = auth.uid() or public.is_admin());
create policy profiles_update_own on public.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());
-- (the role column is not in the UPDATE grant above, so it cannot be changed)

-- Menu: anyone reads, only admins write
create policy categories_read on public.categories for select using (true);
create policy categories_admin on public.categories for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

create policy products_read on public.products for select using (active or public.is_admin());
create policy products_admin on public.products for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

create policy prices_read on public.product_prices for select using (true);
create policy prices_admin on public.product_prices for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

create policy options_read on public.custom_options for select using (active or public.is_admin());
create policy options_admin on public.custom_options for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

create policy settings_read on public.settings for select using (true);
create policy settings_admin on public.settings for update to authenticated
  using (public.is_admin()) with check (public.is_admin());

create policy blocked_read on public.blocked_dates for select using (true);
create policy blocked_admin on public.blocked_dates for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- Orders: read-only for clients. All writes go through place_order / cancel_order / set_order_status.
revoke insert, update, delete on public.orders, public.order_items, public.order_status_history
  from anon, authenticated;
revoke all on public.orders, public.order_items, public.order_status_history from anon;

create policy orders_select on public.orders for select to authenticated
  using (user_id = auth.uid() or public.is_admin());
create policy order_items_select on public.order_items for select to authenticated
  using (exists (select 1 from public.orders o where o.id = order_id
                 and (o.user_id = auth.uid() or public.is_admin())));
create policy history_select on public.order_status_history for select to authenticated
  using (exists (select 1 from public.orders o where o.id = order_id
                 and (o.user_id = auth.uid() or public.is_admin())));

-- Live tracking
alter publication supabase_realtime add table public.orders;
alter publication supabase_realtime add table public.order_status_history;
