-- Enforce one-time coupon usage per user (excluding cancelled orders)

alter table public.coupons
  add column if not exists one_per_user boolean not null default true;

create index if not exists orders_user_coupon_idx
  on public.orders (user_id, coupon_code)
  where coupon_code is not null and status <> 'cancelled';

create or replace function public.validate_coupon(p_code text, p_subtotal numeric)
returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare
  uid text := public.current_user_id();
  v_code text := upper(trim(coalesce(p_code, '')));
  v_sub numeric := greatest(0, coalesce(p_subtotal, 0));
  c public.coupons;
  v_disc numeric := 0;
begin
  if v_code = '' then
    return jsonb_build_object('valid', false, 'message', 'Enter a coupon code.');
  end if;

  select * into c from public.coupons where code = v_code;
  if not found or not c.active then
    return jsonb_build_object('valid', false, 'message', 'Invalid or inactive coupon code.');
  end if;

  if c.expires_at is not null and c.expires_at <= now() then
    return jsonb_build_object('valid', false, 'message', 'This coupon has expired.');
  end if;

  if c.max_uses is not null and c.used_count >= c.max_uses then
    return jsonb_build_object('valid', false, 'message', 'This coupon has reached its usage limit.');
  end if;

  if uid is not null and c.one_per_user and exists (
    select 1 from public.orders
    where user_id = uid
      and coupon_code = c.code
      and status <> 'cancelled'
  ) then
    return jsonb_build_object(
      'valid', false,
      'message', format('You have already used coupon %s.', c.code)
    );
  end if;

  if v_sub < c.min_order_amount then
    return jsonb_build_object(
      'valid', false,
      'message', format('Minimum order of ₹%s required for %s.', round(c.min_order_amount), c.code)
    );
  end if;

  if c.discount_type = 'percent' then
    v_disc := round((v_sub * c.discount_value / 100.0)::numeric, 2);
    if c.max_discount_amount is not null then
      v_disc := least(v_disc, c.max_discount_amount);
    end if;
  else
    v_disc := c.discount_value;
  end if;
  v_disc := least(v_disc, v_sub);

  return jsonb_build_object(
    'valid', true,
    'code', c.code,
    'discount_type', c.discount_type,
    'discount_value', c.discount_value,
    'discount_amount', v_disc,
    'description', c.description
  );
end $$;

revoke all on function public.validate_coupon(text, numeric) from public;
grant execute on function public.validate_coupon(text, numeric) to anon, authenticated;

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
  v_coupon_code text;
  v_coupon public.coupons;
  v_discount numeric := 0;
  v_date date;
  v_occasion_date date;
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

  -- Idempotency check runs BEFORE rate limiting so double-taps/retries succeed safely
  perform pg_advisory_xact_lock(hashtext('idem:' || uid || p_idempotency_key::text));
  select * into o from public.orders where user_id = uid and idempotency_key = p_idempotency_key;
  if found then return o; end if;

  -- Per-user order lock (also serialises one-per-user coupon checks)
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
  values (uid, p_idempotency_key, trim(p->>'customer_name'), v_phone, trim(p->>'address'),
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
  if o.coupon_code is not null then
    update public.coupons set used_count = greatest(0, used_count - 1) where code = o.coupon_code;
  end if;
  return o;
end $$;

revoke all on function public.place_order(jsonb, uuid) from public, anon;
grant execute on function public.place_order(jsonb, uuid) to authenticated;
revoke all on function public.cancel_order(uuid) from public, anon;
grant execute on function public.cancel_order(uuid) to authenticated;
