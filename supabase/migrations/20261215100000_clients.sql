-- T12: client files (one per person and shop), staff notes, fast search, history.

create extension if not exists pg_trgm with schema extensions;

create table public.clients (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references public.shops (id) on delete restrict,
  -- Set when the client has an account (online booking).
  profile_id uuid unique references public.profiles (id) on delete set null,
  full_name text not null check (char_length(full_name) between 1 and 120),
  phone text check (phone is null or phone ~ '^\+[1-9][0-9]{7,14}$'),
  email text check (email is null or position('@' in email) > 1),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (shop_id, phone),
  unique (id, shop_id)
);
create index clients_shop_idx on public.clients (shop_id, full_name);
create index clients_name_trgm_idx on public.clients using gin (full_name extensions.gin_trgm_ops);
create index clients_phone_trgm_idx on public.clients using gin (phone extensions.gin_trgm_ops);
create trigger clients_set_updated_at before update on public.clients
  for each row execute function private.set_updated_at();

-- Notes written by the staff. Clients never see them.
create table public.client_notes (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null,
  client_id uuid not null,
  author_id uuid references public.profiles (id) on delete set null,
  body text not null check (char_length(body) between 1 and 2000),
  created_at timestamptz not null default now(),
  foreign key (client_id, shop_id) references public.clients (id, shop_id) on delete cascade
);
create index client_notes_client_idx on public.client_notes (client_id, created_at desc);
create index client_notes_author_idx on public.client_notes (author_id);

alter table public.appointments add column client_id uuid;
alter table public.appointments
  add constraint appointments_client_fkey foreign key (client_id, shop_id) references public.clients (id, shop_id) on delete restrict;
create index appointments_client_file_idx on public.appointments (client_id, starts_at);

-- ---------------------------------------------------------------- access rules
alter table public.clients enable row level security;
alter table public.client_notes enable row level security;
revoke all on public.clients, public.client_notes from anon, authenticated;
grant select, insert on public.clients to authenticated;
grant update (full_name, phone, email) on public.clients to authenticated;
grant select, insert, delete on public.client_notes to authenticated;

create policy "staff read client files" on public.clients
  for select to authenticated using ((select private.is_shop_staff(shop_id)));
create policy "clients read their own file" on public.clients
  for select to authenticated using (profile_id = (select auth.uid()));
create policy "staff create client files" on public.clients
  for insert to authenticated with check ((select private.is_shop_staff(shop_id)) and profile_id is null);
create policy "staff edit client files" on public.clients
  for update to authenticated using ((select private.is_shop_staff(shop_id))) with check ((select private.is_shop_staff(shop_id)));

create policy "staff read notes" on public.client_notes
  for select to authenticated using ((select private.is_shop_staff(shop_id)));
create policy "staff write notes" on public.client_notes
  for insert to authenticated
  with check ((select private.is_shop_staff(shop_id)) and author_id = (select auth.uid()));
create policy "authors and owner delete notes" on public.client_notes
  for delete to authenticated
  using (author_id = (select auth.uid()) or (select private.is_shop_owner(shop_id)));

-- ---------------------------------------------------------------- one file per person
/**
 * Client file for an account and/or a phone number, created when missing.
 * An account is matched first, then the phone; a file found by phone gets linked to the account.
 */
create function private.ensure_client(p_shop_id uuid, p_profile_id uuid, p_name text, p_phone text)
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
  end if;
  insert into public.clients (shop_id, profile_id, full_name, phone)
  values (p_shop_id, p_profile_id, coalesce(nullif(trim(p_name), ''), coalesce(p_phone, '?')), p_phone)
  returning id into v_id;
  return v_id;
end;
$$;
revoke all on function private.ensure_client(uuid, uuid, text, text) from public;

-- New client accounts get their file right away, so the staff can find them.
create function private.client_file_for_profile() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.role = 'client' then
    perform private.ensure_client(new.shop_id, new.id, new.full_name, new.phone);
  end if;
  return new;
end;
$$;
create trigger profiles_client_file after insert on public.profiles
  for each row execute function private.client_file_for_profile();

-- Existing data: a file for every client account and every appointment.
do $$
declare
  r record;
begin
  for r in select id, shop_id, full_name, phone from public.profiles where role = 'client' loop
    perform private.ensure_client(r.shop_id, r.id, r.full_name, r.phone);
  end loop;
  for r in
    select a.id, a.shop_id, a.client_profile_id, coalesce(p.full_name, a.client_name) as name, coalesce(p.phone, a.client_phone) as phone
    from public.appointments a left join public.profiles p on p.id = a.client_profile_id
    where a.client_id is null
  loop
    update public.appointments
    set client_id = private.ensure_client(r.shop_id, r.client_profile_id, r.name, r.phone)
    where id = r.id;
  end loop;
end;
$$;
alter table public.appointments alter column client_id set not null;

-- Any appointment written without a file (imports, admin tools) still gets one.
create function private.appointment_client_file() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_name text;
  v_phone text;
begin
  if new.client_id is null then
    select p.full_name, p.phone into v_name, v_phone from public.profiles p where p.id = new.client_profile_id;
    new.client_id := private.ensure_client(
      new.shop_id, new.client_profile_id, coalesce(v_name, new.client_name), coalesce(v_phone, new.client_phone));
  end if;
  return new;
end;
$$;
create trigger appointments_client_file before insert on public.appointments
  for each row execute function private.appointment_client_file();

-- ---------------------------------------------------------------- booking attaches the file
create or replace function public.book_appointment(
  p_service_id uuid,
  p_barber_id uuid,
  p_starts_at timestamptz,
  p_client_name text default null,
  p_client_phone text default null
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_profile public.profiles;
  v_service public.services;
  v_barber_id uuid;
  v_price bigint;
  v_id uuid;
  v_is_staff boolean;
  v_client_id uuid;
  v_client_file uuid;
begin
  if v_uid is null then
    raise exception 'sign in required' using errcode = '42501';
  end if;
  select * into v_profile from public.profiles where id = v_uid;
  select * into v_service from public.services where id = p_service_id and shop_id = v_profile.shop_id and active;
  if v_service.id is null then
    raise exception 'unknown service' using errcode = '22023';
  end if;
  if p_starts_at < now() then
    raise exception 'slot_unavailable' using errcode = 'P0001';
  end if;

  v_is_staff := v_profile.role in ('owner', 'barber');
  if not v_is_staff and (p_client_name is not null or p_client_phone is not null) then
    raise exception 'only staff book for someone else' using errcode = '42501';
  end if;
  if v_is_staff and p_client_name is null then
    raise exception 'client name required' using errcode = '22023';
  end if;
  -- Client with an account: their own id. Booked by the staff: link the client's account
  -- when the phone number belongs to a client of this shop, so it shows in "My appointments".
  if v_is_staff then
    select id into v_client_id from public.profiles
    where p_client_phone is not null and phone = p_client_phone and shop_id = v_profile.shop_id and role = 'client';
  else
    v_client_id := v_uid;
  end if;
  -- Client file of the shop (created on first booking).
  if v_is_staff then
    v_client_file := private.ensure_client(v_profile.shop_id, v_client_id, p_client_name, p_client_phone);
  else
    v_client_file := private.ensure_client(v_profile.shop_id, v_uid, v_profile.full_name, v_profile.phone);
  end if;

  -- Candidate barbers: the chosen one, or every active barber of the shop.
  for v_barber_id in
    select b.id from public.barbers b
    where b.shop_id = v_profile.shop_id and b.active and (p_barber_id is null or b.id = p_barber_id)
    order by b.sort_order, b.created_at
  loop
    continue when not private.barber_can_take(v_barber_id, p_starts_at, v_service.duration_minutes);
    select coalesce(
      (select price_amount from public.barber_service_prices where barber_id = v_barber_id and service_id = v_service.id),
      v_service.price_amount) into v_price;
    begin
      insert into public.appointments (
        shop_id, barber_id, service_id, client_profile_id, client_id, client_name, client_phone,
        starts_at, ends_at, price_amount, created_by)
      values (
        v_profile.shop_id, v_barber_id, v_service.id,
        v_client_id, v_client_file,
        case when v_is_staff then p_client_name else null end,
        case when v_is_staff then p_client_phone else null end,
        p_starts_at, p_starts_at + make_interval(mins => v_service.duration_minutes), v_price, v_uid)
      returning id into v_id;
      return v_id;
    exception when exclusion_violation then
      -- Taken meanwhile: with "any barber", try the next one.
      if p_barber_id is not null then
        raise exception 'slot_taken' using errcode = '23P01';
      end if;
    end;
  end loop;

  if p_barber_id is null then
    raise exception 'slot_taken' using errcode = '23P01';
  end if;
  raise exception 'slot_unavailable' using errcode = 'P0001';
end;
$$;


-- ---------------------------------------------------------------- search and history
/**
 * Up to 20 client files of the caller's shop whose name or phone contains the query.
 * "0555 12" matches +213555 12…: spaces are ignored and a leading 0 is dropped.
 */
create function public.search_clients(p_query text)
returns setof public.clients
language sql stable security invoker set search_path = '' as $$
  with q as (
    select trim(p_query) as text,
           regexp_replace(regexp_replace(p_query, '\D', '', 'g'), '^0+', '') as digits
  )
  select c.* from public.clients c, q
  where (select private.is_staff())
    and c.shop_id = (select private.current_shop_id())
    and (
      (char_length(q.text) >= 2 and c.full_name ilike '%' || replace(replace(q.text, '%', ''), '_', '') || '%')
      or (char_length(q.digits) >= 3 and c.phone like '%' || q.digits || '%')
    )
  order by c.full_name
  limit 20;
$$;
revoke all on function public.search_clients(text) from public, anon;
grant execute on function public.search_clients(text) to authenticated;

/**
 * Visit history of a client file, for any staff member of the shop
 * (a barber also sees visits with the other barbers).
 */
create function public.client_history(p_client_id uuid)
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
    select a.id, a.starts_at, a.status, a.price_amount, b.display_name, s.name_fr, s.name_ar, s.name_en
    from public.appointments a
    join public.barbers b on b.id = a.barber_id
    join public.services s on s.id = a.service_id
    where a.client_id = p_client_id
    order by a.starts_at desc;
end;
$$;
revoke all on function public.client_history(uuid) from public, anon;
grant execute on function public.client_history(uuid) to authenticated;
