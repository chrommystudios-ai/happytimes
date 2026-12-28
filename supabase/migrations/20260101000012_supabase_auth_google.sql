-- Migrate from Clerk to native Supabase Auth (Google OAuth).
--
-- ID columns are already `text` (see migration 000009) and every RLS policy / RPC resolves the caller via
-- public.current_user_id() = auth.jwt()->>'sub'. For Supabase Auth JWTs `sub` is the auth.users UUID as text,
-- so existing policies keep working unchanged. Orders of customers with old Clerk ids are re-linked by
-- verified Google email the first time that customer signs in with Supabase (Clerk ids are never assumed
-- to equal Supabase ids).

alter table public.profiles add column if not exists email text;
alter table public.profiles add column if not exists avatar_url text;
alter table public.profiles add column if not exists updated_at timestamptz not null default now();

create or replace function public.handle_auth_user()
returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_id    text := new.id::text;
  v_email text := nullif(lower(trim(coalesce(new.email, ''))), '');
  v_name  text := nullif(trim(coalesce(new.raw_user_meta_data->>'full_name', new.raw_user_meta_data->>'name', '')), '');
  v_avatar text := nullif(coalesce(new.raw_user_meta_data->>'avatar_url', new.raw_user_meta_data->>'picture', ''), '');
  v_role  public.user_role := 'customer';
  v_old   text[];
begin
  -- Legacy (Clerk / pending) profiles for the same email, carried over once.
  if v_email is not null then
    select coalesce(array_agg(id), '{}'),
           case when bool_or(role = 'admin') then 'admin'::public.user_role else 'customer'::public.user_role end
      into v_old, v_role
      from public.profiles
     where lower(email) = v_email and id <> v_id;
    v_role := coalesce(v_role, 'customer');
  end if;

  insert into public.profiles (id, email, full_name, avatar_url, role)
  values (v_id, v_email, v_name, v_avatar, v_role)
  on conflict (id) do update
    set email      = coalesce(excluded.email, public.profiles.email),
        full_name  = coalesce(nullif(public.profiles.full_name, ''), excluded.full_name),
        avatar_url = coalesce(excluded.avatar_url, public.profiles.avatar_url),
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

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_auth_user();

drop trigger if exists on_auth_user_updated on auth.users;
create trigger on_auth_user_updated
  after update of email, raw_user_meta_data on auth.users
  for each row execute function public.handle_auth_user();

-- Clerk-only RPC is no longer used.
drop function if exists public.sync_clerk_profile(text, text);

-- Keep updated_at fresh on customer edits.
create or replace function public.touch_profile_updated_at()
returns trigger language plpgsql set search_path = public, pg_temp as $$
begin new.updated_at := now(); return new; end $$;
drop trigger if exists profiles_touch on public.profiles;
create trigger profiles_touch before update on public.profiles
  for each row execute function public.touch_profile_updated_at();

-- Backfill avatar/updated_at is automatic; RLS from migration 000009 is unchanged:
--   profiles_select / profiles_update_own : id = current_user_id() (or admin read)
--   orders_select                        : user_id = current_user_id() (or admin)
-- The `role` column is not in the customers' UPDATE grant, so users cannot self-promote.
