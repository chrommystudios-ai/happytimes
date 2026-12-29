-- Migration 000020: 6-Order Customer Loyalty Stamp Card -> Free Box of 6 Cupcakes

alter table public.settings
  add column if not exists loyalty_enabled boolean not null default true,
  add column if not exists loyalty_target int not null default 6;

alter table public.settings
  drop constraint if exists settings_loyalty_target_check;

alter table public.settings
  add constraint settings_loyalty_target_check
  check (loyalty_target >= 1);

alter table public.orders
  add column if not exists counts_toward_loyalty boolean not null default false,
  add column if not exists loyalty_stamped_at timestamptz,
  add column if not exists loyalty_reward_applied boolean not null default false,
  add column if not exists loyalty_stamps_cost int not null default 0;

create table if not exists public.loyalty_cards (
  user_id text primary key references public.profiles(id) on delete cascade,
  stamps_earned int not null default 0 check (stamps_earned >= 0),
  stamps_redeemed int not null default 0 check (stamps_redeemed >= 0 and stamps_redeemed <= stamps_earned),
  updated_at timestamptz not null default now()
);

alter table public.loyalty_cards enable row level security;

drop policy if exists loyalty_cards_select on public.loyalty_cards;
create policy loyalty_cards_select on public.loyalty_cards
  for select to authenticated
  using (user_id = public.current_user_id() or public.is_admin());

-- Writes occur exclusively inside security definer RPCs
revoke insert, update, delete on public.loyalty_cards from public, anon, authenticated;

-- Atomically award stamp when order is confirmed (or roll back / refund if cancelled)
create or replace function public.set_order_status(p_order_id uuid, p_status public.order_status)
returns public.orders
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  o public.orders;
  v_should_stamp boolean := false;
  v_un_stamp boolean := false;
  v_refund_reward boolean := false;
begin
  if not public.is_admin() then
    raise exception 'admin only' using errcode = '42501';
  end if;

  select * into o from public.orders where id = p_order_id for update;
  if not found then
    raise exception 'order not found' using errcode = 'P0002';
  end if;

  if p_status = 'cancelled' then
    v_un_stamp := o.loyalty_stamped_at is not null;
    v_refund_reward := o.loyalty_reward_applied and o.loyalty_stamps_cost > 0;

    update public.orders
       set status = 'cancelled',
           loyalty_stamped_at = case when v_un_stamp then null else loyalty_stamped_at end,
           loyalty_reward_applied = case when v_refund_reward then false else loyalty_reward_applied end
     where id = p_order_id
    returning * into o;

    if v_refund_reward or v_un_stamp then
      perform pg_advisory_xact_lock(hashtext('loyalty:' || o.user_id));
      if v_refund_reward then
        update public.loyalty_cards
           set stamps_redeemed = greatest(0, stamps_redeemed - o.loyalty_stamps_cost),
               updated_at = now()
         where user_id = o.user_id;
      end if;
      if v_un_stamp then
        update public.loyalty_cards
           set stamps_earned = greatest(stamps_redeemed, stamps_earned - 1),
               updated_at = now()
         where user_id = o.user_id;
      end if;
    end if;

    return o;
  end if;

  v_should_stamp :=
    o.counts_toward_loyalty
    and o.loyalty_stamped_at is null
    and p_status in ('confirmed', 'baking', 'decorating', 'out_for_delivery', 'delivered');

  update public.orders
     set status = p_status,
         loyalty_stamped_at = case when v_should_stamp then now() else loyalty_stamped_at end
   where id = p_order_id
  returning * into o;

  if v_should_stamp then
    perform pg_advisory_xact_lock(hashtext('loyalty:' || o.user_id));
    insert into public.loyalty_cards (user_id, stamps_earned)
    values (o.user_id, 1)
    on conflict (user_id) do update
      set stamps_earned = public.loyalty_cards.stamps_earned + 1,
          updated_at = now();
  end if;

  return o;
end $$;

revoke all on function public.set_order_status(uuid, public.order_status) from public, anon;
grant execute on function public.set_order_status(uuid, public.order_status) to authenticated;

-- Refund coupons and loyalty stamps if customer cancels a newly placed order
create or replace function public.cancel_order(p_order_id uuid)
returns public.orders
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  o public.orders;
  v_refund_reward boolean := false;
begin
  select * into o from public.orders
   where id = p_order_id and user_id = public.current_user_id()
   for update;
  if not found then
    raise exception 'order not found' using errcode = 'P0002';
  end if;
  if o.status <> 'placed' then
    raise exception 'only placed orders can be cancelled' using errcode = '22023';
  end if;

  v_refund_reward := o.loyalty_reward_applied and o.loyalty_stamps_cost > 0;

  update public.orders
     set status = 'cancelled',
         loyalty_reward_applied = case when v_refund_reward then false else loyalty_reward_applied end
   where id = o.id
  returning * into o;

  if o.coupon_code is not null then
    update public.coupons
       set used_count = greatest(0, used_count - 1)
     where code = o.coupon_code;
  end if;

  if v_refund_reward then
    perform pg_advisory_xact_lock(hashtext('loyalty:' || o.user_id));
    update public.loyalty_cards
       set stamps_redeemed = greatest(0, stamps_redeemed - o.loyalty_stamps_cost),
           updated_at = now()
     where user_id = o.user_id;
  end if;

  return o;
end $$;

revoke all on function public.cancel_order(uuid) from public, anon;
grant execute on function public.cancel_order(uuid) to authenticated;

-- Update place_order() to mark paid orders loyalty-eligible & atomically redeem Free Box of 6 Cupcakes
create or replace function public.place_order(p jsonb, p_idempotency_key uuid)
returns public.orders
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  uid text := public.current_user_id();
  s public.settings;
  o public.orders;
  item jsonb;
  prod record;
  reward_prod record;
  opt record;
  bcat public.builder_categories;
  v_card public.loyalty_cards;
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
  v_landmark text;
  v_phone text;
  v_pin text;
  v_slot text;
  v_fulfillment text;
  v_delivery_fee numeric;
  v_kitchen_addr text;
  v_claim_reward boolean := false;
  v_items_len int;
  v_reward_egg text;
  v_reward_prod_id uuid;
  v_target int := 6;
  v_counts_loyalty boolean := false;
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
  v_target := greatest(1, coalesce(s.loyalty_target, 6));

  v_claim_reward := coalesce((p->>'claim_loyalty_reward')::boolean, false);
  if jsonb_typeof(p->'items') <> 'array' then
    raise exception 'invalid items payload' using errcode = '22023';
  end if;
  v_items_len := jsonb_array_length(p->'items');

  if v_claim_reward then
    if not coalesce(s.loyalty_enabled, true) then
      raise exception 'loyalty rewards are currently disabled' using errcode = '22023';
    end if;
    if v_items_len not between 0 and 9 then
      raise exception 'reward order supports 0 to 9 additional items' using errcode = '22023';
    end if;
  else
    if v_items_len not between 1 and 10 then
      raise exception 'order needs 1 to 10 items' using errcode = '22023';
    end if;
  end if;

  v_fulfillment := coalesce(nullif(lower(trim(coalesce(p->>'fulfillment_type', ''))), ''), 'delivery');
  if v_fulfillment not in ('delivery', 'pickup') then
    raise exception 'invalid fulfillment type' using errcode = '22023';
  end if;

  v_phone := regexp_replace(coalesce(p->>'phone', ''), '[\s-]', '', 'g');
  v_phone := regexp_replace(v_phone, '^(\+91|91|0)(?=[0-9]{10}$)', '');
  if v_phone !~ '^[6-9][0-9]{9}$' then
    raise exception 'invalid phone' using errcode = '22023';
  end if;

  v_name := trim(coalesce(p->>'customer_name', ''));
  if char_length(v_name) < 2 or char_length(v_name) > 120 then
    raise exception 'name must be 2 to 120 characters' using errcode = '22023';
  end if;

  if v_fulfillment = 'pickup' then
    if not coalesce(s.pickup_enabled, true) then
      raise exception 'self-pickup is currently unavailable' using errcode = '22023';
    end if;
    v_delivery_fee := 0;
    v_kitchen_addr := coalesce(
      nullif(trim(s.business_address), ''),
      'Happy Times Bakes, Podanur, Coimbatore - 641023'
    );
    v_addr := left('Self-Pickup: ' || v_kitchen_addr, 500);
    v_pin := coalesce(substring(v_kitchen_addr from '([0-9]{6})'), '641023');
    v_landmark := nullif(left(trim(coalesce(s.pickup_instructions, '')), 200), '');
  else
    v_delivery_fee := s.delivery_fee;
    v_pin := trim(coalesce(p->>'pincode', ''));
    if v_pin !~ '^[0-9]{6}$' then
      raise exception 'invalid pincode' using errcode = '22023';
    end if;
    if cardinality(s.serviceable_pincodes) > 0 and not (v_pin = any (s.serviceable_pincodes)) then
      raise exception 'pincode not serviceable' using errcode = '22023';
    end if;
    v_addr := trim(coalesce(p->>'address', ''));
    if char_length(v_addr) < 6 or char_length(v_addr) > 500 then
      raise exception 'address must be 6 to 500 characters' using errcode = '22023';
    end if;
    v_landmark := left(nullif(trim(coalesce(p->>'landmark', '')), ''), 200);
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

  if v_claim_reward then
    begin
      v_reward_prod_id := (p->'reward_cupcake'->>'product_id')::uuid;
    exception when others then
      raise exception 'select a cupcake flavour for your free box' using errcode = '22023';
    end;
    if v_reward_prod_id is null then
      raise exception 'select a cupcake flavour for your free box' using errcode = '22023';
    end if;

    select pr.id, pr.name, c.kind into reward_prod
      from public.products pr join public.categories c on c.id = pr.category_id
     where pr.id = v_reward_prod_id and pr.active and c.kind = 'cupcake';
    if not found then
      raise exception 'selected reward cupcake flavour is unavailable' using errcode = '22023';
    end if;

    v_reward_egg := coalesce(nullif(trim(coalesce(p->'reward_cupcake'->>'egg', '')), ''), 'egg');
    if v_reward_egg not in ('egg', 'eggless') then
      raise exception 'invalid reward egg choice' using errcode = '22023';
    end if;

    perform pg_advisory_xact_lock(hashtext('loyalty:' || uid));
    select * into v_card from public.loyalty_cards where user_id = uid for update;
    if not found or (v_card.stamps_earned - v_card.stamps_redeemed) < v_target then
      raise exception 'you need % confirmed orders to claim a free Box of 6 Cupcakes', v_target using errcode = '22023';
    end if;

    update public.loyalty_cards
       set stamps_redeemed = v_card.stamps_redeemed + v_target,
           updated_at = now()
     where user_id = uid;

    v_lines := v_lines || jsonb_build_object(
      'product_id', reward_prod.id,
      'product_name', reward_prod.name || ' Cupcakes (Free Reward)',
      'weight_kg', 0.5,
      'quantity', 1,
      'unit_price', 0,
      'egg', v_reward_egg,
      'options', '[]'::jsonb,
      'message', null,
      'message_colour', null,
      'photo', null,
      'item_notes', 'Loyalty Reward: Free Box of 6 Cupcakes'
    );
  end if;

  v_coupon_code := nullif(upper(trim(coalesce(p->>'coupon_code', ''))), '');
  if v_coupon_code is not null then
    if v_subtotal <= 0 then
      raise exception 'coupons apply only to orders with paid items' using errcode = '22023';
    end if;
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

  v_counts_loyalty := coalesce(s.loyalty_enabled, true) and v_items_len > 0;

  insert into public.orders (
    user_id, idempotency_key, fulfillment_type, customer_name, phone, address, landmark, pincode,
    delivery_date, time_slot, occasion, occasion_date, person_name, notes, is_custom,
    coupon_code, discount_amount, subtotal, delivery_fee, total,
    counts_toward_loyalty, loyalty_reward_applied, loyalty_stamps_cost
  )
  values (
    uid, p_idempotency_key, v_fulfillment, v_name, v_phone, v_addr, v_landmark, v_pin,
    v_date, v_slot,
    left(nullif(trim(coalesce(p->>'occasion', '')), ''), 80),
    v_occasion_date,
    left(nullif(trim(coalesce(p->>'person_name', '')), ''), 80),
    left(nullif(trim(coalesce(p->>'notes', '')), ''), 1000), v_custom,
    v_coupon_code, v_discount, v_subtotal, v_delivery_fee, greatest(0, v_subtotal - v_discount) + v_delivery_fee,
    v_counts_loyalty, v_claim_reward, case when v_claim_reward then v_target else 0 end
  )
  returning * into o;

  insert into public.order_items (
    order_id, product_id, product_name, weight_kg, quantity, unit_price,
    egg, options, message, message_colour, reference_photo_path, item_notes
  )
  select
    o.id, (l->>'product_id')::uuid, l->>'product_name', (l->>'weight_kg')::numeric,
    (l->>'quantity')::int, (l->>'unit_price')::numeric, l->>'egg', l->'options',
    l->>'message', l->>'message_colour', l->>'photo', l->>'item_notes'
  from jsonb_array_elements(v_lines) l;

  return o;
end $$;

revoke all on function public.place_order(jsonb, uuid) from public, anon;
grant execute on function public.place_order(jsonb, uuid) to authenticated;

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
  total_spent numeric,
  stamps_earned int,
  stamps_redeemed int,
  available_stamps int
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
    coalesce(sum(o.total) filter (where o.status <> 'cancelled'), 0) as total_spent,
    coalesce(lc.stamps_earned, 0)::int as stamps_earned,
    coalesce(lc.stamps_redeemed, 0)::int as stamps_redeemed,
    greatest(0, coalesce(lc.stamps_earned, 0) - coalesce(lc.stamps_redeemed, 0))::int as available_stamps
  from public.profiles p
  left join public.orders o on o.user_id = p.id
  left join public.loyalty_cards lc on lc.user_id = p.id
  where p.id not like 'pending:%'
  group by p.id, p.email, p.full_name, p.phone, p.role, p.created_at, lc.stamps_earned, lc.stamps_redeemed
  order by p.created_at desc;
end $$;

revoke all on function public.admin_list_users() from public, anon;
grant execute on function public.admin_list_users() to authenticated;
