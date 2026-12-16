-- T14: products and stock. The owner tracks products (gel, shampoo...): cost and sale
-- price, low-stock threshold and quantity. The quantity is never written directly: it
-- is the running sum of stock movements (restock, adjustment, and sales from T15),
-- kept by a trigger, and it can never go below zero.

create type public.stock_movement_reason as enum ('restock', 'adjustment', 'sale');

create table public.products (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references public.shops (id) on delete restrict,
  name text not null check (char_length(name) between 1 and 80),
  -- Money in minor units of the shop currency.
  cost_amount bigint not null default 0 check (cost_amount >= 0),
  price_amount bigint not null check (price_amount >= 0),
  low_stock_threshold integer not null default 0 check (low_stock_threshold between 0 and 100000),
  -- Sum of stock_movements.delta for this product (trigger below).
  quantity integer not null default 0 check (quantity >= 0),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, shop_id)
);
create index products_shop_id_idx on public.products (shop_id);

create trigger products_updated_at before update on public.products
  for each row execute function private.set_updated_at();

create table public.stock_movements (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null,
  product_id uuid not null,
  delta integer not null check (delta <> 0 and delta between -100000 and 100000),
  reason public.stock_movement_reason not null,
  note text check (note is null or char_length(note) <= 200),
  -- The visit a sale belongs to (T15).
  appointment_id uuid references public.appointments (id) on delete set null,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  foreign key (product_id, shop_id) references public.products (id, shop_id) on delete cascade,
  -- Sales take stock out, restocks bring it in; adjustments go either way.
  check (reason = 'adjustment' or (reason = 'sale' and delta < 0) or (reason = 'restock' and delta > 0))
);
create index stock_movements_product_idx on public.stock_movements (product_id, created_at desc);
create index stock_movements_appointment_idx on public.stock_movements (appointment_id) where appointment_id is not null;

/** Applies each movement to the product quantity; the quantity >= 0 check rejects overdrafts. */
create function private.apply_stock_movement() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.products set quantity = quantity + new.delta where id = new.product_id;
  return new;
end;
$$;
revoke all on function private.apply_stock_movement() from public;

create trigger stock_movements_apply after insert on public.stock_movements
  for each row execute function private.apply_stock_movement();

-- ---------------------------------------------------------------- privileges + RLS
alter table public.products enable row level security;
alter table public.stock_movements enable row level security;
revoke all on public.products, public.stock_movements from anon, authenticated;

-- Staff read products (barbers sell them at checkout, T15); only the owner edits them,
-- and never the quantity: that column moves only through stock movements.
grant select on public.products to authenticated;
grant insert (shop_id, name, cost_amount, price_amount, low_stock_threshold, active) on public.products to authenticated;
grant update (name, cost_amount, price_amount, low_stock_threshold, active) on public.products to authenticated;
-- Movements are read-only for clients of the API; they are written by adjust_stock (and T15).
grant select on public.stock_movements to authenticated;

create policy "staff read products" on public.products
  for select to authenticated
  using ((select private.is_shop_staff(shop_id)));
create policy "owner adds products" on public.products
  for insert to authenticated
  with check ((select private.is_shop_owner(shop_id)));
create policy "owner edits products" on public.products
  for update to authenticated
  using ((select private.is_shop_owner(shop_id)))
  with check ((select private.is_shop_owner(shop_id)));

create policy "owner reads stock movements" on public.stock_movements
  for select to authenticated
  using ((select private.is_shop_owner(shop_id)));

-- ---------------------------------------------------------------- adjust
/**
 * Owner only: records a restock (delta > 0) or a manual adjustment (either sign, e.g.
 * after counting the shelf). Returns the new quantity.
 * Errors: 42501 not the owner, 22023 unknown product or invalid delta/reason,
 * 23514 the stock would go below zero.
 */
create function public.adjust_stock(
  p_product_id uuid,
  p_delta integer,
  p_reason public.stock_movement_reason default 'adjustment',
  p_note text default null
) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  v_profile public.profiles;
  v_product public.products;
begin
  select * into v_profile from public.profiles where id = auth.uid();
  if v_profile.id is null or v_profile.role <> 'owner' then
    raise exception 'owner only' using errcode = '42501';
  end if;
  if p_reason = 'sale' or p_delta is null or p_delta = 0 then
    raise exception 'invalid movement' using errcode = '22023';
  end if;
  select * into v_product from public.products
  where id = p_product_id and shop_id = v_profile.shop_id
  for update;
  if v_product.id is null then
    raise exception 'unknown product' using errcode = '22023';
  end if;
  if v_product.quantity + p_delta < 0 then
    raise exception 'stock below zero' using errcode = '23514';
  end if;
  insert into public.stock_movements (shop_id, product_id, delta, reason, note, created_by)
  values (v_profile.shop_id, v_product.id, p_delta, p_reason, nullif(trim(p_note), ''), v_profile.id);
  return v_product.quantity + p_delta;
end;
$$;
revoke all on function public.adjust_stock(uuid, integer, public.stock_movement_reason, text) from public, anon;
grant execute on function public.adjust_stock(uuid, integer, public.stock_movement_reason, text) to authenticated;
