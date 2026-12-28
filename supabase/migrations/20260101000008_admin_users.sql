-- Admin user listing & role management (Stage 6)
create or replace function public.admin_list_users()
returns table (
  id uuid,
  email text,
  full_name text,
  phone text,
  role public.user_role,
  created_at timestamptz,
  order_count bigint,
  total_spent numeric
)
language plpgsql stable security definer set search_path = public, auth, pg_temp as $$
begin
  if not public.is_admin() then
    raise exception 'admin only' using errcode = '42501';
  end if;

  return query
  select
    p.id,
    u.email::text,
    p.full_name,
    p.phone,
    p.role,
    p.created_at,
    coalesce(count(o.id) filter (where o.status <> 'cancelled'), 0) as order_count,
    coalesce(sum(o.total) filter (where o.status <> 'cancelled'), 0) as total_spent
  from public.profiles p
  join auth.users u on u.id = p.id
  left join public.orders o on o.user_id = p.id
  group by p.id, u.email, p.full_name, p.phone, p.role, p.created_at
  order by p.created_at desc;
end $$;

create or replace function public.admin_set_user_role(p_user_id uuid, p_role public.user_role)
returns public.profiles
language plpgsql security definer set search_path = public, pg_temp as $$
declare res public.profiles;
begin
  if not public.is_admin() then
    raise exception 'admin only' using errcode = '42501';
  end if;
  if p_user_id = auth.uid() and p_role <> 'admin' then
    raise exception 'cannot remove your own admin role' using errcode = '22023';
  end if;
  update public.profiles set role = p_role where id = p_user_id returning * into res;
  if not found then
    raise exception 'user not found' using errcode = 'P0002';
  end if;
  return res;
end $$;

revoke all on function public.admin_list_users() from public, anon;
revoke all on function public.admin_set_user_role(uuid, public.user_role) from public, anon;
grant execute on function public.admin_list_users() to authenticated;
grant execute on function public.admin_set_user_role(uuid, public.user_role) to authenticated;
