-- Pre-seed owner admin email carryover when signing in via Clerk Third-Party Auth
insert into public.profiles (id, email, role)
values ('pending:vibind007@gmail.com', 'vibind007@gmail.com', 'admin')
on conflict (id) do nothing;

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

  if v_jwt_email is not null then
    select role into v_role from public.profiles
    where lower(email) = v_jwt_email and id <> v_uid
    order by (role = 'admin') desc
    limit 1;
    v_role := coalesce(v_role, 'customer');
    delete from public.profiles where id like 'pending:%' and lower(email) = v_jwt_email;
  end if;

  insert into public.profiles (id, email, full_name, role)
  values (v_uid, v_email, v_name, v_role)
  on conflict (id) do update
    set email = coalesce(excluded.email, public.profiles.email),
        full_name = coalesce(nullif(public.profiles.full_name, ''), excluded.full_name),
        role = case when public.profiles.role = 'admin' then 'admin' else excluded.role end
  returning * into v_res;

  return v_res;
end $$;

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
  where p.id not like 'pending:%'
  group by p.id, p.email, p.full_name, p.phone, p.role, p.created_at
  order by p.created_at desc;
end $$;
