-- T10: clients cancel or move their own bookings, until the shop's cutoff.
-- The cutoff is enforced here, not only hidden in the interface.

-- True while a client may still change this appointment (shop cutoff, default 2 h before).
create function private.before_cutoff(p_appt public.appointments) returns boolean
language sql stable security definer set search_path = '' as $$
  select now() <= p_appt.starts_at - make_interval(mins => s.cancel_cutoff_minutes)
  from public.shops s where s.id = p_appt.shop_id;
$$;
revoke all on function private.before_cutoff(public.appointments) from public;

/**
 * Cancels an active appointment.
 * Client: own appointments, until the cutoff (too_late, P0010). Staff: any appointment of their shop.
 */
create or replace function public.cancel_appointment(p_appointment_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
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
  if not (v_appt.client_profile_id = v_uid or v_is_staff) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if not v_is_staff and not private.before_cutoff(v_appt) then
    raise exception 'too_late' using errcode = 'P0010';
  end if;
  update public.appointments set status = 'cancelled'
  where id = p_appointment_id and status = 'booked';
end;
$$;

/**
 * Moves an active appointment to another start time, same barber and service, same price.
 * Same rules as a new booking (working hours, days off, no double booking).
 * Errors: too_late (P0010), slot_unavailable (P0001), slot_taken (23P01), forbidden (42501), not active (22023).
 */
create function public.reschedule_appointment(p_appointment_id uuid, p_starts_at timestamptz) returns void
language plpgsql security definer set search_path = '' as $$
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
  if not (v_appt.client_profile_id = v_uid or v_is_staff) then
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
$$;
revoke all on function public.reschedule_appointment(uuid, timestamptz) from public, anon;
grant execute on function public.reschedule_appointment(uuid, timestamptz) to authenticated;
