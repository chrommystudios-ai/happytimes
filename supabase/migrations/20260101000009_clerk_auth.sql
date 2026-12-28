-- Migrate database user IDs, RLS, triggers and RPCs from Supabase Auth UUIDs to Clerk string IDs

-- 1. Drop policies that reference user_id / id before altering column types
drop policy if exists profiles_select on public.profiles;
drop policy if exists profiles_update_own on public.profiles;
drop policy if exists orders_select on public.orders;
drop policy if exists order_items_select on public.order_items;
drop policy if exists history_select on public.order_status_history;
drop policy if exists user_addresses_select on public.user_addresses;
drop policy if exists user_addresses_insert on public.user_addresses;
drop policy if exists user_addresses_update on public.user_addresses;
drop policy if exists user_addresses_delete on public.user_addresses;
drop policy if exists ref_photos_insert on storage.objects;
drop policy if exists ref_photos_select on storage.objects;
drop policy if exists ref_photos_delete on storage.objects;

-- 2. Drop old Supabase auth.users trigger & foreign keys
drop trigger if exists on_auth_user_created on auth.users;
alter table public.profiles drop constraint if exists profiles_id_fkey;
alter table public.orders drop constraint if exists orders_user_id_fkey;
alter table public.user_addresses drop constraint if exists user_addresses_user_id_fkey;

-- 3. Convert user ID columns to text for Clerk IDs (e.g. user_2abc...) and store email on profiles
alter table public.profiles add column if not exists email text;
update public.profiles p
set email = u.email
from auth.users u
where p.id::text = u.id::text and p.email is null;

alter table public.profiles alter column id type text using id::text;
alter table public.orders alter column user_id type text using user_id::text;
alter table public.order_status_history alter column changed_by type text using changed_by::text;
alter table public.user_addresses alter column user_id type text using user_id::text;

-- 4. Current user ID helper for Clerk JWTs (sub claim)
create or replace function public.current_user_id()
returns text language sql stable security invoker set search_path = public, pg_temp as $$
  select coalesce(
    nullif(auth.jwt()->>'sub', ''),
    nullif(current_setting('request.jwt.claim.sub', true), '')
  );
$$;

create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select exists (
    select 1 from public.profiles
    where id = public.current_user_id() and role = 'admin'
  );
$$;
revoke all on function public.is_admin() from public;
grant execute on function public.is_admin() to anon, authenticated;

-- 5. Sync Clerk user profile on login
create or replace function public.sync_clerk_profile(
  p_email text default null,
  p_full_name text default null
)
returns public.profiles
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid text := public.current_user_id();
  v_jwt_email text := nullif(lower(trim(coalesce(auth.jwt()->>'email', ''))), '');
  v_email text := coalesce(v_jwt_email, nullif(lower(trim(coalesce(p_email, ''))), ''));
  v_name text := nullif(trim(coalesce(p_full_name, '')), '');
  v_role public.user_role := 'customer';
  v_res public.profiles;
begin
  if v_uid is null then
    raise exception 'login required' using errcode = '28000';
  end if;

  -- If the verified JWT email matches an existing pre-seeded/migrated profile, carry over its role
  if v_jwt_email is not null then
    select role into v_role from public.profiles
    where lower(email) = v_jwt_email and id <> v_uid
    limit 1;
    v_role := coalesce(v_role, 'customer');
  end if;

  insert into public.profiles (id, email, full_name, role)
  values (v_uid, v_email, v_name, v_role)
  on conflict (id) do update
    set email = coalesce(excluded.email, public.profiles.email),
        full_name = coalesce(nullif(public.profiles.full_name, ''), excluded.full_name)
  returning * into v_res;

  return v_res;
end $$;
revoke all on function public.sync_clerk_profile(text, text) from public, anon;
grant execute on function public.sync_clerk_profile(text, text) to authenticated;

-- 6. Recreate RLS policies using current_user_id()
create policy profiles_select on public.profiles for select to authenticated
  using (id = public.current_user_id() or public.is_admin());
create policy profiles_update_own on public.profiles for update to authenticated
  using (id = public.current_user_id()) with check (id = public.current_user_id());

create policy orders_select on public.orders for select to authenticated
  using (user_id = public.current_user_id() or public.is_admin());
create policy order_items_select on public.order_items for select to authenticated
  using (exists (select 1 from public.orders o where o.id = order_id
                 and (o.user_id = public.current_user_id() or public.is_admin())));
create policy history_select on public.order_status_history for select to authenticated
  using (exists (select 1 from public.orders o where o.id = order_id
                 and (o.user_id = public.current_user_id() or public.is_admin())));

create policy user_addresses_select on public.user_addresses for select to authenticated
  using (public.current_user_id() = user_id);
create policy user_addresses_insert on public.user_addresses for insert to authenticated
  with check (public.current_user_id() = user_id);
create policy user_addresses_update on public.user_addresses for update to authenticated
  using (public.current_user_id() = user_id) with check (public.current_user_id() = user_id);
create policy user_addresses_delete on public.user_addresses for delete to authenticated
  using (public.current_user_id() = user_id);

create policy ref_photos_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'reference-photos' and (storage.foldername(name))[1] = public.current_user_id());
create policy ref_photos_select on storage.objects for select to authenticated
  using (bucket_id = 'reference-photos'
         and ((storage.foldername(name))[1] = public.current_user_id() or public.is_admin()));
create policy ref_photos_delete on storage.objects for delete to authenticated
  using (bucket_id = 'reference-photos' and (storage.foldername(name))[1] = public.current_user_id());

-- 7. Update triggers and RPCs to use text Clerk user IDs
create or replace function public.log_order_status()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if tg_op = 'INSERT' or new.status is distinct from old.status then
    insert into public.order_status_history (order_id, status, changed_by)
    values (new.id, new.status, public.current_user_id());
  end if;
  return new;
end $$;

create or replace function public.place_order(p jsonb, p_idempotency_key uuid)
returns public.orders
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  uid text := public.current_user_id();
  s public.settings;
  o public.orders;
  item jsonb;
  prod record;
  opt record;
  oid text;
  v_lines jsonb := '[]'::jsonb;
  v_opts jsonb;
  v_types text[];
  v_w numeric;
  v_qty int;
  v_p05 numeric;
  v_p1 numeric;
  v_base numeric;
  v_unit numeric;
  v_egg text;
  v_msg text;
  v_colour text;
  v_photo text;
  v_custom boolean := false;
  v_subtotal numeric := 0;
  v_date date;
  v_lead int;
  v_phone text;
  v_pin text;
  v_slot text;
begin
  if uid is null then
    raise exception 'login required' using errcode = '28000';
  end if;
  if p_idempotency_key is null then
    raise exception 'idempotency key required' using errcode = '22023';
  end if;

  perform pg_advisory_xact_lock(hashtext('idem:' || uid || p_idempotency_key::text));
  select * into o from public.orders where user_id = uid and idempotency_key = p_idempotency_key;
  if found then return o; end if;

  select * into s from public.settings where id = 1;

  v_phone := regexp_replace(coalesce(p->>'phone', ''), '[\s-]', '', 'g');
  v_phone := regexp_replace(v_phone, '^(\+91|91|0)(?=[0-9]{10}$)', '');
  if v_phone !~ '^[6-9][0-9]{9}$' then
    raise exception 'invalid phone' using errcode = '22023';
  end if;
  v_pin := coalesce(p->>'pincode', '');
  if v_pin !~ '^[0-9]{6}$' then
    raise exception 'invalid pincode' using errcode = '22023';
  end if;
  if cardinality(s.serviceable_pincodes) > 0 and not (v_pin = any (s.serviceable_pincodes)) then
    raise exception 'pincode not serviceable' using errcode = '22023';
  end if;
  if char_length(trim(coalesce(p->>'customer_name', ''))) < 2 then
    raise exception 'name required' using errcode = '22023';
  end if;
  if char_length(trim(coalesce(p->>'address', ''))) < 6 then
    raise exception 'address required' using errcode = '22023';
  end if;
  v_slot := p->>'time_slot';
  if v_slot is null or not (v_slot = any (s.time_slots)) then
    raise exception 'invalid time slot' using errcode = '22023';
  end if;
  begin
    v_date := (p->>'delivery_date')::date;
  exception when others then
    raise exception 'invalid delivery date' using errcode = '22023';
  end;
  if v_date is null then
    raise exception 'invalid delivery date' using errcode = '22023';
  end if;

  if jsonb_typeof(p->'items') <> 'array' or jsonb_array_length(p->'items') not between 1 and 10 then
    raise exception 'order needs 1 to 10 items' using errcode = '22023';
  end if;

  for item in select * from jsonb_array_elements(p->'items') loop
    v_qty := coalesce((item->>'quantity')::int, 1);
    if v_qty not between 1 and 10 then
      raise exception 'invalid quantity' using errcode = '22023';
    end if;
    v_w := (item->>'weight_kg')::numeric;
    if v_w is null or v_w not in (0.5, 1, 1.5, 2) then
      raise exception 'invalid weight' using errcode = '22023';
    end if;

    select pr.id, pr.name, c.kind into prod
    from public.products pr join public.categories c on c.id = pr.category_id
    where pr.id = (item->>'product_id')::uuid and pr.active;
    if not found then
      raise exception 'product not available' using errcode = '22023';
    end if;
    if prod.kind = 'brownie' and v_w not in (0.5, 1) then
      raise exception 'brownies are sold as 0.5 kg or 1 kg only' using errcode = '22023';
    end if;

    select price into v_p05 from public.product_prices where product_id = prod.id and weight_kg = 0.5;
    select price into v_p1  from public.product_prices where product_id = prod.id and weight_kg = 1;
    if v_p05 is null or v_p1 is null then
      raise exception 'price missing' using errcode = '22023';
    end if;
    v_base := case v_w when 0.5 then v_p05 when 1 then v_p1 when 1.5 then v_p1 + v_p05 else 2 * v_p1 end;
    v_unit := v_base;

    v_opts := '[]'::jsonb;
    v_types := '{}';
    for oid in select jsonb_array_elements_text(coalesce(item->'option_ids', '[]'::jsonb)) loop
      select * into opt from public.custom_options where id = oid::uuid and active;
      if not found then
        raise exception 'option not available' using errcode = '22023';
      end if;
      if prod.kind = 'brownie' and opt.type in ('tier', 'shape') then
        raise exception 'option not valid for brownies' using errcode = '22023';
      end if;
      if opt.type <> 'topping' and opt.type::text = any (v_types) then
        raise exception 'only one % allowed', opt.type using errcode = '22023';
      end if;
      v_types := v_types || opt.type::text;
      v_unit := v_unit + opt.extra_price;
      if opt.needs_72h then v_custom := true; end if;
      v_opts := v_opts || jsonb_build_object('id', opt.id, 'type', opt.type, 'name', opt.name, 'price', opt.extra_price);
    end loop;

    v_egg := coalesce(item->>'egg', 'egg');
    if v_egg not in ('egg', 'eggless') then
      raise exception 'invalid egg choice' using errcode = '22023';
    end if;
    if v_egg = 'eggless' then v_unit := v_unit + s.eggless_surcharge; end if;

    v_msg := nullif(trim(coalesce(item->>'message', '')), '');
    if v_msg is not null and char_length(v_msg) > 30 then
      raise exception 'message too long' using errcode = '22023';
    end if;
    v_colour := nullif(trim(coalesce(item->>'message_colour', '')), '');
    if v_colour is not null and char_length(v_colour) > 30 then
      raise exception 'icing colour too long' using errcode = '22023';
    end if;
    v_photo := nullif(item->>'reference_photo_path', '');
    if v_photo is not null then
      if v_photo not like uid || '/%' then
        raise exception 'invalid photo path' using errcode = '22023';
      end if;
      v_custom := true;
    end if;

    v_subtotal := v_subtotal + v_unit * v_qty;
    v_lines := v_lines || jsonb_build_object(
      'product_id', prod.id, 'product_name', prod.name, 'weight_kg', v_w, 'quantity', v_qty,
      'unit_price', v_unit, 'egg', v_egg, 'options', v_opts, 'message', v_msg,
      'message_colour', v_colour, 'photo', v_photo,
      'item_notes', left(nullif(trim(coalesce(item->>'notes', '')), ''), 500));
  end loop;

  v_lead := case when v_custom then s.custom_lead_hours else s.standard_lead_hours end;
  if v_date < ((now() at time zone 'Asia/Kolkata') + make_interval(hours => v_lead))::date then
    raise exception 'delivery date too soon' using errcode = '22023';
  end if;
  if v_date > (now() at time zone 'Asia/Kolkata')::date + 120 then
    raise exception 'delivery date too far ahead' using errcode = '22023';
  end if;
  if exists (select 1 from public.blocked_dates where blocked_on = v_date) then
    raise exception 'date unavailable' using errcode = '22023';
  end if;

  perform pg_advisory_xact_lock(hashtext('capacity:' || v_date::text));
  if (select count(*) from public.orders where delivery_date = v_date and status <> 'cancelled') >= s.daily_capacity then
    raise exception 'date fully booked' using errcode = '22023';
  end if;

  insert into public.orders (user_id, idempotency_key, customer_name, phone, address, landmark, pincode,
    delivery_date, time_slot, occasion, occasion_date, person_name, notes, is_custom,
    subtotal, delivery_fee, total)
  values (uid, p_idempotency_key, trim(p->>'customer_name'), v_phone, trim(p->>'address'),
    left(nullif(trim(coalesce(p->>'landmark', '')), ''), 200), v_pin, v_date, v_slot,
    left(nullif(trim(coalesce(p->>'occasion', '')), ''), 80),
    nullif(p->>'occasion_date', '')::date,
    left(nullif(trim(coalesce(p->>'person_name', '')), ''), 80),
    left(nullif(trim(coalesce(p->>'notes', '')), ''), 1000), v_custom,
    v_subtotal, s.delivery_fee, v_subtotal + s.delivery_fee)
  returning * into o;

  insert into public.order_items (order_id, product_id, product_name, weight_kg, quantity, unit_price,
    egg, options, message, message_colour, reference_photo_path, item_notes)
  select o.id, (l->>'product_id')::uuid, l->>'product_name', (l->>'weight_kg')::numeric,
    (l->>'quantity')::int, (l->>'unit_price')::numeric, l->>'egg', l->'options',
    l->>'message', l->>'message_colour', l->>'photo', l->>'item_notes'
  from jsonb_array_elements(v_lines) l;

  return o;
end $$;

create or replace function public.cancel_order(p_order_id uuid)
returns public.orders
language plpgsql security definer set search_path = public, pg_temp as $$
declare o public.orders;
begin
  select * into o from public.orders where id = p_order_id and user_id = public.current_user_id() for update;
  if not found then
    raise exception 'order not found' using errcode = 'P0002';
  end if;
  if o.status <> 'placed' then
    raise exception 'only placed orders can be cancelled' using errcode = '22023';
  end if;
  update public.orders set status = 'cancelled' where id = o.id returning * into o;
  return o;
end $$;

drop function if exists public.admin_list_users();
create or replace function public.admin_list_users()
returns table (
  id text,
  email text,
  full_name text,
  phone text,
  role public.user_role,
  created_at timestamptz,
  order_count bigint,
  total_spent numeric
)
language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  if not public.is_admin() then
    raise exception 'admin only' using errcode = '42501';
  end if;

  return query
  select
    p.id,
    coalesce(p.email, '')::text as email,
    p.full_name,
    p.phone,
    p.role,
    p.created_at,
    coalesce(count(o.id) filter (where o.status <> 'cancelled'), 0) as order_count,
    coalesce(sum(o.total) filter (where o.status <> 'cancelled'), 0) as total_spent
  from public.profiles p
  left join public.orders o on o.user_id = p.id
  group by p.id, p.email, p.full_name, p.phone, p.role, p.created_at
  order by p.created_at desc;
end $$;

drop function if exists public.admin_set_user_role(uuid, public.user_role);
create or replace function public.admin_set_user_role(p_user_id text, p_role public.user_role)
returns public.profiles
language plpgsql security definer set search_path = public, pg_temp as $$
declare res public.profiles;
begin
  if not public.is_admin() then
    raise exception 'admin only' using errcode = '42501';
  end if;
  if p_user_id = public.current_user_id() and p_role <> 'admin' then
    raise exception 'cannot remove your own admin role' using errcode = '22023';
  end if;
  update public.profiles set role = p_role where id = p_user_id returning * into res;
  if not found then
    raise exception 'user not found' using errcode = 'P0002';
  end if;
  return res;
end $$;

revoke all on function public.admin_list_users() from public, anon;
revoke all on function public.admin_set_user_role(text, public.user_role) from public, anon;
grant execute on function public.admin_list_users() to authenticated;
grant execute on function public.admin_set_user_role(text, public.user_role) to authenticated;
