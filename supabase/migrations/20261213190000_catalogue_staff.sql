-- T5 + T6: services and prices, barbers, weekly working hours, time off.

create extension if not exists btree_gist with schema extensions;

-- ---------------------------------------------------------------- helpers
create function private.is_shop_owner(p_shop_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(
    (select role = 'owner' and shop_id = p_shop_id from public.profiles where id = (select auth.uid())),
    false);
$$;

create function private.is_shop_staff(p_shop_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(
    (select role in ('owner', 'barber') and shop_id = p_shop_id from public.profiles where id = (select auth.uid())),
    false);
$$;

revoke all on function private.is_shop_owner(uuid), private.is_shop_staff(uuid) from public;
grant execute on function private.is_shop_owner(uuid), private.is_shop_staff(uuid) to anon, authenticated, service_role;
grant usage on schema private to anon;

-- ---------------------------------------------------------------- barbers
create table public.barbers (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references public.shops (id) on delete restrict,
  -- Login account of the barber (owner or barber profile). Null: barber without an account.
  profile_id uuid unique references public.profiles (id) on delete set null,
  display_name text not null check (char_length(display_name) between 1 and 60),
  active boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, shop_id)
);
create index barbers_shop_id_idx on public.barbers (shop_id);

-- ---------------------------------------------------------------- services
create table public.services (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references public.shops (id) on delete restrict,
  name_fr text not null check (char_length(name_fr) between 1 and 80),
  name_ar text not null check (char_length(name_ar) between 1 and 80),
  name_en text not null check (char_length(name_en) between 1 and 80),
  duration_minutes integer not null check (duration_minutes between 5 and 480 and duration_minutes % 5 = 0),
  -- Integer minor units of the shop currency (e.g. centimes). Never a float.
  price_amount bigint not null check (price_amount >= 0),
  active boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, shop_id)
);
create index services_shop_id_idx on public.services (shop_id);

-- Optional price for one barber; otherwise services.price_amount applies.
create table public.barber_service_prices (
  shop_id uuid not null,
  barber_id uuid not null,
  service_id uuid not null,
  price_amount bigint not null check (price_amount >= 0),
  primary key (barber_id, service_id),
  foreign key (barber_id, shop_id) references public.barbers (id, shop_id) on delete cascade,
  foreign key (service_id, shop_id) references public.services (id, shop_id) on delete cascade
);
create index barber_service_prices_service_idx on public.barber_service_prices (service_id);
create index barber_service_prices_shop_idx on public.barber_service_prices (shop_id);

-- ---------------------------------------------------------------- weekly hours
-- One row per working period; a break is the gap between two periods of the same day.
create table public.working_hours (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null,
  barber_id uuid not null,
  weekday smallint not null check (weekday between 1 and 7), -- ISO: 1 = Monday ... 7 = Sunday
  start_minute smallint not null check (start_minute between 0 and 1439), -- minutes after midnight, shop time
  end_minute smallint not null check (end_minute between 1 and 1440),
  check (end_minute > start_minute),
  foreign key (barber_id, shop_id) references public.barbers (id, shop_id) on delete cascade,
  constraint working_hours_no_overlap exclude using gist (
    barber_id with =,
    weekday with =,
    int4range(start_minute, end_minute) with &&
  )
);
create index working_hours_shop_idx on public.working_hours (shop_id);

-- ---------------------------------------------------------------- time off
create table public.time_off (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null,
  barber_id uuid not null,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  note text check (note is null or char_length(note) <= 200),
  created_at timestamptz not null default now(),
  check (ends_at > starts_at),
  foreign key (barber_id, shop_id) references public.barbers (id, shop_id) on delete cascade
);
create index time_off_barber_range_idx on public.time_off using gist (barber_id, tstzrange(starts_at, ends_at));
create index time_off_shop_idx on public.time_off (shop_id);

-- ---------------------------------------------------------------- updated_at
create trigger barbers_set_updated_at before update on public.barbers
  for each row execute function private.set_updated_at();
create trigger services_set_updated_at before update on public.services
  for each row execute function private.set_updated_at();

-- ---------------------------------------------------------------- privileges + RLS
alter table public.barbers enable row level security;
alter table public.services enable row level security;
alter table public.barber_service_prices enable row level security;
alter table public.working_hours enable row level security;
alter table public.time_off enable row level security;

revoke all on public.barbers, public.services, public.barber_service_prices,
  public.working_hours, public.time_off from anon, authenticated;

grant select on public.barbers, public.services, public.barber_service_prices, public.working_hours to anon, authenticated;
grant select on public.time_off to authenticated;
grant insert, update, delete on public.barbers, public.services, public.barber_service_prices,
  public.working_hours, public.time_off to authenticated;

-- Booking pages show active barbers and services to everyone; staff also see inactive ones.
create policy "active barbers are public, staff see all" on public.barbers
  for select to anon, authenticated
  using (active or (select private.is_shop_staff(shop_id)));
create policy "owner manages barbers" on public.barbers
  for all to authenticated
  using ((select private.is_shop_owner(shop_id)))
  with check ((select private.is_shop_owner(shop_id)));

create policy "active services are public, staff see all" on public.services
  for select to anon, authenticated
  using (active or (select private.is_shop_staff(shop_id)));
create policy "owner manages services" on public.services
  for all to authenticated
  using ((select private.is_shop_owner(shop_id)))
  with check ((select private.is_shop_owner(shop_id)));

create policy "barber prices are public" on public.barber_service_prices
  for select to anon, authenticated using (true);
create policy "owner manages barber prices" on public.barber_service_prices
  for all to authenticated
  using ((select private.is_shop_owner(shop_id)))
  with check ((select private.is_shop_owner(shop_id)));

create policy "working hours are public" on public.working_hours
  for select to anon, authenticated using (true);
create policy "owner manages working hours" on public.working_hours
  for all to authenticated
  using ((select private.is_shop_owner(shop_id)))
  with check ((select private.is_shop_owner(shop_id)));

-- Time off notes are private to the shop's staff. Free slots (T7) are computed server-side.
create policy "staff read time off" on public.time_off
  for select to authenticated using ((select private.is_shop_staff(shop_id)));
create policy "owner manages time off" on public.time_off
  for all to authenticated
  using ((select private.is_shop_owner(shop_id)))
  with check ((select private.is_shop_owner(shop_id)));

-- ---------------------------------------------------------------- staff accounts
-- Owner turns a profile of their shop into a barber (or back to client). Never into an owner.
create function public.set_staff_role(p_profile_id uuid, p_role public.app_role) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_shop uuid := private.current_shop_id();
begin
  if not private.is_shop_owner(v_shop) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if p_role not in ('barber', 'client') then
    raise exception 'invalid role' using errcode = '22023';
  end if;
  update public.profiles set role = p_role
  where id = p_profile_id and shop_id = v_shop and role <> 'owner';
  if not found then
    raise exception 'profile not found' using errcode = 'P0002';
  end if;
end;
$$;
revoke all on function public.set_staff_role(uuid, public.app_role) from public, anon;
grant execute on function public.set_staff_role(uuid, public.app_role) to authenticated;

-- Replaces a barber's periods for one weekday in a single transaction (RLS applies: owner only).
create function public.replace_working_hours(p_barber_id uuid, p_weekday smallint, p_periods jsonb)
returns void
language plpgsql security invoker set search_path = '' as $$
declare
  v_shop uuid;
begin
  select shop_id into v_shop from public.barbers where id = p_barber_id;
  if v_shop is null or not private.is_shop_owner(v_shop) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  delete from public.working_hours where barber_id = p_barber_id and weekday = p_weekday;
  insert into public.working_hours (shop_id, barber_id, weekday, start_minute, end_minute)
  select v_shop, p_barber_id, p_weekday, (p ->> 'start')::smallint, (p ->> 'end')::smallint
  from jsonb_array_elements(p_periods) as p;
end;
$$;
revoke all on function public.replace_working_hours(uuid, smallint, jsonb) from public, anon;
grant execute on function public.replace_working_hours(uuid, smallint, jsonb) to authenticated;
