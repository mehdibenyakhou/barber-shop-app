-- Phone numbers are confirmed: by the staff in the shop, or by an SMS code sent from
-- the shop's own Android phone. Anyone can sign up with someone else's number. Until it is
-- confirmed, the account sees nothing the shop knows about that number: no stamps and no
-- visits booked by the staff. Booking online works from the start.

alter table public.profiles
  add column phone_confirmed_at timestamptz,
  -- The staff member who confirmed it; null = SMS code.
  add column phone_confirmed_by uuid references public.profiles (id) on delete set null;
create index profiles_phone_confirmed_by_idx on public.profiles (phone_confirmed_by);
-- Readable by the app, never writable: see confirm_client_phone.
grant select (phone_confirmed_at) on public.profiles to authenticated;

/** May this account see what the shop knows about its phone number? */
create function private.phone_trusted(p_profile_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.profiles
    where id = p_profile_id and (phone is null or phone_confirmed_at is not null));
$$;
revoke all on function private.phone_trusted(uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------- what waits
-- Loyalty card and stamps (the policy on loyalty_movements uses this function too).
create or replace function private.own_client_id() returns uuid
language sql stable security definer set search_path = '' as $$
  select id from public.clients
  where profile_id = (select auth.uid()) and private.phone_trusted((select auth.uid()));
$$;

/** Visits the staff booked (client_name is only set on those) leave an unconfirmed account. */
create function private.unlink_staff_visits(p_profile_id uuid) returns void
language sql security definer set search_path = '' as $$
  update public.appointments set client_profile_id = null
  where client_profile_id = p_profile_id and client_name is not null;
$$;
revoke all on function private.unlink_staff_visits(uuid) from public, anon, authenticated;

-- Existing accounts: none was ever checked.
select private.unlink_staff_visits(id) from public.profiles where not private.phone_trusted(id);

-- ---------------------------------------------------------------- confirm
/** Marks the number as confirmed and gives the account the visits the staff booked for it. */
create function private.mark_phone_confirmed(p_profile_id uuid, p_by uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.profiles set phone_confirmed_at = now(), phone_confirmed_by = p_by
  where id = p_profile_id and phone is not null;
  if not found then
    raise exception 'no phone to confirm' using errcode = '22023';
  end if;
  update public.appointments a set client_profile_id = p_profile_id
  from public.clients c
  where c.profile_id = p_profile_id and a.client_id = c.id and a.client_profile_id is null;
end;
$$;
revoke all on function private.mark_phone_confirmed(uuid, uuid) from public, anon, authenticated;

/**
 * The staff confirm that a client account owns its phone number, or take that back after a
 * mistake. Errors: 42501 not staff of the shop; 22023 no account with a phone number.
 */
create function private.confirm_client_phone(p_client_id uuid, p_confirmed boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_client public.clients;
begin
  select * into v_client from public.clients where id = p_client_id for update;
  if v_client.id is null or not private.is_shop_staff(v_client.shop_id) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if p_confirmed then
    perform private.mark_phone_confirmed(v_client.profile_id, auth.uid());
  else
    update public.profiles set phone_confirmed_at = null, phone_confirmed_by = null where id = v_client.profile_id;
    perform private.unlink_staff_visits(v_client.profile_id);
  end if;
end;
$$;
revoke all on function private.confirm_client_phone(uuid, boolean) from public, anon;
grant execute on function private.confirm_client_phone(uuid, boolean) to authenticated, service_role;

create function public.confirm_client_phone(p_client_id uuid, p_confirmed boolean) returns void
language sql security invoker set search_path = '' as $$
  select private.confirm_client_phone(p_client_id, p_confirmed);
$$;
revoke all on function public.confirm_client_phone(uuid, boolean) from public, anon;
grant execute on function public.confirm_client_phone(uuid, boolean) to authenticated, service_role;

-- ---------------------------------------------------------------- SMS codes
-- One row per code asked for. The code itself is only in the SMS: here, a keyed hash made by our server.
create table private.phone_sms (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.profiles (id) on delete cascade,
  phone text not null,
  code_hash text not null check (code_hash ~ '^[0-9a-f]{64}$'),
  attempts integer not null default 0,
  created_at timestamptz not null default now()
);
create index phone_sms_profile_idx on private.phone_sms (profile_id, created_at desc);
create index phone_sms_created_idx on private.phone_sms (created_at);
-- Reached only through the functions below; no policy = no access.
alter table private.phone_sms enable row level security;
revoke all on private.phone_sms from public, anon, authenticated;

/**
 * Counts an SMS before it is sent. Returns {"phone"} or {"error"}: "wait" (one a minute),
 * "too_many" (3 a day for an account), "daily_limit", "nothing_to_confirm".
 * At most 20 in 24 hours for the whole app: they come out of the shop's own phone plan, and an
 * operator may block a SIM card that sends many.
 */
create function private.reserve_phone_sms(p_profile_id uuid, p_code_hash text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_phone text;
begin
  select phone into v_phone from public.profiles
  where id = p_profile_id and role = 'client' and phone is not null and phone_confirmed_at is null;
  if v_phone is null then
    return '{"error": "nothing_to_confirm"}';
  end if;
  -- One at a time: simultaneous requests must count each other.
  perform pg_advisory_xact_lock(hashtext('private.phone_sms'));
  if exists (select 1 from private.phone_sms where profile_id = p_profile_id and created_at > now() - interval '1 minute') then
    return '{"error": "wait"}';
  end if;
  if (select count(*) from private.phone_sms where profile_id = p_profile_id and created_at > now() - interval '1 day') >= 3 then
    return '{"error": "too_many"}';
  end if;
  if (select count(*) from private.phone_sms where created_at > now() - interval '1 day') >= 20 then
    return '{"error": "daily_limit"}';
  end if;
  insert into private.phone_sms (profile_id, phone, code_hash) values (p_profile_id, v_phone, p_code_hash);
  return jsonb_build_object('phone', v_phone);
end;
$$;

/**
 * Checks a code against the last SMS and confirms the number: "ok", "wrong_code" or "code_expired"
 * (10 minutes, or 5 tries). Only the number the SMS went to is confirmed.
 */
create function private.check_phone_sms(p_profile_id uuid, p_code_hash text) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_sms private.phone_sms;
begin
  update private.phone_sms set attempts = attempts + 1
  where id = (select id from private.phone_sms where profile_id = p_profile_id order by created_at desc limit 1)
    and attempts < 5 and created_at > now() - interval '10 minutes'
  returning * into v_sms;
  if v_sms.id is null or not exists (select 1 from public.profiles where id = p_profile_id and phone = v_sms.phone) then
    return 'code_expired';
  end if;
  if v_sms.code_hash <> p_code_hash then
    return 'wrong_code';
  end if;
  update private.phone_sms set attempts = 5 where id = v_sms.id; -- a code works once
  perform private.mark_phone_confirmed(p_profile_id, null);
  return 'ok';
end;
$$;

revoke all on function private.reserve_phone_sms(uuid, text), private.check_phone_sms(uuid, text) from public, anon, authenticated;
grant execute on function private.reserve_phone_sms(uuid, text), private.check_phone_sms(uuid, text) to service_role;

-- API wrappers for our server (secret key) only: a browser must never confirm itself.
create function public.reserve_phone_sms(p_profile_id uuid, p_code_hash text) returns jsonb
language sql security invoker set search_path = '' as $$ select private.reserve_phone_sms(p_profile_id, p_code_hash); $$;
create function public.check_phone_sms(p_profile_id uuid, p_code_hash text) returns text
language sql security invoker set search_path = '' as $$ select private.check_phone_sms(p_profile_id, p_code_hash); $$;
revoke all on function public.reserve_phone_sms(uuid, text), public.check_phone_sms(uuid, text) from public, anon, authenticated;
grant execute on function public.reserve_phone_sms(uuid, text), public.check_phone_sms(uuid, text) to service_role;

-- ---------------------------------------------------------------- booked by the staff
-- Same as before, except that the visit only joins a confirmed account.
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
    where p_client_phone is not null and phone = p_client_phone and shop_id = v_profile.shop_id and role = 'client'
      and private.phone_trusted(id);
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

create or replace function private.book_for_client(p_client_id uuid, p_service_id uuid, p_barber_id uuid, p_starts_at timestamptz)
returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_client public.clients;
  v_service public.services;
  v_id uuid;
begin
  select * into v_client from public.clients where id = p_client_id;
  if v_client.id is null
     or not (private.is_shop_owner(v_client.shop_id)
             or (private.is_shop_staff(v_client.shop_id) and private.is_own_barber(p_barber_id))) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if v_client.profile_id is null then
    raise exception 'client without account' using errcode = '42501';
  end if;
  select * into v_service from public.services where id = p_service_id and shop_id = v_client.shop_id and active;
  if v_service.id is null
     or not exists (select 1 from public.barbers where id = p_barber_id and shop_id = v_client.shop_id and active) then
    raise exception 'unknown service or barber' using errcode = '22023';
  end if;
  if p_starts_at < now() or not private.barber_can_take(p_barber_id, p_starts_at, v_service.duration_minutes) then
    raise exception 'slot_unavailable' using errcode = 'P0001';
  end if;
  insert into public.appointments (
    shop_id, barber_id, service_id, client_profile_id, client_id, client_name, client_phone,
    starts_at, ends_at, price_amount, created_by)
  values (
    v_client.shop_id, p_barber_id, v_service.id,
    case when private.phone_trusted(v_client.profile_id) then v_client.profile_id end, v_client.id, v_client.full_name, v_client.phone,
    p_starts_at, p_starts_at + make_interval(mins => v_service.duration_minutes),
    coalesce(
      (select price_amount from public.barber_service_prices where barber_id = p_barber_id and service_id = v_service.id),
      v_service.price_amount),
    auth.uid())
  returning id into v_id;
  return v_id;
exception when exclusion_violation then
  raise exception 'slot_taken' using errcode = '23P01';
end;
$$;

-- ---------------------------------------------------------------- absence reminders
-- "We have not seen you for a while" tells that this number is a client: same rule.
create or replace function private.absent_clients()
returns table (client_id uuid, full_name text, phone text, has_account boolean, last_visit_at timestamptz, stamps integer, last_reminder_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
declare
  v_shop public.shops;
begin
  if not private.is_staff() then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  select * into v_shop from public.shops where id = private.current_shop_id();
  return query
    select c.id, c.full_name, coalesce(c.phone, c.guest_phone), private.phone_trusted(c.profile_id), v.last_visit_at,
           (select coalesce(sum(m.delta), 0)::integer from public.loyalty_movements m where m.client_id = c.id),
           (select max(n.created_at) from public.notifications n where n.client_id = c.id)
    from public.clients c
    join lateral (
      select max(a.starts_at) as last_visit_at from public.appointments a
      where a.client_id = c.id and a.status = 'done' and a.starts_at <= now()
    ) v on v.last_visit_at < now() - make_interval(days => v_shop.absent_after_days)
    where c.shop_id = v_shop.id
      and not exists (
        select 1 from public.appointments a
        where a.client_id = c.id and a.status = 'booked' and a.starts_at > now())
    order by v.last_visit_at
    limit 200;
end;
$$;

create or replace function private.remind_absent_client(p_client_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_client public.clients;
  v_last_reminder timestamptz;
begin
  select * into v_client from public.clients where id = p_client_id for update;
  if v_client.id is null or not private.is_shop_staff(v_client.shop_id) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  select max(created_at) into v_last_reminder from public.notifications where client_id = v_client.id;
  if not private.phone_trusted(v_client.profile_id)
     or v_last_reminder > now() - interval '7 days'
     or not exists (select 1 from private.absent_clients() a where a.client_id = v_client.id) then
    raise exception 'cannot remind' using errcode = '22023';
  end if;
  insert into public.notifications (shop_id, recipient_id, kind, client_id, payload)
  select v_client.shop_id, v_client.profile_id, 'absent_client', v_client.id, jsonb_build_object('shop_name', s.name)
  from public.shops s where s.id = v_client.shop_id;
end;
$$;
