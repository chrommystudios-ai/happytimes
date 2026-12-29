-- Compliance features:
-- 1) Data minimization in auth trigger (stop storing unnecessary avatar_url)
-- 2) Email notification opt-out & one-click unsubscribe token
-- 3) Recorded age (18+) & legal policy acceptance timestamps
-- 4) Official business details columns on settings
-- 5) Self-service & admin-fulfilled data deletion requests

-- 1. Profile compliance & email preference columns
alter table public.profiles
  add column if not exists email_notifications boolean not null default true,
  add column if not exists unsubscribe_token uuid not null default gen_random_uuid(),
  add column if not exists age_confirmed_at timestamptz,
  add column if not exists policy_accepted_at timestamptz;

create unique index if not exists profiles_unsubscribe_token_idx
  on public.profiles (unsubscribe_token);

grant update (full_name, phone, email_notifications, age_confirmed_at, policy_accepted_at)
  on public.profiles to authenticated;

-- 2. Data minimization: stop collecting unused avatar_url from Google OAuth metadata
create or replace function public.handle_auth_user()
returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_id    text := new.id::text;
  v_email text := nullif(lower(trim(coalesce(new.email, ''))), '');
  v_name  text := nullif(trim(coalesce(new.raw_user_meta_data->>'full_name', new.raw_user_meta_data->>'name', '')), '');
  v_role  public.user_role := 'customer';
  v_old   text[];
begin
  if v_email is not null then
    select coalesce(array_agg(id), '{}'),
           case when bool_or(role = 'admin') then 'admin'::public.user_role else 'customer'::public.user_role end
      into v_old, v_role
      from public.profiles
     where lower(email) = v_email and id <> v_id;
    v_role := coalesce(v_role, 'customer');
  end if;

  insert into public.profiles (id, email, full_name, avatar_url, role)
  values (v_id, v_email, v_name, null, v_role)
  on conflict (id) do update
    set email      = coalesce(excluded.email, public.profiles.email),
        full_name  = coalesce(nullif(public.profiles.full_name, ''), excluded.full_name),
        updated_at = now();

  if v_old is not null and array_length(v_old, 1) > 0 then
    update public.orders               set user_id    = v_id where user_id    = any (v_old);
    update public.user_addresses       set user_id    = v_id where user_id    = any (v_old);
    update public.order_status_history set changed_by = v_id where changed_by = any (v_old);
    update public.profiles p set phone = coalesce(p.phone, o.phone)
      from (select phone from public.profiles where id = any (v_old) and phone is not null limit 1) o
     where p.id = v_id;
    delete from public.profiles where id = any (v_old);
  end if;

  return new;
end $$;

revoke all on function public.handle_auth_user() from public, anon, authenticated;

-- 3. Business identity details editable by owner in Settings
alter table public.settings
  add column if not exists business_name text not null default 'Happy Times',
  add column if not exists business_address text not null default '',
  add column if not exists contact_email text not null default '',
  add column if not exists contact_phone text not null default '',
  add column if not exists whatsapp text not null default '',
  add column if not exists fssai_number text not null default '',
  add column if not exists support_hours text not null default 'Daily, 9:00 AM – 8:00 PM IST';

-- 4. One-click email unsubscribe RPC (works from inbox links without sign-in)
create or replace function public.unsubscribe_by_token(p_token uuid)
returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_id text;
begin
  if p_token is null then
    return jsonb_build_object('ok', false, 'message', 'Invalid unsubscribe link.');
  end if;

  update public.profiles
     set email_notifications = false,
         updated_at = now()
   where unsubscribe_token = p_token
   returning id into v_id;

  if not found then
    return jsonb_build_object('ok', false, 'message', 'Unsubscribe link could not be verified or was already removed.');
  end if;

  return jsonb_build_object('ok', true, 'message', 'You have been unsubscribed from Happy Times email updates.');
end $$;

revoke all on function public.unsubscribe_by_token(uuid) from public;
grant execute on function public.unsubscribe_by_token(uuid) to anon, authenticated;

-- 5. Data deletion requests table & RPCs
create table if not exists public.data_deletion_requests (
  id uuid primary key default gen_random_uuid(),
  user_id text not null,
  user_email text not null default '',
  reason text,
  status text not null default 'pending' check (status in ('pending', 'completed', 'cancelled')),
  created_at timestamptz not null default now(),
  resolved_at timestamptz
);

create index if not exists data_deletion_requests_user_idx
  on public.data_deletion_requests (user_id, created_at desc);

create index if not exists data_deletion_requests_status_idx
  on public.data_deletion_requests (status, created_at desc);

alter table public.data_deletion_requests enable row level security;

revoke all on public.data_deletion_requests from anon;
revoke insert, update, delete on public.data_deletion_requests from authenticated;

create policy data_deletion_select on public.data_deletion_requests
  for select to authenticated
  using (user_id = public.current_user_id() or public.is_admin());

create policy data_deletion_admin_update on public.data_deletion_requests
  for update to authenticated
  using (public.is_admin())
  with check (public.is_admin());

create or replace function public.request_data_deletion(p_reason text default null)
returns public.data_deletion_requests
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid text := public.current_user_id();
  v_email text := '';
  v_existing public.data_deletion_requests;
  v_res public.data_deletion_requests;
begin
  if v_uid is null then
    raise exception 'login required' using errcode = '28000';
  end if;

  select * into v_existing
    from public.data_deletion_requests
   where user_id = v_uid and status = 'pending'
   order by created_at desc
   limit 1;

  if found then
    return v_existing;
  end if;

  select coalesce(email, '') into v_email from public.profiles where id = v_uid;

  -- Immediate data minimization: remove saved delivery addresses and unsubscribe notifications
  delete from public.user_addresses where user_id = v_uid;
  update public.profiles
     set phone = null,
         email_notifications = false,
         avatar_url = null,
         updated_at = now()
   where id = v_uid;

  insert into public.data_deletion_requests (user_id, user_email, reason, status)
  values (v_uid, v_email, nullif(left(trim(coalesce(p_reason, '')), 500), ''), 'pending')
  returning * into v_res;

  return v_res;
end $$;

create or replace function public.admin_complete_data_deletion(p_request_id uuid)
returns public.data_deletion_requests
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_req public.data_deletion_requests;
  v_target text;
begin
  if not public.is_admin() then
    raise exception 'admin only' using errcode = '42501';
  end if;

  select * into v_req from public.data_deletion_requests where id = p_request_id;
  if not found then
    raise exception 'deletion request not found' using errcode = 'P0002';
  end if;

  v_target := v_req.user_id;
  if v_target = public.current_user_id() then
    raise exception 'cannot anonymize your own active admin session' using errcode = '22023';
  end if;

  delete from public.user_addresses where user_id = v_target;

  update public.profiles
     set full_name = 'Deleted customer',
         phone = null,
         email = 'deleted-' || left(v_target, 8) || '@deleted.invalid',
         avatar_url = null,
         email_notifications = false,
         role = 'customer',
         updated_at = now()
   where id = v_target;

  -- Anonymize PII on finished orders while preserving accounting totals
  update public.orders
     set customer_name = 'Deleted customer',
         phone = '0000000000',
         address = 'Erased upon customer request',
         landmark = null,
         person_name = null,
         notes = null
   where user_id = v_target
     and status in ('delivered', 'cancelled');

  update public.data_deletion_requests
     set status = 'completed',
         resolved_at = now()
   where id = p_request_id
   returning * into v_req;

  return v_req;
end $$;

revoke all on function public.request_data_deletion(text) from public, anon;
revoke all on function public.admin_complete_data_deletion(uuid) from public, anon;
grant execute on function public.request_data_deletion(text) to authenticated;
grant execute on function public.admin_complete_data_deletion(uuid) to authenticated;
