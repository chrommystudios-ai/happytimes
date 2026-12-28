-- Seed: menu, placeholder options and settings. Idempotent (never overwrites admin edits).

insert into public.settings (id) values (1) on conflict (id) do nothing;

insert into public.categories (slug, name, kind, sort_order) values
  ('classic-cakes',   'Classic cakes',   'cake',    1),
  ('signature-cakes', 'Signature cakes', 'cake',    2),
  ('brownies',        'Brownies',        'brownie', 3)
on conflict (slug) do nothing;

create temp table _menu (cat text, name text, p1 numeric, p05 numeric, ord int) on commit drop;
insert into _menu values
  ('classic-cakes','Black Forest',750,450,1),
  ('classic-cakes','White Forest',750,450,2),
  ('classic-cakes','Chocolate',850,500,3),
  ('classic-cakes','Red Velvet',850,500,4),
  ('classic-cakes','Choco Truffle',950,550,5),
  ('classic-cakes','Butterscotch',950,550,6),
  ('classic-cakes','Vanilla',700,400,7),
  ('classic-cakes','Pistachio',700,400,8),
  ('classic-cakes','Mango',700,400,9),
  ('classic-cakes','Blueberry',800,450,10),
  ('classic-cakes','Black Currant',800,450,11),
  ('signature-cakes','Choco Cloud Delight',900,550,1),
  ('signature-cakes','Nutella Choco Cake',1050,650,2),
  ('signature-cakes','Triple Chocolate Cake',950,550,3),
  ('signature-cakes','Rich Strawberry Cake',850,500,4),
  ('brownies','Classic Brownie',1050,650,1),
  ('brownies','Nutella Brownie',1450,850,2),
  ('brownies','Brownie Tower Cake',1050,650,3),
  ('brownies','Triple Choco Brownie',1250,750,4);

insert into public.products (category_id, slug, name, sort_order)
select c.id, trim(both '-' from lower(regexp_replace(m.name, '[^a-zA-Z0-9]+', '-', 'g'))), m.name, m.ord
from _menu m join public.categories c on c.slug = m.cat
on conflict (slug) do nothing;

insert into public.product_prices (product_id, weight_kg, price)
select p.id, w.kg, case w.kg when 1 then m.p1 else m.p05 end
from _menu m
join public.products p on p.name = m.name
cross join (values (1::numeric), (0.5::numeric)) w(kg)
on conflict (product_id, weight_kg) do nothing;

-- PLACEHOLDER option prices: owner to confirm; editable in admin.
insert into public.custom_options (type, name, extra_price, needs_72h, sort_order) values
  ('shape','Round',0,false,1), ('shape','Heart',100,true,2), ('shape','Square',50,true,3),
  ('tier','1 Tier',0,false,1), ('tier','2 Tier',600,true,2), ('tier','3 Tier',1400,true,3),
  ('filling','None',0,false,1), ('filling','Chocolate Ganache',100,false,2),
  ('filling','Fresh Fruit',120,false,3), ('filling','Caramel',90,false,4),
  ('frosting','Whipped Cream',0,false,1), ('frosting','Buttercream',50,false,2),
  ('frosting','Chocolate Ganache',100,false,3),
  ('topping','Sprinkles',30,false,1), ('topping','Fresh Berries',150,false,2),
  ('topping','Chocolate Shards',80,false,3),
  ('candle','Regular candles',0,false,1), ('candle','Number candle',40,false,2)
on conflict (type, name) do nothing;
