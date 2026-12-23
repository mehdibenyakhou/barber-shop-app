-- Security test of 2026-12-23: closes the gaps found. Error codes and signatures are
-- unchanged, except the new P0011 (too_many_bookings) of book_appointment.

-- ---------------------------------------------------------------- 1. visits booked by phone
-- A visit booked by the staff has no client account: "client_profile_id = v_uid" was then
-- null, "if not (null)" did not stop, and any signed-in user who knew the visit's id could
-- cancel or move it, even from another shop.
CREATE OR REPLACE FUNCTION private.cancel_appointment(p_appointment_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_uid uuid := auth.uid();
  v_appt public.appointments;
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
  if not v_is_staff and not private.before_cutoff(v_appt) then
    raise exception 'too_late' using errcode = 'P0010';
  end if;
  update public.appointments set status = 'cancelled'
  where id = p_appointment_id and status = 'booked';
end;
$function$;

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

  v_minutes := (extract(epoch from v_appt.ends_at - v_appt.starts_at) / 60)::integer;
  if p_starts_at < now() or not private.barber_can_take(v_appt.barber_id, p_starts_at, v_minutes) then
    raise exception 'slot_unavailable' using errcode = 'P0001';
  end if;

  begin
    update public.appointments
    set starts_at = p_starts_at, ends_at = p_starts_at + make_interval(mins => v_minutes)
    where id = p_appointment_id;
  exception when exclusion_violation then
    raise exception 'slot_taken' using errcode = '23P01';
  end;
end;
$function$;

-- ---------------------------------------------------------------- 2. limits on online booking
-- One account could fill the whole schedule. A client (not the staff) now holds at most
-- 5 upcoming visits.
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

-- ---------------------------------------------------------------- 3. deactivated barbers
-- Deactivating a barber only hid them from booking: their login still read and edited every
-- client file. The login now loses its staff role, and gets it back on reactivation.
create function private.sync_barber_access() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.profile_id is not null and not exists (
    select 1 from public.profiles where id = new.profile_id and shop_id = new.shop_id) then
    raise exception 'profile of another shop' using errcode = '42501';
  end if;
  if tg_op = 'UPDATE' and new.active is distinct from old.active then
    -- The owner's own role never changes here.
    update public.profiles
    set role = case when new.active then 'barber' else 'client' end::public.app_role
    where id = new.profile_id and role <> 'owner';
  end if;
  return new;
end;
$$;
revoke all on function private.sync_barber_access() from public, anon, authenticated;
create trigger barbers_sync_access before insert or update of active, profile_id, shop_id on public.barbers
  for each row execute function private.sync_barber_access();

update public.profiles p set role = 'client'
from public.barbers b
where b.profile_id = p.id and not b.active and p.role = 'barber';

create or replace function private.is_own_barber(p_barber_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.barbers where id = p_barber_id and active and profile_id = (select auth.uid()));
$$;

-- ---------------------------------------------------------------- 4. client files
-- Phone numbers are not verified at sign-up (no SMS yet), and signing up with a number links
-- the shop's existing file: whoever typed someone else's number read the name and e-mail the
-- staff had saved. Clients now only learn the id of their file, for the loyalty card.
drop policy "clients read their own file" on public.clients;

create function private.own_client_id() returns uuid
language sql stable security definer set search_path = '' as $$
  select id from public.clients where profile_id = (select auth.uid());
$$;
revoke all on function private.own_client_id() from public, anon;
grant execute on function private.own_client_id() to authenticated, service_role;

create function public.own_client_id() returns uuid
language sql stable security invoker set search_path = '' as $$
  select private.own_client_id();
$$;
revoke all on function public.own_client_id() from public, anon;
grant execute on function public.own_client_id() to authenticated, service_role;

drop policy "clients read their own stamps" on public.loyalty_movements;
create policy "clients read their own stamps" on public.loyalty_movements
  for select to authenticated using (client_id = (select private.own_client_id()));
