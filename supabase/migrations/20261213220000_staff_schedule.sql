-- T11: staff book by phone for existing or new clients, and mark appointments done / no-show.

create or replace function public.book_appointment(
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
  v_client_id uuid;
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
  -- Client with an account: their own id. Booked by the staff: link the client's account
  -- when the phone number belongs to a client of this shop, so it shows in "My appointments".
  if v_is_staff then
    select id into v_client_id from public.profiles
    where p_client_phone is not null and phone = p_client_phone and shop_id = v_profile.shop_id and role = 'client';
  else
    v_client_id := v_uid;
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
        v_client_id,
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

/**
 * Marks an appointment done or no-show (or back to booked, to undo a mistake).
 * Barbers: their own appointments; owner: every appointment of the shop.
 */
create function public.set_appointment_status(p_appointment_id uuid, p_status public.appointment_status) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_appt public.appointments;
begin
  select * into v_appt from public.appointments where id = p_appointment_id for update;
  if v_appt.id is null
     or not (private.is_shop_owner(v_appt.shop_id) or private.is_own_barber(v_appt.barber_id)) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if p_status = 'cancelled' or v_appt.status = 'cancelled' then
    raise exception 'use cancel_appointment' using errcode = '22023';
  end if;
  begin
    update public.appointments set status = p_status where id = p_appointment_id;
  exception when exclusion_violation then
    -- Undoing a no-show whose time was given to someone else meanwhile.
    raise exception 'slot_taken' using errcode = '23P01';
  end;
end;
$$;
revoke all on function public.set_appointment_status(uuid, public.appointment_status) from public, anon;
grant execute on function public.set_appointment_status(uuid, public.appointment_status) to authenticated;
