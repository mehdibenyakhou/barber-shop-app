-- T15: checkout. At the end of a visit, staff record what the client paid: the service
-- amount, the method (cash, card on the shop's terminal, other), an optional tip and the
-- products sold. One function call = one transaction: payment + product lines + stock
-- decrease + visit marked done. If any part fails (e.g. not enough stock), nothing is saved.
-- Recording only: no card data is ever stored (no card number, expiry or code fields).

create type public.payment_method as enum ('cash', 'card', 'other');

create table public.payments (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references public.shops (id) on delete restrict,
  -- One checkout per visit.
  appointment_id uuid not null unique references public.appointments (id) on delete restrict,
  -- Copied from the visit, so a barber's revenue survives later changes.
  barber_id uuid not null,
  method public.payment_method not null,
  -- Money in minor units of the shop currency.
  service_amount bigint not null check (service_amount >= 0),
  products_amount bigint not null default 0 check (products_amount >= 0),
  -- Revenue = service + products. Tips go to the barber and are tracked apart.
  total_amount bigint generated always as (service_amount + products_amount) stored,
  tip_amount bigint not null default 0 check (tip_amount >= 0),
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  foreign key (barber_id, shop_id) references public.barbers (id, shop_id) on delete restrict
);
create index payments_shop_created_idx on public.payments (shop_id, created_at);
create index payments_barber_created_idx on public.payments (barber_id, created_at);

create table public.payment_items (
  id uuid primary key default gen_random_uuid(),
  payment_id uuid not null references public.payments (id) on delete cascade,
  shop_id uuid not null,
  product_id uuid not null,
  quantity integer not null check (quantity between 1 and 1000),
  -- Sale price at the time of the sale.
  unit_price_amount bigint not null check (unit_price_amount >= 0),
  line_amount bigint generated always as (quantity * unit_price_amount) stored,
  foreign key (product_id, shop_id) references public.products (id, shop_id) on delete restrict
);
create index payment_items_payment_idx on public.payment_items (payment_id);
create index payment_items_product_idx on public.payment_items (product_id);

-- ---------------------------------------------------------------- privileges + RLS
alter table public.payments enable row level security;
alter table public.payment_items enable row level security;
revoke all on public.payments, public.payment_items from anon, authenticated;
-- Reads only; payments are written by checkout_visit.
grant select on public.payments, public.payment_items to authenticated;

create policy "owner sees the shop's payments, a barber their own" on public.payments
  for select to authenticated
  using ((select private.is_shop_owner(shop_id)) or (select private.is_own_barber(barber_id)));
create policy "payment lines follow their payment" on public.payment_items
  for select to authenticated
  using (exists (select 1 from public.payments p where p.id = payment_id));

-- ---------------------------------------------------------------- checkout
/**
 * Records the payment of a visit and closes it.
 * p_items: [{"product_id": uuid, "quantity": int}, ...] (products sold; same product
 * may appear once). The owner or the visit's own barber may check out.
 * Errors (nothing is saved): 42501 not allowed; 22023 visit not open (cancelled,
 * no-show) or invalid amounts/items; 23505 already paid; 23514 not enough stock.
 */
create function public.checkout_visit(
  p_appointment_id uuid,
  p_method public.payment_method,
  p_service_amount bigint,
  p_tip_amount bigint default 0,
  p_items jsonb default '[]'::jsonb
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_appt public.appointments;
  v_payment_id uuid;
  v_item record;
  v_product public.products;
  v_products_amount bigint := 0;
begin
  select * into v_appt from public.appointments where id = p_appointment_id for update;
  if v_appt.id is null
     or not (private.is_shop_owner(v_appt.shop_id) or private.is_own_barber(v_appt.barber_id)) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if v_appt.status not in ('booked', 'done') then
    raise exception 'visit not open' using errcode = '22023';
  end if;
  if p_method is null or p_service_amount is null or p_service_amount < 0
     or coalesce(p_tip_amount, 0) < 0 or jsonb_typeof(coalesce(p_items, '[]'::jsonb)) <> 'array' then
    raise exception 'invalid amounts' using errcode = '22023';
  end if;

  insert into public.payments (shop_id, appointment_id, barber_id, method, service_amount, tip_amount, created_by)
  values (v_appt.shop_id, v_appt.id, v_appt.barber_id, p_method, p_service_amount, coalesce(p_tip_amount, 0), auth.uid())
  returning id into v_payment_id; -- unique(appointment_id): a second checkout raises 23505

  for v_item in
    select (e ->> 'product_id')::uuid as product_id, (e ->> 'quantity')::integer as quantity
    from jsonb_array_elements(coalesce(p_items, '[]'::jsonb)) e
  loop
    if v_item.product_id is null or v_item.quantity is null or v_item.quantity < 1 or v_item.quantity > 1000 then
      raise exception 'invalid item' using errcode = '22023';
    end if;
    select * into v_product from public.products
    where id = v_item.product_id and shop_id = v_appt.shop_id and active
    for update;
    if v_product.id is null then
      raise exception 'unknown product' using errcode = '22023';
    end if;
    if exists (select 1 from public.payment_items where payment_id = v_payment_id and product_id = v_product.id) then
      raise exception 'duplicate product' using errcode = '22023';
    end if;
    insert into public.payment_items (payment_id, shop_id, product_id, quantity, unit_price_amount)
    values (v_payment_id, v_appt.shop_id, v_product.id, v_item.quantity, v_product.price_amount);
    -- The stock trigger rejects the sale (23514) if the shelf would go below zero.
    insert into public.stock_movements (shop_id, product_id, delta, reason, appointment_id, created_by)
    values (v_appt.shop_id, v_product.id, -v_item.quantity, 'sale', v_appt.id, auth.uid());
    v_products_amount := v_products_amount + v_item.quantity * v_product.price_amount;
  end loop;

  update public.payments set products_amount = v_products_amount where id = v_payment_id;
  update public.appointments set status = 'done' where id = v_appt.id;
  return v_payment_id;
end;
$$;
revoke all on function public.checkout_visit(uuid, public.payment_method, bigint, bigint, jsonb) from public, anon;
grant execute on function public.checkout_visit(uuid, public.payment_method, bigint, bigint, jsonb) to authenticated;

-- ---------------------------------------------------------------- paid visits stay done
-- Same as T9, plus: a visit that was paid can't go back to booked or become a no-show.
create or replace function public.set_appointment_status(p_appointment_id uuid, p_status public.appointment_status) returns void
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
  if p_status <> 'done' and exists (select 1 from public.payments where appointment_id = v_appt.id) then
    raise exception 'visit already paid' using errcode = '22023';
  end if;
  begin
    update public.appointments set status = p_status where id = p_appointment_id;
  exception when exclusion_violation then
    -- Undoing a no-show whose time was given to someone else meanwhile.
    raise exception 'slot_taken' using errcode = '23P01';
  end;
end;
$$;
