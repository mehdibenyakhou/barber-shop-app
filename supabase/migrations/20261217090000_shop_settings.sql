-- T18: shop settings edited by the owner.
-- name, currency, timezone, default_locale and cancel_cutoff_minutes already exist (T3) and are
-- already updatable by the owner (column grants + "owner updates own shop" policy).
-- This adds the reminder options and validates the timezone.

alter table public.shops
  add column reminder_day_before boolean not null default true,
  add column reminder_same_day boolean not null default true;

grant update (reminder_day_before, reminder_same_day) on public.shops to authenticated;

-- A timezone Postgres does not know would break every "at time zone" in the schedule and reminders.
create function private.validate_shop_timezone() returns trigger
language plpgsql set search_path = '' as $$
begin
  if not exists (select 1 from pg_catalog.pg_timezone_names where name = new.timezone) then
    raise exception 'unknown timezone %', new.timezone using errcode = '22023';
  end if;
  return new;
end;
$$;

create trigger shops_validate_timezone
  before insert or update of timezone on public.shops
  for each row execute function private.validate_shop_timezone();

-- Reminders follow the shop's options.
create or replace function public.run_reminders(p_now timestamptz default now()) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  v_count integer;
begin
  with due as (
    select a as appt,
           (a.starts_at at time zone sh.timezone)::date as visit_day,
           (p_now at time zone sh.timezone)::date as today,
           sh.reminder_day_before,
           sh.reminder_same_day
    from public.appointments a
    join public.shops sh on sh.id = a.shop_id
    where a.status = 'booked'
      and a.client_profile_id is not null
      and a.starts_at > p_now
      and a.starts_at < p_now + interval '2 days'
      and (sh.reminder_day_before or sh.reminder_same_day)
  ), inserted as (
    insert into public.notifications (shop_id, recipient_id, kind, appointment_id, payload)
    select (d.appt).shop_id, (d.appt).client_profile_id,
           case when d.visit_day = d.today then 'reminder_same_day'::public.notification_kind
                else 'reminder_day_before'::public.notification_kind end,
           (d.appt).id,
           private.appointment_payload(d.appt)
    from due d
    where (d.visit_day = d.today and d.reminder_same_day)
       or (d.visit_day = d.today + 1 and d.reminder_day_before)
    on conflict do nothing
    returning 1
  )
  select count(*) into v_count from inserted;
  return v_count;
end;
$$;
revoke all on function public.run_reminders(timestamptz) from public, anon, authenticated;
grant execute on function public.run_reminders(timestamptz) to service_role;
