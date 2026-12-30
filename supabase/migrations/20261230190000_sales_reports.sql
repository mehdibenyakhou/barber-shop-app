-- Sales reports for the owner (F8). Totals are computed here, in one read: the API caps the
-- number of rows it returns, so adding them up in the app would silently miss some.
-- Apply BEFORE deploying the app version that uses them: nothing here breaks the older one.

-- ---------------------------------------------------------------- cost of what was sold
-- The purchase price changes over time: each sale keeps the one of its day, for the margin.
alter table public.payment_items
  add column unit_cost_amount bigint not null default 0 check (unit_cost_amount >= 0);
-- Older sales did not record it: today's purchase price is the closest we have.
update public.payment_items i set unit_cost_amount = p.cost_amount
from public.products p where p.id = i.product_id;

create function private.payment_item_cost() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  select cost_amount into new.unit_cost_amount from public.products where id = new.product_id;
  return new;
end;
$$;
revoke all on function private.payment_item_cost() from public;
create trigger payment_items_cost before insert on public.payment_items
  for each row execute function private.payment_item_cost();

-- ---------------------------------------------------------------- period
/** First and last instants of whole days of the owner's shop. Refuses anyone but an owner. */
create function private.report_period(p_from date, p_to date)
returns table (shop_id uuid, timezone text, starts_at timestamptz, ends_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  if p_from is null or p_to is null or p_to < p_from or p_to - p_from > 1100 then
    raise exception 'invalid period' using errcode = '22023';
  end if;
  return query
    select s.id, s.timezone,
           p_from::timestamp at time zone s.timezone,
           (p_to + 1)::timestamp at time zone s.timezone
    from public.profiles p join public.shops s on s.id = p.shop_id
    where p.id = (select auth.uid()) and p.role = 'owner';
  if not found then
    raise exception 'owner only' using errcode = '42501';
  end if;
end;
$$;
revoke all on function private.report_period(date, date) from public;

-- ---------------------------------------------------------------- totals
/**
 * Every total of the reports page, for the days p_from to p_to included (shop time zone).
 * Sales count on the day they were paid; visits (done, missed...) on the day of the appointment.
 * Revenue = services + products. Tips are always apart.
 */
create function private.sales_report(p_from date, p_to date) returns jsonb
language sql stable security definer set search_path = '' as $$
  with period as materialized (
    select * from private.report_period(p_from, p_to)
  ),
  pay as materialized (
    select p.id, p.barber_id, p.method, p.service_amount, p.products_amount, p.total_amount, p.tip_amount,
           p.created_at at time zone period.timezone as paid_at,
           a.service_id, a.client_id
    from period
    join public.payments p on p.shop_id = period.shop_id and p.created_at >= period.starts_at and p.created_at < period.ends_at
    join public.appointments a on a.id = p.appointment_id
  ),
  visit as materialized (
    select a.id, a.barber_id, a.status, a.client_id, a.price_amount, a.starts_at,
           exists (select 1 from public.payments p where p.appointment_id = a.id) as paid
    from period
    join public.appointments a on a.shop_id = period.shop_id and a.starts_at >= period.starts_at and a.starts_at < period.ends_at
  ),
  sold as materialized (
    select i.product_id, i.quantity, i.line_amount, i.quantity * i.unit_cost_amount as cost_amount
    from pay join public.payment_items i on i.payment_id = pay.id
  )
  select jsonb_build_object(
    'totals', (
      select jsonb_build_object(
        'visits', count(*), 'services', coalesce(sum(service_amount), 0), 'products', coalesce(sum(products_amount), 0),
        'revenue', coalesce(sum(total_amount), 0), 'tips', coalesce(sum(tip_amount), 0))
      from pay),
    'attendance', (
      select jsonb_build_object(
        'done', count(*) filter (where status = 'done'),
        'noShow', count(*) filter (where status = 'no_show'),
        'cancelled', count(*) filter (where status = 'cancelled'),
        'unpaid', count(*) filter (where status = 'done' and not paid),
        'unpaidAmount', coalesce(sum(price_amount) filter (where status = 'done' and not paid), 0))
      from visit),
    'days', (
      select coalesce(jsonb_agg(to_jsonb(d) order by d.day), '[]') from (
        select paid_at::date as day, count(*) as visits, sum(service_amount) as services, sum(products_amount) as products,
               sum(total_amount) as revenue, sum(tip_amount) as tips
        from pay group by 1) d),
    -- 1 = Monday ... 7 = Sunday, as in working_hours.
    'weekdays', (
      select coalesce(jsonb_agg(to_jsonb(d) order by d.weekday), '[]') from (
        select extract(isodow from paid_at)::integer as weekday, count(*) as visits, sum(total_amount) as revenue
        from pay group by 1) d),
    'hours', (
      select coalesce(jsonb_agg(to_jsonb(h) order by h.hour), '[]') from (
        select extract(hour from paid_at)::integer as hour, count(*) as visits, sum(total_amount) as revenue
        from pay group by 1) h),
    'methods', (
      select coalesce(jsonb_agg(to_jsonb(m) order by m.method), '[]') from (
        select method, count(*) as visits, sum(total_amount) as revenue, sum(tip_amount) as tips
        from pay group by 1) m),
    'barbers', (
      select coalesce(jsonb_agg(to_jsonb(r) order by r.revenue desc, r.name), '[]') from (
        select b.id, b.display_name as name, coalesce(s.visits, 0) as visits, coalesce(s.services, 0) as services,
               coalesce(s.products, 0) as products, coalesce(s.revenue, 0) as revenue, coalesce(s.tips, 0) as tips,
               coalesce(v.no_shows, 0) as "noShows"
        from period
        join public.barbers b on b.shop_id = period.shop_id
        left join (
          select barber_id, count(*) as visits, sum(service_amount) as services, sum(products_amount) as products,
                 sum(total_amount) as revenue, sum(tip_amount) as tips
          from pay group by 1) s on s.barber_id = b.id
        left join (
          select barber_id, count(*) filter (where status = 'no_show') as no_shows from visit group by 1) v on v.barber_id = b.id
        where b.active or s.visits > 0 or v.no_shows > 0) r),
    'services', (
      select coalesce(jsonb_agg(to_jsonb(r) order by r.revenue desc, r.visits desc, r.id), '[]') from (
        select s.id, s.name_fr, s.name_ar, s.name_en, count(*) as visits, sum(pay.service_amount) as revenue
        from pay join public.services s on s.id = pay.service_id
        group by s.id) r),
    'products', (
      select coalesce(jsonb_agg(to_jsonb(r) order by r.revenue desc, r.name), '[]') from (
        select p.id, p.name, sum(sold.quantity) as quantity, sum(sold.line_amount) as revenue, sum(sold.cost_amount) as cost
        from sold join public.products p on p.id = sold.product_id
        group by p.id) r),
    'clients', (
      select jsonb_build_object(
        'served', count(*),
        -- New: never paid a visit here before this period.
        'new', count(*) filter (where not exists (
          select 1 from public.appointments a join public.payments p on p.appointment_id = a.id
          where a.client_id = c.client_id and p.created_at < (select starts_at from period))))
      from (select distinct client_id from pay where client_id is not null) c),
    'topClients', (
      select coalesce(jsonb_agg(to_jsonb(r) order by r.revenue desc, r.name, r.id), '[]') from (
        select c.id, c.full_name as name, count(*) as visits, sum(pay.total_amount) as revenue
        from pay join public.clients c on c.id = pay.client_id
        group by c.id order by 4 desc, 2, 1 limit 10) r)
  );
$$;
revoke all on function private.sales_report(date, date) from public;
grant execute on function private.sales_report(date, date) to authenticated;

create function public.sales_report(p_from date, p_to date) returns jsonb
language sql stable security invoker set search_path = '' as $$
  select private.sales_report(p_from, p_to);
$$;
revoke all on function public.sales_report(date, date) from public, anon;
grant execute on function public.sales_report(date, date) to authenticated;

-- ---------------------------------------------------------------- the list of sales
/** One line per payment, oldest first, for the export. */
create function private.sales_list(p_from date, p_to date) returns jsonb
language sql stable security definer set search_path = '' as $$
  with period as materialized (
    select * from private.report_period(p_from, p_to)
  )
  select coalesce(jsonb_agg(to_jsonb(r) order by r.paid_at, r.id), '[]') from (
    select p.id, to_char(p.created_at at time zone period.timezone, 'YYYY-MM-DD HH24:MI') as paid_at,
           c.full_name as client, b.display_name as barber, s.name_fr, s.name_ar, s.name_en, p.method,
           p.service_amount as services, p.products_amount as products, p.total_amount as revenue, p.tip_amount as tips,
           (select string_agg(i.quantity || ' x ' || pr.name, ', ' order by pr.name)
            from public.payment_items i join public.products pr on pr.id = i.product_id where i.payment_id = p.id) as items
    from period
    join public.payments p on p.shop_id = period.shop_id and p.created_at >= period.starts_at and p.created_at < period.ends_at
    join public.appointments a on a.id = p.appointment_id
    join public.barbers b on b.id = p.barber_id
    join public.services s on s.id = a.service_id
    left join public.clients c on c.id = a.client_id) r;
$$;
revoke all on function private.sales_list(date, date) from public;
grant execute on function private.sales_list(date, date) to authenticated;

create function public.sales_list(p_from date, p_to date) returns jsonb
language sql stable security invoker set search_path = '' as $$
  select private.sales_list(p_from, p_to);
$$;
revoke all on function public.sales_list(date, date) from public, anon;
grant execute on function public.sales_list(date, date) to authenticated;
