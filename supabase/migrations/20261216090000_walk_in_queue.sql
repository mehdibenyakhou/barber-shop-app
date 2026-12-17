-- T13: walk-in queue. Staff add walk-ins (name + service), see the order and the
-- estimated wait, and start one: it becomes a visit (an appointment starting now).

create type public.walk_in_status as enum ('waiting', 'started', 'left');

create table public.walk_ins (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references public.shops (id) on delete cascade,
  service_id uuid not null,
  client_name text not null check (char_length(client_name) between 1 and 120),
  client_phone text check (client_phone is null or client_phone ~ '^\+[1-9][0-9]{7,14}$'),
  -- A barber the client asked for; null = whoever is free first.
  barber_id uuid,
  status public.walk_in_status not null default 'waiting',
  -- The visit created when the walk-in was started.
  appointment_id uuid references public.appointments (id) on delete set null,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (service_id, shop_id) references public.services (id, shop_id) on delete restrict,
  foreign key (barber_id, shop_id) references public.barbers (id, shop_id) on delete set null (barber_id)
);

-- The queue: waiting walk-ins of a shop, oldest first.
create index walk_ins_waiting_idx on public.walk_ins (shop_id, created_at) where status = 'waiting';

create trigger walk_ins_updated_at before update on public.walk_ins
  for each row execute function private.set_updated_at();

alter table public.walk_ins enable row level security;
revoke all on public.walk_ins from anon, authenticated;
-- Reads only; changes go through the functions below.
grant select on public.walk_ins to authenticated;

create policy "staff read the queue of their shop" on public.walk_ins
  for select to authenticated
  using (shop_id = (select shop_id from public.profiles where id = (select auth.uid())) and (select private.is_staff()));

-- ---------------------------------------------------------------- add
create function public.add_walk_in(
  p_service_id uuid,
  p_client_name text,
  p_client_phone text default null,
  p_barber_id uuid default null
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_profile public.profiles;
  v_id uuid;
begin
  select * into v_profile from public.profiles where id = auth.uid();
  if v_profile.id is null or v_profile.role not in ('owner', 'barber') then
    raise exception 'staff only' using errcode = '42501';
  end if;
  if not exists (select 1 from public.services where id = p_service_id and shop_id = v_profile.shop_id and active) then
    raise exception 'unknown service' using errcode = '22023';
  end if;
  if p_barber_id is not null
     and not exists (select 1 from public.barbers where id = p_barber_id and shop_id = v_profile.shop_id and active) then
    raise exception 'unknown barber' using errcode = '22023';
  end if;
  insert into public.walk_ins (shop_id, service_id, client_name, client_phone, barber_id, created_by)
  values (v_profile.shop_id, p_service_id, trim(p_client_name), p_client_phone, p_barber_id, v_profile.id)
  returning id into v_id;
  return v_id;
end;
$$;
revoke all on function public.add_walk_in(uuid, text, text, uuid) from public, anon;
grant execute on function public.add_walk_in(uuid, text, text, uuid) to authenticated;

-- ---------------------------------------------------------------- start
/**
 * Starts a waiting walk-in now with a barber: creates the visit (an appointment from
 * now for the service duration) and links it. p_barber_id null = the barber asked for,
 * else the first active barber free right now, in display order.
 * The no-double-booking constraint guarantees the visit never overlaps an existing
 * booking of that barber: then slot_taken (23P01). Not waiting any more: 22023.
 */
create function public.start_walk_in(p_walk_in_id uuid, p_barber_id uuid default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_profile public.profiles;
  v_walk_in public.walk_ins;
  v_service public.services;
  v_barber_id uuid;
  v_start timestamptz := date_trunc('minute', now());
  v_price bigint;
  v_id uuid;
begin
  select * into v_profile from public.profiles where id = auth.uid();
  if v_profile.id is null or v_profile.role not in ('owner', 'barber') then
    raise exception 'staff only' using errcode = '42501';
  end if;
  select * into v_walk_in from public.walk_ins
  where id = p_walk_in_id and shop_id = v_profile.shop_id
  for update;
  if v_walk_in.id is null or v_walk_in.status <> 'waiting' then
    raise exception 'not waiting' using errcode = '22023';
  end if;
  select * into v_service from public.services where id = v_walk_in.service_id;

  for v_barber_id in
    select b.id from public.barbers b
    where b.shop_id = v_profile.shop_id and b.active
      and b.id = coalesce(p_barber_id, v_walk_in.barber_id, b.id)
    order by b.sort_order, b.created_at
  loop
    select coalesce(
      (select price_amount from public.barber_service_prices where barber_id = v_barber_id and service_id = v_service.id),
      v_service.price_amount) into v_price;
    begin
      insert into public.appointments (
        shop_id, barber_id, service_id, client_name, client_phone, starts_at, ends_at, price_amount, created_by)
      values (
        v_profile.shop_id, v_barber_id, v_service.id, v_walk_in.client_name, v_walk_in.client_phone,
        v_start, v_start + make_interval(mins => v_service.duration_minutes), v_price, v_profile.id)
      returning id into v_id;
      update public.walk_ins set status = 'started', appointment_id = v_id, barber_id = v_barber_id
      where id = v_walk_in.id;
      return v_id;
    exception when exclusion_violation then
      -- This barber has a booking in that time: with no barber chosen, try the next one.
      if coalesce(p_barber_id, v_walk_in.barber_id) is not null then
        raise exception 'slot_taken' using errcode = '23P01';
      end if;
    end;
  end loop;
  raise exception 'slot_taken' using errcode = '23P01';
end;
$$;
revoke all on function public.start_walk_in(uuid, uuid) from public, anon;
grant execute on function public.start_walk_in(uuid, uuid) to authenticated;

-- ---------------------------------------------------------------- leave
/** The client left without being served: out of the queue. */
create function public.remove_walk_in(p_walk_in_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_profile public.profiles;
begin
  select * into v_profile from public.profiles where id = auth.uid();
  if v_profile.id is null or v_profile.role not in ('owner', 'barber') then
    raise exception 'staff only' using errcode = '42501';
  end if;
  update public.walk_ins set status = 'left'
  where id = p_walk_in_id and shop_id = v_profile.shop_id and status = 'waiting';
  if not found then
    raise exception 'not waiting' using errcode = '22023';
  end if;
end;
$$;
revoke all on function public.remove_walk_in(uuid) from public, anon;
grant execute on function public.remove_walk_in(uuid) to authenticated;
