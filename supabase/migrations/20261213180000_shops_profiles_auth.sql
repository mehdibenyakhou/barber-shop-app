-- T3: shops, profiles, roles and Row Level Security foundation.
-- Every business table carries shop_id; RLS limits each user to their own shop.

create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to authenticated, service_role;

create type public.app_role as enum ('owner', 'barber', 'client');

-- ---------------------------------------------------------------- shops
create table public.shops (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) <= 60),
  name text not null check (char_length(name) between 1 and 120),
  currency char(3) not null default 'DZD' check (currency ~ '^[A-Z]{3}$'),
  timezone text not null default 'Africa/Algiers',
  default_locale text not null default 'fr' check (default_locale in ('fr', 'ar', 'en')),
  cancel_cutoff_minutes integer not null default 120 check (cancel_cutoff_minutes between 0 and 10080),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------- profiles
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  shop_id uuid not null references public.shops (id) on delete restrict,
  role public.app_role not null default 'client',
  full_name text not null check (char_length(full_name) between 1 and 120),
  -- E.164, e.g. +213555123456. Unique across the platform: it is a login identifier.
  phone text unique check (phone ~ '^\+[1-9][0-9]{7,14}$'),
  -- Real email address, if the user gave one (null for phone-only accounts).
  email text check (email is null or position('@' in email) > 1),
  locale text not null default 'fr' check (locale in ('fr', 'ar', 'en')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint profiles_phone_or_email check (phone is not null or email is not null)
);

create unique index profiles_email_key on public.profiles (lower(email)) where email is not null;
create index profiles_shop_id_idx on public.profiles (shop_id);

-- ---------------------------------------------------------------- updated_at
create function private.set_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create trigger shops_set_updated_at before update on public.shops
  for each row execute function private.set_updated_at();
create trigger profiles_set_updated_at before update on public.profiles
  for each row execute function private.set_updated_at();

-- ---------------------------------------------------------------- RLS helpers
-- security definer so policies can read the caller's profile without recursion.
create function private.current_shop_id() returns uuid
language sql stable security definer set search_path = '' as $$
  select shop_id from public.profiles where id = (select auth.uid());
$$;

create function private.current_app_role() returns public.app_role
language sql stable security definer set search_path = '' as $$
  select role from public.profiles where id = (select auth.uid());
$$;

create function private.is_staff() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(private.current_app_role() in ('owner', 'barber'), false);
$$;

revoke all on function private.current_shop_id(), private.current_app_role(), private.is_staff() from public;
grant execute on function private.current_shop_id(), private.current_app_role(), private.is_staff()
  to authenticated, service_role;

-- ---------------------------------------------------------------- new user -> profile
-- Every sign-up becomes a *client* of the shop given in metadata (shop_slug).
-- The role is never read from metadata, so nobody can sign up as owner or barber.
create function private.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_shop_id uuid;
  v_meta jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  v_locale text := coalesce(v_meta ->> 'locale', 'fr');
begin
  select id into v_shop_id from public.shops where slug = v_meta ->> 'shop_slug';
  if v_shop_id is null then
    raise exception 'unknown shop' using errcode = 'P0002';
  end if;

  insert into public.profiles (id, shop_id, role, full_name, phone, email, locale)
  values (
    new.id,
    v_shop_id,
    'client',
    coalesce(nullif(trim(v_meta ->> 'full_name'), ''), 'Client'),
    nullif(v_meta ->> 'phone', ''),
    -- Phone-only accounts use an internal address under .invalid; never store it as the real email.
    case when new.email like '%@phone.invalid' then null else lower(new.email) end,
    case when v_locale in ('fr', 'ar', 'en') then v_locale else 'fr' end
  );
  return new;
end;
$$;

create trigger on_auth_user_created after insert on auth.users
  for each row execute function private.handle_new_user();

-- ---------------------------------------------------------------- phone login lookup
-- Server-side only (service_role): resolves the auth email for a phone number so the
-- server can sign the user in. Never exposed to browsers (prevents enumeration).
create function private.auth_email_for_phone(p_phone text) returns text
language sql stable security definer set search_path = '' as $$
  select u.email
  from public.profiles p
  join auth.users u on u.id = p.id
  where p.phone = p_phone;
$$;

revoke all on function private.auth_email_for_phone(text) from public, anon, authenticated;
grant execute on function private.auth_email_for_phone(text) to service_role;

-- Public wrapper callable through the API by service_role only.
create function public.auth_email_for_phone(p_phone text) returns text
language sql stable security invoker set search_path = '' as $$
  select private.auth_email_for_phone(p_phone);
$$;
revoke all on function public.auth_email_for_phone(text) from public, anon, authenticated;
grant execute on function public.auth_email_for_phone(text) to service_role;

-- ---------------------------------------------------------------- privileges
alter table public.shops enable row level security;
alter table public.profiles enable row level security;

revoke all on public.shops, public.profiles from anon, authenticated;

-- Shop public info (name, currency, timezone...) is readable by anyone: the booking page needs it.
grant select on public.shops to anon, authenticated;
grant update (name, currency, timezone, default_locale, cancel_cutoff_minutes) on public.shops to authenticated;

grant select on public.profiles to authenticated;
-- Users may only change these columns of their own profile; role and shop_id are not grantable.
grant update (full_name, locale) on public.profiles to authenticated;

-- ---------------------------------------------------------------- policies: shops
create policy "shops are publicly readable" on public.shops
  for select to anon, authenticated using (true);

create policy "owner updates own shop" on public.shops
  for update to authenticated
  using (id = (select private.current_shop_id()) and (select private.current_app_role()) = 'owner')
  with check (id = (select private.current_shop_id()));

-- ---------------------------------------------------------------- policies: profiles
create policy "users read own profile" on public.profiles
  for select to authenticated using (id = (select auth.uid()));

create policy "staff read profiles of their shop" on public.profiles
  for select to authenticated
  using (shop_id = (select private.current_shop_id()) and (select private.is_staff()));

create policy "users update own profile" on public.profiles
  for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));
