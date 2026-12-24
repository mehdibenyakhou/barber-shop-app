-- Booking without an account: a name and a phone number, then a private link to cancel.
-- Only our server calls these functions (secret key): it checks for robots and counts visitors first.
-- Apply BEFORE deploying the app version that uses them, and after staff_tools and barber_limits.

-- ---------------------------------------------------------------- whose number it is
-- Nothing proves that a guest owns the number they type. So it is kept apart from `phone`, which
-- links a file to the account that signs up with it: an account never inherits the visits and
-- stamps of a guest by itself.
alter table public.clients
  add column guest_phone text check (guest_phone is null or guest_phone ~ '^\+[1-9][0-9]{7,14}$'),
  add constraint clients_guest_phone_key unique (shop_id, guest_phone);
create index clients_guest_phone_trgm_idx on public.clients using gin (guest_phone extensions.gin_trgm_ops);
grant select (guest_phone) on public.clients to authenticated;

-- As before, plus: the staff booking or serving that number without an account reuse the guest's file.
create or replace function private.ensure_client(p_shop_id uuid, p_profile_id uuid, p_name text, p_phone text)
returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid;
begin
  if p_profile_id is not null then
    select id into v_id from public.clients where profile_id = p_profile_id;
    if v_id is not null then
      return v_id;
    end if;
  end if;
  if p_phone is not null then
    select id into v_id from public.clients where shop_id = p_shop_id and phone = p_phone;
    if v_id is not null then
      if p_profile_id is not null then
        update public.clients set profile_id = p_profile_id where id = v_id and profile_id is null;
      end if;
      return v_id;
    end if;
    if p_profile_id is null then
      select id into v_id from public.clients where shop_id = p_shop_id and guest_phone = p_phone;
      if v_id is not null then
        return v_id;
      end if;
    end if;
  end if;
  insert into public.clients (shop_id, profile_id, full_name, phone)
  values (p_shop_id, p_profile_id, coalesce(nullif(trim(p_name), ''), coalesce(p_phone, '?')), p_phone)
  returning id into v_id;
  return v_id;
end;
$$;

-- ---------------------------------------------------------------- the private link
-- Only a hash of the key in the link is stored: reading this table opens no appointment.
create table private.guest_links (
  key_hash text primary key check (key_hash ~ '^[0-9a-f]{64}$'),
  appointment_id uuid not null unique references public.appointments (id) on delete cascade
);
alter table private.guest_links enable row level security;
revoke all on private.guest_links from public, anon, authenticated;

/** Books for a guest. One upcoming appointment per number, in the days the site shows. */
create function public.book_guest_appointment(
  p_shop_slug text, p_service_id uuid, p_barber_id uuid, p_starts_at timestamptz,
  p_name text, p_phone text, p_key_hash text
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_shop_id uuid;
  v_service public.services;
  v_client_id uuid;
  v_barber_id uuid;
  v_id uuid;
  v_taken boolean := false;
begin
  select id into v_shop_id from public.shops where slug = p_shop_slug;
  select * into v_service from public.services where id = p_service_id and shop_id = v_shop_id and active;
  if v_service.id is null or p_phone is null or nullif(trim(p_name), '') is null then
    raise exception 'invalid booking' using errcode = '22023';
  end if;
  if p_starts_at < now() or not private.within_booking_window(v_shop_id, p_starts_at) then
    raise exception 'slot_unavailable' using errcode = 'P0001';
  end if;

  -- Simultaneous requests for one number wait for each other here, so none slips past the limit.
  insert into public.clients (shop_id, full_name, guest_phone) values (v_shop_id, trim(p_name), p_phone)
  on conflict (shop_id, guest_phone) do update set guest_phone = excluded.guest_phone
  returning id into v_client_id;
  if exists (
    select 1 from public.appointments where client_id = v_client_id and status = 'booked' and starts_at > now()
  ) then
    raise exception 'too_many_bookings' using errcode = 'P0011';
  end if;
  -- As for clients with an account: booking and cancelling in a loop floods the staff with notices.
  if (select count(*) from public.appointments a join private.guest_links g on g.appointment_id = a.id
      where a.client_id = v_client_id and a.created_at > now() - interval '24 hours') >= 10 then
    raise exception 'too_many_changes' using errcode = 'P0012';
  end if;

  for v_barber_id in
    select b.id from public.barbers b
    where b.shop_id = v_shop_id and b.active and (p_barber_id is null or b.id = p_barber_id)
    order by b.sort_order, b.created_at
  loop
    continue when not private.barber_can_take(v_barber_id, p_starts_at, v_service.duration_minutes);
    begin
      insert into public.appointments (
        shop_id, barber_id, service_id, client_id, client_name, client_phone, starts_at, ends_at, price_amount)
      values (
        v_shop_id, v_barber_id, v_service.id, v_client_id, trim(p_name), p_phone,
        p_starts_at, p_starts_at + make_interval(mins => v_service.duration_minutes),
        coalesce(
          (select price_amount from public.barber_service_prices where barber_id = v_barber_id and service_id = v_service.id),
          v_service.price_amount))
      returning id into v_id;
      insert into private.guest_links (key_hash, appointment_id) values (p_key_hash, v_id);
      return v_id;
    exception when exclusion_violation then
      v_taken := true; -- meanwhile: try the next barber, if any
    end;
  end loop;
  if v_taken or p_barber_id is null then
    raise exception 'slot_taken' using errcode = '23P01';
  end if;
  raise exception 'slot_unavailable' using errcode = 'P0001';
end;
$$;

/** What the private link shows. */
create function public.guest_appointment(p_key_hash text)
returns table (
  starts_at timestamptz, status public.appointment_status, price_amount bigint, can_cancel boolean,
  service_name_fr text, service_name_ar text, service_name_en text, barber_name text,
  currency text, timezone text, cancel_cutoff_minutes integer
)
language sql stable security definer set search_path = '' as $$
  select a.starts_at, a.status, a.price_amount, a.status = 'booked' and private.before_cutoff(a),
         s.name_fr, s.name_ar, s.name_en, b.display_name, sh.currency, sh.timezone, sh.cancel_cutoff_minutes
  from private.guest_links g
  join public.appointments a on a.id = g.appointment_id
  join public.services s on s.id = a.service_id
  join public.barbers b on b.id = a.barber_id
  join public.shops sh on sh.id = a.shop_id
  where g.key_hash = p_key_hash;
$$;

/** Cancels from the private link, until the shop's cutoff. */
create function public.cancel_guest_appointment(p_key_hash text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_appt public.appointments;
begin
  select a.* into v_appt from public.appointments a
  join private.guest_links g on g.appointment_id = a.id
  where g.key_hash = p_key_hash
  for update of a;
  if v_appt.id is null then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if not private.before_cutoff(v_appt) then
    raise exception 'too_late' using errcode = 'P0010';
  end if;
  update public.appointments set status = 'cancelled' where id = v_appt.id and status = 'booked';
end;
$$;

revoke all on function
  public.book_guest_appointment(text, uuid, uuid, timestamptz, text, text, text),
  public.guest_appointment(text), public.cancel_guest_appointment(text)
  from public, anon, authenticated;
grant execute on function
  public.book_guest_appointment(text, uuid, uuid, timestamptz, text, text, text),
  public.guest_appointment(text), public.cancel_guest_appointment(text)
  to service_role;

-- ---------------------------------------------------------------- the staff find guests too
drop function public.search_clients(text, boolean);
create function public.search_clients(p_query text, p_with_account boolean default false)
returns table (id uuid, full_name text, phone text, guest_phone text, profile_id uuid)
language sql stable security invoker set search_path = '' as $$
  with q as (
    select trim(p_query) as text,
           regexp_replace(regexp_replace(p_query, '\D', '', 'g'), '^0+', '') as digits
  )
  select c.id, c.full_name, c.phone, c.guest_phone, c.profile_id from public.clients c, q
  where (select private.is_staff())
    and c.shop_id = (select private.current_shop_id())
    and (not p_with_account or c.profile_id is not null)
    and (
      (char_length(q.text) >= 2 and c.full_name ilike '%' || replace(replace(q.text, '%', ''), '_', '') || '%')
      or (char_length(q.digits) >= 3
          and (c.phone like '%' || q.digits || '%' or c.guest_phone like '%' || q.digits || '%'))
    )
  order by c.full_name
  limit 20;
$$;
revoke all on function public.search_clients(text, boolean) from public, anon;
grant execute on function public.search_clients(text, boolean) to authenticated;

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
    select c.id, c.full_name, coalesce(c.phone, c.guest_phone), c.profile_id is not null, v.last_visit_at,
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
