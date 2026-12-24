-- What barbers may no longer see or do (Mehdi, 2026-12-24).
-- They see their own appointments, and the name, phone, notes, visits and stamps of clients.
-- They mark their appointments, confirm them after a call, write notes and book for clients who
-- have an account. Everything else on the staff screens is for the owner.
-- Apply AFTER the app version that uses staff_tools is live: the older one reads what closes here.

-- ---------------------------------------------------------------- e-mail columns
-- Row Level Security works on whole rows, and owners and barbers share the database role
-- "authenticated". So nobody reads the e-mail columns directly: owners use client_emails(),
-- and people find their own address in their session.
-- A column added to these tables later needs its own grant to be readable by the app.
revoke select on public.clients, public.profiles from authenticated;
grant select (id, shop_id, profile_id, full_name, phone, created_at, updated_at) on public.clients to authenticated;
grant select (id, shop_id, role, full_name, phone, locale, created_at, updated_at) on public.profiles to authenticated;

-- ---------------------------------------------------------------- client files and queue
drop policy "staff create client files" on public.clients;
create policy "owner creates client files" on public.clients
  for insert to authenticated
  with check ((select private.is_shop_owner(shop_id)) and profile_id is null);
drop policy "staff edit client files" on public.clients;
create policy "owner edits client files" on public.clients
  for update to authenticated
  using ((select private.is_shop_owner(shop_id)))
  with check ((select private.is_shop_owner(shop_id)));

drop policy "staff read the queue of their shop" on public.walk_ins;
create policy "owner reads the queue" on public.walk_ins
  for select to authenticated using ((select private.is_shop_owner(shop_id)));

-- ---------------------------------------------------------------- history
-- Barbers keep every visit of the client; price_amount is null for them.
create or replace function private.client_history(p_client_id uuid)
returns table (
  appointment_id uuid, starts_at timestamptz, status public.appointment_status, price_amount bigint,
  barber_name text, service_name_fr text, service_name_ar text, service_name_en text
)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.clients c where c.id = p_client_id and private.is_shop_staff(c.shop_id)) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  return query
    select a.id, a.starts_at, a.status,
           case when private.is_shop_owner(a.shop_id) then a.price_amount end,
           b.display_name, s.name_fr, s.name_ar, s.name_en
    from public.appointments a
    join public.barbers b on b.id = a.barber_id
    join public.services s on s.id = a.service_id
    where a.client_id = p_client_id
    order by a.starts_at desc;
end;
$$;

-- ---------------------------------------------------------------- actions kept for the owner
-- The API only reaches these public functions; the checks of the private ones still apply after.
create function private.forbid_barbers() returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if private.current_app_role() = 'barber' then
    raise exception 'owner only' using errcode = '42501';
  end if;
end;
$$;
revoke all on function private.forbid_barbers() from public;
grant execute on function private.forbid_barbers() to authenticated, service_role;

create or replace function public.absent_clients()
returns table (client_id uuid, full_name text, phone text, has_account boolean, last_visit_at timestamptz, stamps integer, last_reminder_at timestamptz)
language sql stable security invoker set search_path = ''
as $$
  select private.forbid_barbers();
  select * from private.absent_clients();
$$;

create or replace function public.add_walk_in(p_service_id uuid, p_client_name text, p_client_phone text default null, p_barber_id uuid default null)
returns uuid
language sql security invoker set search_path = ''
as $$
  select private.forbid_barbers();
  select private.add_walk_in(p_service_id, p_client_name, p_client_phone, p_barber_id);
$$;

create or replace function public.book_appointment(p_service_id uuid, p_barber_id uuid, p_starts_at timestamptz, p_client_name text default null, p_client_phone text default null)
returns uuid
language sql security invoker set search_path = ''
as $$
  select private.forbid_barbers();
  select private.book_appointment(p_service_id, p_barber_id, p_starts_at, p_client_name, p_client_phone);
$$;

create or replace function public.cancel_appointment(p_appointment_id uuid)
returns void
language sql security invoker set search_path = ''
as $$
  select private.forbid_barbers();
  select private.cancel_appointment(p_appointment_id);
$$;

create or replace function public.checkout_visit(p_appointment_id uuid, p_method public.payment_method, p_service_amount bigint, p_tip_amount bigint default 0, p_items jsonb default '[]'::jsonb)
returns uuid
language sql security invoker set search_path = ''
as $$
  select private.forbid_barbers();
  select private.checkout_visit(p_appointment_id, p_method, p_service_amount, p_tip_amount, p_items);
$$;

create or replace function public.redeem_loyalty_reward(p_client_id uuid)
returns integer
language sql security invoker set search_path = ''
as $$
  select private.forbid_barbers();
  select private.redeem_loyalty_reward(p_client_id);
$$;

create or replace function public.remind_absent_client(p_client_id uuid)
returns void
language sql security invoker set search_path = ''
as $$
  select private.forbid_barbers();
  select private.remind_absent_client(p_client_id);
$$;

create or replace function public.remove_walk_in(p_walk_in_id uuid)
returns void
language sql security invoker set search_path = ''
as $$
  select private.forbid_barbers();
  select private.remove_walk_in(p_walk_in_id);
$$;

create or replace function public.reschedule_appointment(p_appointment_id uuid, p_starts_at timestamptz)
returns void
language sql security invoker set search_path = ''
as $$
  select private.forbid_barbers();
  select private.reschedule_appointment(p_appointment_id, p_starts_at);
$$;

create or replace function public.start_walk_in(p_walk_in_id uuid, p_barber_id uuid default null)
returns uuid
language sql security invoker set search_path = ''
as $$
  select private.forbid_barbers();
  select private.start_walk_in(p_walk_in_id, p_barber_id);
$$;
