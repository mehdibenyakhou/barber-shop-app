-- Loyalty card: one stamp per paid visit, a reward chosen by the owner, and the list of
-- clients who stopped coming, with an in-app reminder.
-- Off until the owner turns it on: the reward is a promise made to clients.

alter table public.shops
  add column loyalty_enabled boolean not null default false,
  add column loyalty_stamps_required integer not null default 10 check (loyalty_stamps_required between 2 and 20),
  -- What a full card gives. Empty = the default text of the app ("a free haircut").
  add column loyalty_reward_fr text check (char_length(loyalty_reward_fr) between 1 and 80),
  add column loyalty_reward_ar text check (char_length(loyalty_reward_ar) between 1 and 80),
  add column loyalty_reward_en text check (char_length(loyalty_reward_en) between 1 and 80),
  -- A client is "absent" after this many days without a visit.
  add column absent_after_days integer not null default 30 check (absent_after_days between 7 and 365);

grant update (loyalty_enabled, loyalty_stamps_required, loyalty_reward_fr, loyalty_reward_ar, loyalty_reward_en, absent_after_days)
  on public.shops to authenticated;

-- ---------------------------------------------------------------- stamps ledger
create type public.loyalty_reason as enum ('visit', 'reward');

-- Same idea as stock_movements: the balance of a card is the sum of its movements.
create table public.loyalty_movements (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null,
  client_id uuid not null,
  delta integer not null,
  reason public.loyalty_reason not null,
  -- The paid visit that earned the stamp; one stamp per visit.
  appointment_id uuid unique references public.appointments (id) on delete restrict,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  foreign key (client_id, shop_id) references public.clients (id, shop_id) on delete cascade,
  constraint loyalty_movements_shape check (
    (reason = 'visit' and delta = 1 and appointment_id is not null)
    or (reason = 'reward' and delta < 0 and appointment_id is null))
);
create index loyalty_movements_client_idx on public.loyalty_movements (client_id, created_at desc);
create index loyalty_movements_created_by_idx on public.loyalty_movements (created_by);

alter table public.loyalty_movements enable row level security;
revoke all on public.loyalty_movements from anon, authenticated;
-- Reads only: stamps come from payments, rewards from redeem_loyalty_reward.
grant select on public.loyalty_movements to authenticated;

create policy "staff read stamps of their shop" on public.loyalty_movements
  for select to authenticated using ((select private.is_shop_staff(shop_id)));
create policy "clients read their own stamps" on public.loyalty_movements
  for select to authenticated
  using (client_id in (select id from public.clients where profile_id = (select auth.uid())));

/** Stamps on a card. Row Level Security applies: someone else's card counts as 0. */
create function public.loyalty_balance(p_client_id uuid) returns integer
language sql stable security invoker set search_path = '' as $$
  select coalesce(sum(delta), 0)::integer from public.loyalty_movements where client_id = p_client_id;
$$;
revoke all on function public.loyalty_balance(uuid) from public, anon;
grant execute on function public.loyalty_balance(uuid) to authenticated, service_role;

-- ---------------------------------------------------------------- one stamp per paid visit
create function private.stamp_paid_visit() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  -- A free service (the reward itself) earns no stamp.
  if new.service_amount > 0 then
    insert into public.loyalty_movements (shop_id, client_id, delta, reason, appointment_id, created_by)
    select a.shop_id, a.client_id, 1, 'visit', a.id, new.created_by
    from public.appointments a
    join public.shops s on s.id = a.shop_id
    where a.id = new.appointment_id and s.loyalty_enabled
    on conflict (appointment_id) do nothing;
  end if;
  return new;
end;
$$;
revoke all on function private.stamp_paid_visit() from public, anon, authenticated;

create trigger payments_loyalty_stamp after insert on public.payments
  for each row execute function private.stamp_paid_visit();

-- ---------------------------------------------------------------- give the reward
/**
 * Gives the reward of a full card and takes its stamps; extra stamps stay on the card.
 * Returns the stamps left. Errors: 42501 not staff of the shop; 22023 card not full or
 * loyalty turned off.
 */
create function private.redeem_loyalty_reward(p_client_id uuid) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  v_client public.clients;
  v_shop public.shops;
  v_balance integer;
begin
  -- The lock makes two staff members redeeming at once wait for each other.
  select * into v_client from public.clients where id = p_client_id for update;
  if v_client.id is null or not private.is_shop_staff(v_client.shop_id) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  select * into v_shop from public.shops where id = v_client.shop_id;
  select coalesce(sum(delta), 0) into v_balance from public.loyalty_movements where client_id = v_client.id;
  if not v_shop.loyalty_enabled or v_balance < v_shop.loyalty_stamps_required then
    raise exception 'card not full' using errcode = '22023';
  end if;
  insert into public.loyalty_movements (shop_id, client_id, delta, reason, created_by)
  values (v_client.shop_id, v_client.id, -v_shop.loyalty_stamps_required, 'reward', auth.uid());
  return v_balance - v_shop.loyalty_stamps_required;
end;
$$;
revoke all on function private.redeem_loyalty_reward(uuid) from public, anon;
grant execute on function private.redeem_loyalty_reward(uuid) to authenticated, service_role;

create function public.redeem_loyalty_reward(p_client_id uuid) returns integer
language sql security invoker set search_path = '' as $$
  select private.redeem_loyalty_reward(p_client_id);
$$;
revoke all on function public.redeem_loyalty_reward(uuid) from public, anon;
grant execute on function public.redeem_loyalty_reward(uuid) to authenticated, service_role;

-- ---------------------------------------------------------------- clients who stopped coming
alter type public.notification_kind add value 'absent_client';

alter table public.notifications
  add column client_id uuid references public.clients (id) on delete cascade;
create index notifications_client_idx on public.notifications (client_id, created_at desc) where client_id is not null;

/**
 * Clients of the caller's shop whose last finished visit is older than the shop's delay and
 * who have nothing booked, longest absence first. For any staff member: a barber also sees
 * clients of the other barbers, as in client_history.
 */
create function private.absent_clients()
returns table (
  client_id uuid, full_name text, phone text, has_account boolean,
  last_visit_at timestamptz, stamps integer, last_reminder_at timestamptz
)
language plpgsql stable security definer set search_path = '' as $$
declare
  v_shop public.shops;
begin
  if not private.is_staff() then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  select * into v_shop from public.shops where id = private.current_shop_id();
  return query
    select c.id, c.full_name, c.phone, c.profile_id is not null, v.last_visit_at,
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
revoke all on function private.absent_clients() from public, anon;
grant execute on function private.absent_clients() to authenticated, service_role;

create function public.absent_clients()
returns table (
  client_id uuid, full_name text, phone text, has_account boolean,
  last_visit_at timestamptz, stamps integer, last_reminder_at timestamptz
)
language sql stable security invoker set search_path = '' as $$
  select * from private.absent_clients();
$$;
revoke all on function public.absent_clients() from public, anon;
grant execute on function public.absent_clients() to authenticated, service_role;

/**
 * In-app reminder to one absent client (bell and banner). Nothing leaves the app.
 * Errors: 42501 not staff of the shop; 22023 no account, not absent, or already
 * reminded in the last 7 days.
 */
create function private.remind_absent_client(p_client_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_client public.clients;
  v_last_reminder timestamptz;
begin
  select * into v_client from public.clients where id = p_client_id for update;
  if v_client.id is null or not private.is_shop_staff(v_client.shop_id) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  select max(created_at) into v_last_reminder from public.notifications where client_id = v_client.id;
  if v_client.profile_id is null
     or v_last_reminder > now() - interval '7 days'
     or not exists (select 1 from private.absent_clients() a where a.client_id = v_client.id) then
    raise exception 'cannot remind' using errcode = '22023';
  end if;
  insert into public.notifications (shop_id, recipient_id, kind, client_id, payload)
  select v_client.shop_id, v_client.profile_id, 'absent_client', v_client.id, jsonb_build_object('shop_name', s.name)
  from public.shops s where s.id = v_client.shop_id;
end;
$$;
revoke all on function private.remind_absent_client(uuid) from public, anon;
grant execute on function private.remind_absent_client(uuid) to authenticated, service_role;

create function public.remind_absent_client(p_client_id uuid) returns void
language sql security invoker set search_path = '' as $$
  select private.remind_absent_client(p_client_id);
$$;
revoke all on function public.remind_absent_client(uuid) from public, anon;
grant execute on function public.remind_absent_client(uuid) to authenticated, service_role;
