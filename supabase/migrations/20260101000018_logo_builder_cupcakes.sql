-- 1) Convert categories.kind & custom_options.type from fixed enums to extensible text
-- 2) Introduce public.builder_categories so Admin can add/delete builder option categories
-- 3) Remove 'filling' builder category and 'filling' options completely
-- 4) Seed Cupcakes category with Choco, Vanilla, Strawberry, Butterscotch, Custom Flavours
-- 5) Update place_order() to validate dynamic builder_categories + cupcake kind

-- A. Categories kind -> text ('cake', 'brownie', 'cupcake')
alter table public.categories alter column kind drop default;
alter table public.categories alter column kind type text using kind::text;
alter table public.categories alter column kind set default 'cake';
alter table public.categories drop constraint if exists categories_kind_check;
alter table public.categories add constraint categories_kind_check check (kind in ('cake', 'brownie', 'cupcake'));

-- B. Custom options type -> text
alter table public.custom_options alter column type type text using type::text;

drop type if exists public.category_kind;
drop type if exists public.option_type;

-- C. Dynamic Builder Categories table
create table if not exists public.builder_categories (
  slug text primary key,
  name text not null,
  multi_select boolean not null default false,
  applies_to_kinds text[] not null default array['cake', 'brownie', 'cupcake'],
  active boolean not null default true,
  sort_order int not null default 0,
  created_at timestamptz not null default now(),
  constraint builder_categories_slug_format check (
    slug = lower(trim(slug))
    and char_length(slug) between 2 and 32
    and slug ~ '^[a-z0-9_-]+$'
  )
);

alter table public.builder_categories enable row level security;

drop policy if exists builder_categories_read on public.builder_categories;
create policy builder_categories_read on public.builder_categories
  for select using (active or public.is_admin());

drop policy if exists builder_categories_admin on public.builder_categories;
create policy builder_categories_admin on public.builder_categories
  for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- Remove 'filling' options before linking FK to builder_categories
delete from public.custom_options where type = 'filling';

insert into public.builder_categories (slug, name, multi_select, applies_to_kinds, active, sort_order)
values
  ('shape', 'Shape', false, array['cake'], true, 1),
  ('tier', 'Tiers', false, array['cake'], true, 2),
  ('frosting', 'Frosting', false, array['cake', 'cupcake'], true, 3),
  ('topping', 'Toppings', true, array['cake', 'brownie', 'cupcake'], true, 4),
  ('candle', 'Candles', false, array['cake', 'brownie', 'cupcake'], true, 5)
on conflict (slug) do update
  set name = excluded.name,
      multi_select = excluded.multi_select,
      applies_to_kinds = excluded.applies_to_kinds;

-- Keep any pre-existing custom option types valid before adding FK
insert into public.builder_categories (slug, name, multi_select, applies_to_kinds, active, sort_order)
select distinct
  o.type,
  initcap(replace(replace(o.type, '-', ' '), '_', ' ')),
  false,
  array['cake', 'brownie', 'cupcake'],
  true,
  99
from public.custom_options o
where not exists (select 1 from public.builder_categories bc where bc.slug = o.type);

alter table public.custom_options
  drop constraint if exists custom_options_type_fkey;

alter table public.custom_options
  add constraint custom_options_type_fkey
  foreign key (type) references public.builder_categories(slug)
  on update cascade on delete cascade;

-- D. Seed Cupcakes category and its 5 requested flavors
insert into public.categories (slug, name, kind, sort_order)
values ('cupcakes', 'Cupcakes', 'cupcake', 4)
on conflict (slug) do update
  set name = excluded.name,
      kind = excluded.kind;

do $$
declare
  v_cat_id uuid;
  v_prod_id uuid;
  rec record;
begin
  select id into v_cat_id from public.categories where slug = 'cupcakes';

  for rec in
    select * from (
      values
        ('cupcakes-choco', 'Choco', 450::numeric, 800::numeric, 1),
        ('cupcakes-vanilla', 'Vanilla', 400::numeric, 700::numeric, 2),
        ('cupcakes-strawberry', 'Strawberry', 450::numeric, 800::numeric, 3),
        ('cupcakes-butterscotch', 'Butterscotch', 500::numeric, 900::numeric, 4),
        ('cupcakes-custom-flavours', 'Custom Flavours', 500::numeric, 900::numeric, 5)
    ) as t(slug, name, p05, p1, ord)
  loop
    insert into public.products (category_id, slug, name, description, active, sort_order)
    values (
      v_cat_id,
      rec.slug,
      rec.name,
      'Freshly baked cupcakes · Box of 6 (½ kg batch) or Box of 12 (1 kg batch)',
      true,
      rec.ord
    )
    on conflict (slug) do update
      set category_id = excluded.category_id,
          name = excluded.name,
          description = excluded.description,
          active = true
    returning id into v_prod_id;

    insert into public.product_prices (product_id, weight_kg, price)
    values
      (v_prod_id, 0.5, rec.p05),
      (v_prod_id, 1, rec.p1)
    on conflict (product_id, weight_kg) do nothing;
  end loop;
end $$;

-- E. Update place_order() to validate dynamic builder_categories & cupcakes cleanly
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
  bcat public.builder_categories;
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
  v_coupon_code text;
  v_coupon public.coupons;
  v_discount numeric := 0;
  v_date date;
  v_occasion_date date;
  v_lead int;
  v_name text;
  v_addr text;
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

  perform pg_advisory_xact_lock(hashtext('rate:' || uid));
  if (
    select count(*)
    from public.orders
    where user_id = uid and created_at > now() - interval '10 minutes'
  ) >= 5 then
    raise exception 'too many orders placed recently, please wait a few minutes' using errcode = '22023';
  end if;

  select * into s from public.settings where id = 1;

  v_phone := regexp_replace(coalesce(p->>'phone', ''), '[\s-]', '', 'g');
  v_phone := regexp_replace(v_phone, '^(\+91|91|0)(?=[0-9]{10}$)', '');
  if v_phone !~ '^[6-9][0-9]{9}$' then
    raise exception 'invalid phone' using errcode = '22023';
  end if;
  v_pin := trim(coalesce(p->>'pincode', ''));
  if v_pin !~ '^[0-9]{6}$' then
    raise exception 'invalid pincode' using errcode = '22023';
  end if;
  if cardinality(s.serviceable_pincodes) > 0 and not (v_pin = any (s.serviceable_pincodes)) then
    raise exception 'pincode not serviceable' using errcode = '22023';
  end if;
  v_name := trim(coalesce(p->>'customer_name', ''));
  if char_length(v_name) < 2 or char_length(v_name) > 120 then
    raise exception 'name must be 2 to 120 characters' using errcode = '22023';
  end if;
  v_addr := trim(coalesce(p->>'address', ''));
  if char_length(v_addr) < 6 or char_length(v_addr) > 500 then
    raise exception 'address must be 6 to 500 characters' using errcode = '22023';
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

  begin
    v_occasion_date := nullif(trim(coalesce(p->>'occasion_date', '')), '')::date;
  exception when others then
    raise exception 'invalid occasion date' using errcode = '22023';
  end;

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
    if prod.kind in ('brownie', 'cupcake') and v_w not in (0.5, 1) then
      raise exception '%s are sold in 0.5 (half box/kg) or 1 (full box/kg) only', prod.kind using errcode = '22023';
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

      select * into bcat from public.builder_categories where slug = opt.type and active;
      if not found then
        raise exception 'option category not available' using errcode = '22023';
      end if;
      if not (prod.kind = any (bcat.applies_to_kinds)) then
        raise exception 'option % not valid for %', opt.type, prod.kind using errcode = '22023';
      end if;
      if not bcat.multi_select and opt.type = any (v_types) then
        raise exception 'only one % allowed', bcat.name using errcode = '22023';
      end if;

      v_types := v_types || opt.type;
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
      if v_photo not like uid || '/%' or v_photo like '%..%' then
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

  v_coupon_code := nullif(upper(trim(coalesce(p->>'coupon_code', ''))), '');
  if v_coupon_code is not null then
    select * into v_coupon from public.coupons where code = v_coupon_code for update;
    if not found or not v_coupon.active then
      raise exception 'invalid or inactive coupon code' using errcode = '22023';
    end if;
    if v_coupon.expires_at is not null and v_coupon.expires_at <= now() then
      raise exception 'coupon has expired' using errcode = '22023';
    end if;
    if v_coupon.max_uses is not null and v_coupon.used_count >= v_coupon.max_uses then
      raise exception 'coupon usage limit reached' using errcode = '22023';
    end if;
    if v_coupon.one_per_user and exists (
      select 1 from public.orders
      where user_id = uid
        and coupon_code = v_coupon.code
        and status <> 'cancelled'
    ) then
      raise exception 'you have already used coupon %', v_coupon.code using errcode = '22023';
    end if;
    if v_subtotal < v_coupon.min_order_amount then
      raise exception 'minimum order of ₹% required for coupon %', round(v_coupon.min_order_amount), v_coupon.code using errcode = '22023';
    end if;

    if v_coupon.discount_type = 'percent' then
      v_discount := round((v_subtotal * v_coupon.discount_value / 100.0)::numeric, 2);
      if v_coupon.max_discount_amount is not null then
        v_discount := least(v_discount, v_coupon.max_discount_amount);
      end if;
    else
      v_discount := v_coupon.discount_value;
    end if;
    v_discount := least(v_discount, v_subtotal);

    update public.coupons set used_count = used_count + 1 where id = v_coupon.id;
  end if;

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
    coupon_code, discount_amount, subtotal, delivery_fee, total)
  values (uid, p_idempotency_key, v_name, v_phone, v_addr,
    left(nullif(trim(coalesce(p->>'landmark', '')), ''), 200), v_pin, v_date, v_slot,
    left(nullif(trim(coalesce(p->>'occasion', '')), ''), 80),
    v_occasion_date,
    left(nullif(trim(coalesce(p->>'person_name', '')), ''), 80),
    left(nullif(trim(coalesce(p->>'notes', '')), ''), 1000), v_custom,
    v_coupon_code, v_discount, v_subtotal, s.delivery_fee, greatest(0, v_subtotal - v_discount) + s.delivery_fee)
  returning * into o;

  insert into public.order_items (order_id, product_id, product_name, weight_kg, quantity, unit_price,
    egg, options, message, message_colour, reference_photo_path, item_notes)
  select o.id, (l->>'product_id')::uuid, l->>'product_name', (l->>'weight_kg')::numeric,
    (l->>'quantity')::int, (l->>'unit_price')::numeric, l->>'egg', l->'options',
    l->>'message', l->>'message_colour', l->>'photo', l->>'item_notes'
  from jsonb_array_elements(v_lines) l;

  return o;
end $$;

revoke all on function public.place_order(jsonb, uuid) from public, anon;
grant execute on function public.place_order(jsonb, uuid) to authenticated;
