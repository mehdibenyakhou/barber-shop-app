-- The booking calendar shows taken times and days off differently: say which is which.
-- Still no client information: only the barber and the times.
-- Apply BEFORE deploying the code that goes with it (the version before ignores the new column).
drop function public.busy_intervals(uuid, timestamptz, timestamptz);
create function public.busy_intervals(p_shop_id uuid, p_from timestamptz, p_to timestamptz)
returns table (barber_id uuid, starts_at timestamptz, ends_at timestamptz, day_off boolean)
language sql stable security definer set search_path = '' as $$
  select a.barber_id, a.starts_at, a.ends_at, false
  from public.appointments a
  where a.shop_id = p_shop_id and a.status in ('booked', 'done')
    and a.starts_at < p_to and a.ends_at > p_from
  union all
  select t.barber_id, t.starts_at, t.ends_at, true
  from public.time_off t
  where t.shop_id = p_shop_id and t.starts_at < p_to and t.ends_at > p_from;
$$;
revoke all on function public.busy_intervals(uuid, timestamptz, timestamptz) from public;
grant execute on function public.busy_intervals(uuid, timestamptz, timestamptz) to anon, authenticated, service_role;
