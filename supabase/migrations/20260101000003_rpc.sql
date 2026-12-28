-- Server-side order logic

create or replace function public.place_order(p jsonb, p_idempotency_key uuid)
returns public.orders
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  uid uuid := auth.uid();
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

  -- serialise repeat submissions with the same key
  perform pg_advisory_xact_lock(hashtext('idem:' || uid::text || p_idempotency_key::text));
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

  -- Pass 1: price every line from the database. Client prices are never read.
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
      if v_photo not like uid::text || '/%' then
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

  -- Date rules (India time)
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

  -- Capacity check under a per-date lock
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
  select * into o from public.orders where id = p_order_id and user_id = auth.uid() for update;
  if not found then
    raise exception 'order not found' using errcode = 'P0002';
  end if;
  if o.status <> 'placed' then
    raise exception 'only placed orders can be cancelled' using errcode = '22023';
  end if;
  update public.orders set status = 'cancelled' where id = o.id returning * into o;
  return o;
end $$;

create or replace function public.set_order_status(p_order_id uuid, p_status public.order_status)
returns public.orders
language plpgsql security definer set search_path = public, pg_temp as $$
declare o public.orders;
begin
  if not public.is_admin() then
    raise exception 'admin only' using errcode = '42501';
  end if;
  update public.orders set status = p_status where id = p_order_id returning * into o;
  if not found then
    raise exception 'order not found' using errcode = 'P0002';
  end if;
  return o;
end $$;

-- Dates the calendar should disable: blocked or at capacity
create or replace function public.unavailable_dates(p_from date, p_to date)
returns setof date
language sql stable security definer set search_path = public, pg_temp as $$
  select blocked_on from public.blocked_dates where blocked_on between p_from and p_to
  union
  select delivery_date from public.orders
  where delivery_date between p_from and p_to and status <> 'cancelled'
  group by delivery_date
  having count(*) >= (select daily_capacity from public.settings where id = 1);
$$;

revoke all on function public.place_order(jsonb, uuid) from public, anon;
revoke all on function public.cancel_order(uuid) from public, anon;
revoke all on function public.set_order_status(uuid, public.order_status) from public, anon;
revoke all on function public.unavailable_dates(date, date) from public;
grant execute on function public.place_order(jsonb, uuid) to authenticated;
grant execute on function public.cancel_order(uuid) to authenticated;
grant execute on function public.set_order_status(uuid, public.order_status) to authenticated;
grant execute on function public.unavailable_dates(date, date) to anon, authenticated;
