-- Booking rules of the site, enforced by the database (full test of 2026-12-24, problem 5 and part
-- of 3). Before, a request sent without the site could book in 5 years or at 10:07:23, and book and
-- cancel in a loop.
-- Apply BEFORE deploying the code that goes with it: the pages read shops.booking_days_ahead.
-- The code that is live today keeps working with it.

-- ---------------------------------------------------------------- 1. how far ahead
-- Days a client can choose from, today included. The site shows the same number.
alter table public.shops add column booking_days_ahead integer not null default 14
  constraint shops_booking_days_ahead_check check (booking_days_ahead >= 1);

-- Times a client moved this visit. The staff's own moves do not count.
alter table public.appointments add column client_moves smallint not null default 0;

create function private.within_booking_window(p_shop_id uuid, p_start timestamptz) returns boolean
language sql stable security definer set search_path = '' as $$
  select (p_start at time zone s.timezone)::date < (now() at time zone s.timezone)::date + s.booking_days_ahead
  from public.shops s where s.id = p_shop_id;
$$;
revoke all on function private.within_booking_window(uuid, timestamptz) from public, anon, authenticated;

-- ---------------------------------------------------------------- 2. start times
-- As in src/features/booking/slots.ts: every 15 minutes from the start of a working period, so a
-- barber who opens at 09:10 takes 09:10, 09:25... Walk-ins start "now" and do not pass here.
create or replace function private.barber_can_take(p_barber_id uuid, p_start timestamptz, p_minutes integer) returns boolean
language sql stable security definer set search_path = '' as $$
  with ctx as (
    select b.id, s.timezone,
           extract(isodow from p_start at time zone s.timezone)::smallint as weekday,
           (extract(hour from p_start at time zone s.timezone) * 60
            + extract(minute from p_start at time zone s.timezone))::integer as start_minute
    from public.barbers b join public.shops s on s.id = b.shop_id
    where b.id = p_barber_id and b.active
  )
  select p_start = date_trunc('minute', p_start)
  and exists (
    select 1 from ctx join public.working_hours w on w.barber_id = ctx.id and w.weekday = ctx.weekday
    where ctx.start_minute >= w.start_minute and ctx.start_minute + p_minutes <= w.end_minute
      and (ctx.start_minute - w.start_minute) % 15 = 0
  )
  and not exists (
    select 1 from public.time_off t
    where t.barber_id = p_barber_id
      and t.starts_at < p_start + make_interval(mins => p_minutes) and t.ends_at > p_start
  );
$$;

-- ---------------------------------------------------------------- 3. repeated changes
-- A client moves one visit at most 5 times, and books at most 10 times in 24 hours.
-- Beyond that: too_many_changes (P0012). Cancelling is always possible until the cutoff.
CREATE OR REPLACE FUNCTION private.reschedule_appointment(p_appointment_id uuid, p_starts_at timestamp with time zone)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_uid uuid := auth.uid();
  v_appt public.appointments;
  v_minutes integer;
  v_is_staff boolean;
begin
  select * into v_appt from public.appointments where id = p_appointment_id for update;
  if v_appt.id is null then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  v_is_staff := private.is_shop_staff(v_appt.shop_id);
  if not (v_is_staff or coalesce(v_appt.client_profile_id = v_uid, false)) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if v_appt.status <> 'booked' then
    raise exception 'appointment is not active' using errcode = '22023';
  end if;
  if not v_is_staff and not private.before_cutoff(v_appt) then
    raise exception 'too_late' using errcode = 'P0010';
  end if;
  if not v_is_staff and v_appt.client_moves >= 5 then
    raise exception 'too_many_changes' using errcode = 'P0012';
  end if;

  v_minutes := (extract(epoch from v_appt.ends_at - v_appt.starts_at) / 60)::integer;
  if p_starts_at < now()
     or (not v_is_staff and not private.within_booking_window(v_appt.shop_id, p_starts_at))
     or not private.barber_can_take(v_appt.barber_id, p_starts_at, v_minutes) then
    raise exception 'slot_unavailable' using errcode = 'P0001';
  end if;

  begin
    update public.appointments
    set starts_at = p_starts_at, ends_at = p_starts_at + make_interval(mins => v_minutes),
        client_moves = client_moves + case when v_is_staff then 0 else 1 end
    where id = p_appointment_id;
  exception when exclusion_violation then
    raise exception 'slot_taken' using errcode = '23P01';
  end;
end;
$function$;

CREATE OR REPLACE FUNCTION private.book_appointment(p_service_id uuid, p_barber_id uuid, p_starts_at timestamp with time zone, p_client_name text DEFAULT NULL::text, p_client_phone text DEFAULT NULL::text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_uid uuid := auth.uid();
  v_profile public.profiles;
  v_service public.services;
  v_barber_id uuid;
  v_price bigint;
  v_id uuid;
  v_is_staff boolean;
  v_client_id uuid;
  v_client_file uuid;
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
  if not v_is_staff then
    -- The lock makes simultaneous requests of one account count each other's bookings.
    perform 1 from public.profiles where id = v_uid for update;
    if (select count(*) from public.appointments
        where client_profile_id = v_uid and status = 'booked' and starts_at > now()) >= 5 then
      raise exception 'too_many_bookings' using errcode = 'P0011';
    end if;
    -- Cancelled visits count too: booking and cancelling in a loop floods the staff with notices.
    if (select count(*) from public.appointments
        where created_by = v_uid and created_at > now() - interval '24 hours') >= 10 then
      raise exception 'too_many_changes' using errcode = 'P0012';
    end if;
    if not private.within_booking_window(v_profile.shop_id, p_starts_at) then
      raise exception 'slot_unavailable' using errcode = 'P0001';
    end if;
  end if;
  -- Client with an account: their own id. Booked by the staff: link the client's account
  -- when the phone number belongs to a client of this shop, so it shows in "My appointments".
  if v_is_staff then
    select id into v_client_id from public.profiles
    where p_client_phone is not null and phone = p_client_phone and shop_id = v_profile.shop_id and role = 'client';
  else
    v_client_id := v_uid;
  end if;
  -- Client file of the shop (created on first booking).
  if v_is_staff then
    v_client_file := private.ensure_client(v_profile.shop_id, v_client_id, p_client_name, p_client_phone);
  else
    v_client_file := private.ensure_client(v_profile.shop_id, v_uid, v_profile.full_name, v_profile.phone);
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
        shop_id, barber_id, service_id, client_profile_id, client_id, client_name, client_phone,
        starts_at, ends_at, price_amount, created_by)
      values (
        v_profile.shop_id, v_barber_id, v_service.id,
        v_client_id, v_client_file,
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
$function$;
