-- Database security, pricing, concurrency & capacity tests (Clerk text IDs)
-- Run with: supabase test db
begin;
select plan(15);

insert into public.profiles (id, email, full_name, role) values
 ('user_test_a1', 'a@t.io', 'Asha', 'customer'),
 ('user_test_b2', 'b@t.io', 'Babu', 'customer'),
 ('user_test_c3', 'c@t.io', 'Chitra', 'customer');

insert into public.blocked_dates values (current_date + 20, 'test');
update public.settings set daily_capacity = 2 where id = 1;

create temp table ctx as select
  (select id from public.products where name = 'Black Forest') as cake,
  (select id from public.products where name = 'Classic Brownie') as brownie,
  (select id from public.custom_options where name = '2 Tier') as tier;
grant select on ctx to authenticated;

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"user_test_a1","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'user_test_a1', true);

select throws_ok($$update public.profiles set role = 'admin' where id = public.current_user_id()$$, '42501', null, 'user cannot change role');

select lives_ok($$select public.place_order(jsonb_build_object('customer_name','Asha','phone','9876543210',
  'address','12 Main Road','pincode','560001','delivery_date',current_date + 5,'time_slot','10-12',
  'total', 1, 'items', jsonb_build_array(jsonb_build_object('product_id',(select cake from ctx),'weight_kg',1.5,
  'quantity',1,'unit_price',1,'message','Happy Birthday'))), '11111111-1111-1111-1111-111111111111')$$, 'valid order');

select is((select total from public.orders where idempotency_key = '11111111-1111-1111-1111-111111111111'),
  1260::numeric, 'tampered price ignored: 750 + 450 + 60 delivery');
select matches((select order_number from public.orders where idempotency_key = '11111111-1111-1111-1111-111111111111'), '^HT-[0-9]{6}$', 'order number format');
select is((select (public.place_order('{}'::jsonb, '11111111-1111-1111-1111-111111111111')).idempotency_key::text),
  '11111111-1111-1111-1111-111111111111', 'repeat submission returns same order');
select is((select count(*)::int from public.orders where user_id = 'user_test_a1'), 1, 'only one order created on repeat');

select throws_ok($$select public.place_order(jsonb_build_object('customer_name','Asha','phone','9876543210',
  'address','12 Main Road','pincode','560001','delivery_date',current_date + 20,'time_slot','10-12',
  'items', jsonb_build_array(jsonb_build_object('product_id',(select cake from ctx),'weight_kg',1))), gen_random_uuid())$$,
  '22023', 'date unavailable', 'blocked date rejected');
select throws_ok($$select public.place_order(jsonb_build_object('customer_name','Asha','phone','9876543210',
  'address','12 Main Road','pincode','560001','delivery_date',current_date + 5,'time_slot','10-12',
  'items', jsonb_build_array(jsonb_build_object('product_id',(select cake from ctx),'weight_kg',1,'message',repeat('x',31)))), gen_random_uuid())$$,
  '22023', 'message too long', 'long message rejected');
select throws_ok($$select public.place_order(jsonb_build_object('customer_name','Asha','phone','9876543210',
  'address','12 Main Road','pincode','560001','delivery_date',current_date + 5,'time_slot','10-12',
  'items', jsonb_build_array(jsonb_build_object('product_id',(select brownie from ctx),'weight_kg',1.5))), gen_random_uuid())$$,
  '22023', 'brownies are sold as 0.5 kg or 1 kg only', 'brownie 1.5 kg rejected');
select throws_ok($$select public.place_order(jsonb_build_object('customer_name','Asha','phone','9876543210',
  'address','12 Main Road','pincode','560001','delivery_date',(now() at time zone 'Asia/Kolkata')::date + 2,'time_slot','10-12',
  'items', jsonb_build_array(jsonb_build_object('product_id',(select cake from ctx),'weight_kg',1,'option_ids',jsonb_build_array((select tier from ctx))))), gen_random_uuid())$$,
  '22023', 'delivery date too soon', 'tiered cake needs 72h');
select throws_ok($$select public.place_order(jsonb_build_object('customer_name','Asha','phone','1234567890',
  'address','12 Main Road','pincode','560001','delivery_date',current_date + 5,'time_slot','10-12',
  'items', jsonb_build_array(jsonb_build_object('product_id',(select cake from ctx),'weight_kg',1))), gen_random_uuid())$$,
  '22023', 'invalid phone', 'bad phone rejected');

-- Second user cannot read first user's orders, and can take capacity slot 2
select set_config('request.jwt.claims', '{"sub":"user_test_b2","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'user_test_b2', true);
select is((select count(*)::int from public.orders where user_id = 'user_test_a1'), 0, 'second user cannot read first user''s order');

select lives_ok($$select public.place_order(jsonb_build_object('customer_name','Babu','phone','9876543211',
  'address','14 Park Street','pincode','560001','delivery_date',current_date + 5,'time_slot','10-12',
  'items', jsonb_build_array(jsonb_build_object('product_id',(select cake from ctx),'weight_kg',1))), gen_random_uuid())$$, 'second user claims final capacity slot');

-- Third user ordering on the same full date is cleanly rejected
select set_config('request.jwt.claims', '{"sub":"user_test_c3","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'user_test_c3', true);
select throws_ok($$select public.place_order(jsonb_build_object('customer_name','Chitra','phone','9876543212',
  'address','18 Lake View','pincode','560001','delivery_date',current_date + 5,'time_slot','10-12',
  'items', jsonb_build_array(jsonb_build_object('product_id',(select cake from ctx),'weight_kg',1))), gen_random_uuid())$$,
  '22023', 'date fully booked', 'concurrent 3rd user rejected when capacity full');

select * from finish();
rollback;
