-- What the staff screens need for the limits on barbers: owner-only e-mails, search among clients
-- with an account, booking for such a client, and appointments confirmed by a call.
-- Apply BEFORE deploying the app version that uses them: nothing here breaks the older one.
-- The next migration (barber_limits) closes what barbers may no longer do.

-- ---------------------------------------------------------------- e-mails, for the owner only
create function private.client_emails(p_client_ids uuid[])
returns table (client_id uuid, email text)
language sql stable security definer set search_path = '' as $$
  select c.id, c.email
  from public.clients c
  where c.id = any (p_client_ids)
    and c.email is not null
    and (select private.is_shop_owner(c.shop_id));
$$;
revoke all on function private.client_emails(uuid[]) from public;
grant execute on function private.client_emails(uuid[]) to authenticated, service_role;

create function public.client_emails(p_client_ids uuid[])
returns table (client_id uuid, email text)
language sql stable security invoker set search_path = '' as $$
  select * from private.client_emails(p_client_ids);
$$;
revoke all on function public.client_emails(uuid[]) from public, anon;
grant execute on function public.client_emails(uuid[]) to authenticated, service_role;

-- ---------------------------------------------------------------- search
-- Same search as before, without the e-mail; it can be limited to clients with an account.
drop function public.search_clients(text);
create function public.search_clients(p_query text, p_with_account boolean default false)
returns table (id uuid, full_name text, phone text, profile_id uuid)
language sql stable security invoker set search_path = '' as $$
  with q as (
    select trim(p_query) as text,
           regexp_replace(regexp_replace(p_query, '\D', '', 'g'), '^0+', '') as digits
  )
  select c.id, c.full_name, c.phone, c.profile_id from public.clients c, q
  where (select private.is_staff())
    and c.shop_id = (select private.current_shop_id())
    and (not p_with_account or c.profile_id is not null)
    and (
      (char_length(q.text) >= 2 and c.full_name ilike '%' || replace(replace(q.text, '%', ''), '_', '') || '%')
      or (char_length(q.digits) >= 3 and c.phone like '%' || q.digits || '%')
    )
  order by c.full_name
  limit 20;
$$;
revoke all on function public.search_clients(text, boolean) from public, anon;
grant execute on function public.search_clients(text, boolean) to authenticated;

-- ---------------------------------------------------------------- appointments confirmed by a call
alter table public.appointments
  add column confirmed_at timestamptz,
  add column confirmed_by uuid references public.profiles (id) on delete set null;
create index appointments_confirmed_by_idx on public.appointments (confirmed_by);

-- Booked by the staff = already agreed with the client. Moved by the client = to confirm again.
create function private.appointment_confirmation() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    if exists (select 1 from public.profiles where id = new.created_by and role in ('owner', 'barber')) then
      new.confirmed_at := now();
      new.confirmed_by := new.created_by;
    end if;
  elsif new.starts_at <> old.starts_at and not private.is_staff() then
    new.confirmed_at := null;
    new.confirmed_by := null;
  end if;
  return new;
end;
$$;
revoke all on function private.appointment_confirmation() from public;
create trigger appointments_confirmation before insert or update of starts_at on public.appointments
  for each row execute function private.appointment_confirmation();

update public.appointments a set confirmed_at = a.created_at, confirmed_by = a.created_by
from public.profiles p
where p.id = a.created_by and p.role in ('owner', 'barber');

/** After calling the client (or to undo a wrong tap): the owner, or the barber of the appointment. */
create function private.confirm_appointment(p_appointment_id uuid, p_confirmed boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_appt public.appointments;
begin
  select * into v_appt from public.appointments where id = p_appointment_id for update;
  if v_appt.id is null
     or not (private.is_shop_owner(v_appt.shop_id) or private.is_own_barber(v_appt.barber_id)) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if v_appt.status <> 'booked' then
    raise exception 'appointment is not active' using errcode = '22023';
  end if;
  update public.appointments
  set confirmed_at = case when p_confirmed then now() end,
      confirmed_by = case when p_confirmed then auth.uid() end
  where id = v_appt.id;
end;
$$;
revoke all on function private.confirm_appointment(uuid, boolean) from public;
grant execute on function private.confirm_appointment(uuid, boolean) to authenticated, service_role;

create function public.confirm_appointment(p_appointment_id uuid, p_confirmed boolean) returns void
language sql security invoker set search_path = '' as $$
  select private.confirm_appointment(p_appointment_id, p_confirmed);
$$;
revoke all on function public.confirm_appointment(uuid, boolean) from public, anon;
grant execute on function public.confirm_appointment(uuid, boolean) to authenticated, service_role;

-- ---------------------------------------------------------------- booking for a client with an account
/** The staff pick an existing client who has an account. A barber books in their own column only. */
create function private.book_for_client(p_client_id uuid, p_service_id uuid, p_barber_id uuid, p_starts_at timestamptz)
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
    v_client.shop_id, p_barber_id, v_service.id, v_client.profile_id, v_client.id, v_client.full_name, v_client.phone,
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
revoke all on function private.book_for_client(uuid, uuid, uuid, timestamptz) from public;
grant execute on function private.book_for_client(uuid, uuid, uuid, timestamptz) to authenticated, service_role;

create function public.book_for_client(p_client_id uuid, p_service_id uuid, p_barber_id uuid, p_starts_at timestamptz)
returns uuid
language sql security invoker set search_path = '' as $$
  select private.book_for_client(p_client_id, p_service_id, p_barber_id, p_starts_at);
$$;
revoke all on function public.book_for_client(uuid, uuid, uuid, timestamptz) from public, anon;
grant execute on function public.book_for_client(uuid, uuid, uuid, timestamptz) to authenticated, service_role;
