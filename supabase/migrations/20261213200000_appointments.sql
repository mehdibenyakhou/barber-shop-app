-- T8: appointments with a database-level guarantee against double booking.

create type public.appointment_status as enum ('booked', 'done', 'cancelled', 'no_show');

create table public.appointments (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null,
  barber_id uuid not null,
  service_id uuid not null,
  -- Client with an account (online booking) ...
  client_profile_id uuid references public.profiles (id) on delete set null,
  -- ... or a client booked by phone by the staff (name + phone).
  client_name text check (client_name is null or char_length(client_name) between 1 and 120),
  client_phone text check (client_phone is null or client_phone ~ '^\+[1-9][0-9]{7,14}$'),
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  status public.appointment_status not null default 'booked',
  -- Price at booking time, integer minor units of the shop currency.
  price_amount bigint not null check (price_amount >= 0),
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (ends_at > starts_at),
  check (client_profile_id is not null or client_name is not null),
  foreign key (barber_id, shop_id) references public.barbers (id, shop_id) on delete restrict,
  foreign key (service_id, shop_id) references public.services (id, shop_id) on delete restrict,
  -- Two active appointments of the same barber can never overlap.
  constraint appointments_no_double_booking exclude using gist (
    barber_id with =,
    tstzrange(starts_at, ends_at) with &&
  ) where (status in ('booked', 'done'))
);

create index appointments_shop_starts_idx on public.appointments (shop_id, starts_at);
create index appointments_client_idx on public.appointments (client_profile_id, starts_at);
create index appointments_service_idx on public.appointments (service_id);
create index appointments_created_by_idx on public.appointments (created_by);

create trigger appointments_set_updated_at before update on public.appointments
  for each row execute function private.set_updated_at();

alter table public.appointments enable row level security;
revoke all on public.appointments from anon, authenticated;
-- Reads only; every change goes through the functions below, which validate the slot.
grant select on public.appointments to authenticated;

create function private.is_own_barber(p_barber_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.barbers where id = p_barber_id and profile_id = (select auth.uid()));
$$;
revoke all on function private.is_own_barber(uuid) from public;
grant execute on function private.is_own_barber(uuid) to authenticated;

create policy "clients read their appointments" on public.appointments
  for select to authenticated using (client_profile_id = (select auth.uid()));
create policy "barbers read their appointments" on public.appointments
  for select to authenticated using ((select private.is_own_barber(barber_id)));
create policy "owner reads all appointments of the shop" on public.appointments
  for select to authenticated using ((select private.is_shop_owner(shop_id)));

-- ---------------------------------------------------------------- busy times (no personal data)
-- Lets the booking page compute free slots without exposing who booked or why a barber is off.
create function public.busy_intervals(p_shop_id uuid, p_from timestamptz, p_to timestamptz)
returns table (barber_id uuid, starts_at timestamptz, ends_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select a.barber_id, a.starts_at, a.ends_at
  from public.appointments a
  where a.shop_id = p_shop_id and a.status in ('booked', 'done')
    and a.starts_at < p_to and a.ends_at > p_from
  union all
  select t.barber_id, t.starts_at, t.ends_at
  from public.time_off t
  where t.shop_id = p_shop_id and t.starts_at < p_to and t.ends_at > p_from;
$$;
revoke all on function public.busy_intervals(uuid, timestamptz, timestamptz) from public;
grant execute on function public.busy_intervals(uuid, timestamptz, timestamptz) to anon, authenticated;

-- ---------------------------------------------------------------- booking
-- True when [p_start, p_start + duration) fits in one working period of the barber,
-- in the shop's time zone, and does not touch a day off.
create function private.barber_can_take(p_barber_id uuid, p_start timestamptz, p_minutes integer)
returns boolean
language sql stable security definer set search_path = '' as $$
  with ctx as (
    select b.id, s.timezone,
           extract(isodow from p_start at time zone s.timezone)::smallint as weekday,
           (extract(hour from p_start at time zone s.timezone) * 60
            + extract(minute from p_start at time zone s.timezone))::integer as start_minute
    from public.barbers b join public.shops s on s.id = b.shop_id
    where b.id = p_barber_id and b.active
  )
  select exists (
    select 1 from ctx join public.working_hours w on w.barber_id = ctx.id and w.weekday = ctx.weekday
    where ctx.start_minute >= w.start_minute and ctx.start_minute + p_minutes <= w.end_minute
  )
  and not exists (
    select 1 from public.time_off t
    where t.barber_id = p_barber_id
      and t.starts_at < p_start + make_interval(mins => p_minutes) and t.ends_at > p_start
  );
$$;

/**
 * Books an appointment. p_barber_id null = any barber (first one free, in display order).
 * Clients book for themselves; staff can book for someone by name + phone.
 * Errors: slot_unavailable (P0001), slot_taken (23P01), invalid input (22023), forbidden (42501).
 */
create function public.book_appointment(
  p_service_id uuid,
  p_barber_id uuid,
  p_starts_at timestamptz,
  p_client_name text default null,
  p_client_phone text default null
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_profile public.profiles;
  v_service public.services;
  v_barber_id uuid;
  v_price bigint;
  v_id uuid;
  v_is_staff boolean;
begin
  if v_uid is null then
    raise exception 'sign in required' using errcode = '42501';
  end if;
  select * into v_profile from public.profiles where id = v_uid;
  select * into v_service from public.services where id = p_service_id and shop_id = v_profile.shop_id and active;
  if v_service.id is null then
    raise exception 'unknown service' using errcode = '22023';
  end if;
  if p_starts_at < now() then
    raise exception 'slot_unavailable' using errcode = 'P0001';
  end if;

  v_is_staff := v_profile.role in ('owner', 'barber');
  if not v_is_staff and (p_client_name is not null or p_client_phone is not null) then
    raise exception 'only staff book for someone else' using errcode = '42501';
  end if;
  if v_is_staff and p_client_name is null then
    raise exception 'client name required' using errcode = '22023';
  end if;

  -- Candidate barbers: the chosen one, or every active barber of the shop.
  for v_barber_id in
    select b.id from public.barbers b
    where b.shop_id = v_profile.shop_id and b.active and (p_barber_id is null or b.id = p_barber_id)
    order by b.sort_order, b.created_at
  loop
    continue when not private.barber_can_take(v_barber_id, p_starts_at, v_service.duration_minutes);
    select coalesce(
      (select price_amount from public.barber_service_prices where barber_id = v_barber_id and service_id = v_service.id),
      v_service.price_amount) into v_price;
    begin
      insert into public.appointments (
        shop_id, barber_id, service_id, client_profile_id, client_name, client_phone,
        starts_at, ends_at, price_amount, created_by)
      values (
        v_profile.shop_id, v_barber_id, v_service.id,
        case when v_is_staff then null else v_uid end,
        case when v_is_staff then p_client_name else null end,
        case when v_is_staff then p_client_phone else null end,
        p_starts_at, p_starts_at + make_interval(mins => v_service.duration_minutes), v_price, v_uid)
      returning id into v_id;
      return v_id;
    exception when exclusion_violation then
      -- Taken meanwhile: with "any barber", try the next one.
      if p_barber_id is not null then
        raise exception 'slot_taken' using errcode = '23P01';
      end if;
    end;
  end loop;

  if p_barber_id is null then
    raise exception 'slot_taken' using errcode = '23P01';
  end if;
  raise exception 'slot_unavailable' using errcode = 'P0001';
end;
$$;
revoke all on function public.book_appointment(uuid, uuid, timestamptz, text, text) from public, anon;
grant execute on function public.book_appointment(uuid, uuid, timestamptz, text, text) to authenticated;

/** Cancels an active appointment (client: own; staff: their shop). Cutoff rules come in T10. */
create function public.cancel_appointment(p_appointment_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_appt public.appointments;
begin
  select * into v_appt from public.appointments where id = p_appointment_id;
  if v_appt.id is null
     or not (v_appt.client_profile_id = v_uid or private.is_shop_staff(v_appt.shop_id)) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  update public.appointments set status = 'cancelled'
  where id = p_appointment_id and status = 'booked';
end;
$$;
revoke all on function public.cancel_appointment(uuid) from public, anon;
grant execute on function public.cancel_appointment(uuid) to authenticated;
