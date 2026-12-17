-- T16: in-app notifications and reminders. Nothing is sent outside the app (no email,
-- SMS or WhatsApp). Notifications are rows that the recipient reads in the app, live
-- through Supabase Realtime.
--   Barbers: new, cancelled and moved bookings (unless they did it themselves).
--   Owner: a product falls to its low-stock threshold.
--   Clients: a reminder the day before and on the day of each visit (pg_cron job).

create type public.notification_kind as enum (
  'booking_new', 'booking_cancelled', 'booking_moved', 'low_stock', 'reminder_day_before', 'reminder_same_day');

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references public.shops (id) on delete cascade,
  recipient_id uuid not null references public.profiles (id) on delete cascade,
  kind public.notification_kind not null,
  appointment_id uuid references public.appointments (id) on delete cascade,
  product_id uuid references public.products (id) on delete cascade,
  -- What the text needs, frozen when it happened: client name, service names, start time, product name.
  payload jsonb not null default '{}'::jsonb,
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create index notifications_recipient_idx on public.notifications (recipient_id, created_at desc);
create index notifications_unread_idx on public.notifications (recipient_id) where read_at is null;
-- One reminder of each kind per visit and client: the reminder job can run twice safely.
create unique index notifications_one_reminder_idx on public.notifications (appointment_id, recipient_id, kind)
  where kind in ('reminder_day_before', 'reminder_same_day');

alter table public.notifications enable row level security;
revoke all on public.notifications from anon, authenticated;
grant select on public.notifications to authenticated;
-- Recipients only mark them read.
grant update (read_at) on public.notifications to authenticated;

create policy "recipients read their notifications" on public.notifications
  for select to authenticated using (recipient_id = (select auth.uid()));
create policy "recipients mark their notifications read" on public.notifications
  for update to authenticated
  using (recipient_id = (select auth.uid()))
  with check (recipient_id = (select auth.uid()));

-- Live updates in the browser.
alter publication supabase_realtime add table public.notifications;

-- ---------------------------------------------------------------- booking events
/** Details of a visit for the notification text. */
create function private.appointment_payload(p_appt public.appointments) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'client_name', coalesce(p_appt.client_name, (select full_name from public.profiles where id = p_appt.client_profile_id), ''),
    'service_fr', s.name_fr, 'service_ar', s.name_ar, 'service_en', s.name_en,
    'barber_name', b.display_name,
    'starts_at', p_appt.starts_at)
  from public.services s, public.barbers b
  where s.id = p_appt.service_id and b.id = p_appt.barber_id;
$$;

create function private.notify_booking_change() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_barber_profile uuid;
  v_kind public.notification_kind;
  v_payload jsonb;
begin
  if tg_op = 'INSERT' then
    if new.status <> 'booked' then return new; end if; -- walk-ins started at once still count below
    v_kind := 'booking_new';
  elsif new.status = 'cancelled' and old.status <> 'cancelled' then
    v_kind := 'booking_cancelled';
  elsif new.starts_at <> old.starts_at and new.status = 'booked' then
    v_kind := 'booking_moved';
  else
    return new;
  end if;

  select profile_id into v_barber_profile from public.barbers where id = new.barber_id;
  -- No login for this barber, or the barber did it themselves: nothing to tell.
  if v_barber_profile is null or v_barber_profile = auth.uid() then
    return new;
  end if;

  v_payload := private.appointment_payload(new);
  if v_kind = 'booking_moved' then
    v_payload := v_payload || jsonb_build_object('previous_starts_at', old.starts_at);
  end if;
  insert into public.notifications (shop_id, recipient_id, kind, appointment_id, payload)
  values (new.shop_id, v_barber_profile, v_kind, new.id, v_payload);
  return new;
end;
$$;
revoke all on function private.notify_booking_change(), private.appointment_payload(public.appointments) from public;

create trigger appointments_notify after insert or update of status, starts_at on public.appointments
  for each row execute function private.notify_booking_change();

-- ---------------------------------------------------------------- low stock
create function private.notify_low_stock() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  -- Only when the quantity crosses the threshold downwards, so one alert per dip.
  if new.active and new.quantity <= new.low_stock_threshold and old.quantity > old.low_stock_threshold then
    insert into public.notifications (shop_id, recipient_id, kind, product_id, payload)
    select new.shop_id, p.id, 'low_stock', new.id,
           jsonb_build_object('product_name', new.name, 'quantity', new.quantity)
    from public.profiles p
    where p.shop_id = new.shop_id and p.role = 'owner';
  end if;
  return new;
end;
$$;
revoke all on function private.notify_low_stock() from public;

create trigger products_notify_low_stock after update of quantity on public.products
  for each row execute function private.notify_low_stock();

-- ---------------------------------------------------------------- reminders
/**
 * Creates the clients' reminders that are due at p_now (shop time zone):
 * the day before a visit, and on the day of the visit (until it starts).
 * Idempotent: running it twice never creates a second reminder. Returns how many it created.
 * Only for clients with an account (they read it in the app).
 */
create function public.run_reminders(p_now timestamptz default now()) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  v_count integer;
begin
  with due as (
    select a as appt,
           (a.starts_at at time zone sh.timezone)::date as visit_day,
           (p_now at time zone sh.timezone)::date as today
    from public.appointments a
    join public.shops sh on sh.id = a.shop_id
    where a.status = 'booked'
      and a.client_profile_id is not null
      and a.starts_at > p_now
      and a.starts_at < p_now + interval '2 days'
  ), inserted as (
    insert into public.notifications (shop_id, recipient_id, kind, appointment_id, payload)
    select (d.appt).shop_id, (d.appt).client_profile_id,
           case when d.visit_day = d.today then 'reminder_same_day'::public.notification_kind
                else 'reminder_day_before'::public.notification_kind end,
           (d.appt).id,
           private.appointment_payload(d.appt)
    from due d
    where d.visit_day = d.today or d.visit_day = d.today + 1
    on conflict do nothing
    returning 1
  )
  select count(*) into v_count from inserted;
  return v_count;
end;
$$;
revoke all on function public.run_reminders(timestamptz) from public, anon, authenticated;
grant execute on function public.run_reminders(timestamptz) to service_role;

-- Every 15 minutes (D6). pg_cron is free on Supabase.
create extension if not exists pg_cron with schema pg_catalog;
select cron.schedule('client-reminders', '*/15 * * * *', $$select public.run_reminders()$$);
