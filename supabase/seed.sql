-- Local development data only. Never run against production.
-- All seed accounts use the password: Password123!

insert into public.shops (id, slug, name, currency, timezone, default_locale)
values ('00000000-0000-0000-0000-000000000001', 'mon-salon', 'Mon Salon', 'DZD', 'Africa/Algiers', 'fr');

create or replace function pg_temp.seed_user(p_id uuid, p_email text, p_meta jsonb) returns void
language plpgsql as $$
begin
  insert into auth.users (
    instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
    raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
    confirmation_token, recovery_token, email_change_token_new, email_change
  ) values (
    '00000000-0000-0000-0000-000000000000', p_id, 'authenticated', 'authenticated', p_email,
    extensions.crypt('Password123!', extensions.gen_salt('bf')), now(),
    '{"provider":"email","providers":["email"]}', p_meta, now(), now(), '', '', '', ''
  );
  insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
  values (gen_random_uuid(), p_id, p_id::text,
          jsonb_build_object('sub', p_id::text, 'email', p_email, 'email_verified', true),
          'email', now(), now(), now());
end;
$$;

select pg_temp.seed_user('10000000-0000-0000-0000-000000000001', 'owner@salon.test',
  '{"shop_slug":"mon-salon","full_name":"Mehdi (propriétaire)","phone":"+213550000001"}');
select pg_temp.seed_user('10000000-0000-0000-0000-000000000002', 'karim@salon.test',
  '{"shop_slug":"mon-salon","full_name":"Karim","phone":"+213550000002"}');
select pg_temp.seed_user('10000000-0000-0000-0000-000000000003', 'yacine@salon.test',
  '{"shop_slug":"mon-salon","full_name":"Yacine","phone":"+213550000003"}');
-- Phone-only client (internal .invalid address, logs in with 0550000004).
select pg_temp.seed_user('10000000-0000-0000-0000-000000000004', '213550000004@phone.invalid',
  '{"shop_slug":"mon-salon","full_name":"Client Test","phone":"+213550000004"}');

update public.profiles set role = 'owner' where id = '10000000-0000-0000-0000-000000000001';
update public.profiles set role = 'barber' where id in (
  '10000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000003');

-- Barbers (Mehdi also cuts), services and weekly hours.
insert into public.barbers (id, shop_id, profile_id, display_name, sort_order) values
  ('20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', 'Mehdi', 1),
  ('20000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000002', 'Karim', 2),
  ('20000000-0000-0000-0000-000000000003', '00000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000003', 'Yacine', 3);

insert into public.services (id, shop_id, name_fr, name_ar, name_en, duration_minutes, price_amount, sort_order) values
  ('30000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000001', 'Coupe', 'قصة شعر', 'Haircut', 30, 80000, 1),
  ('30000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000001', 'Barbe', 'تهذيب اللحية', 'Beard trim', 20, 50000, 2),
  ('30000000-0000-0000-0000-000000000003', '00000000-0000-0000-0000-000000000001', 'Coupe + barbe', 'قصة شعر + لحية', 'Haircut + beard', 45, 120000, 3);

-- Mehdi charges more for a haircut.
insert into public.barber_service_prices (shop_id, barber_id, service_id, price_amount) values
  ('00000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000001', 100000);

-- Saturday (6) to Thursday (4): 09:00-13:00 and 14:00-19:00. Friday (5) closed.
insert into public.working_hours (shop_id, barber_id, weekday, start_minute, end_minute)
select '00000000-0000-0000-0000-000000000001', b.id, d.weekday, p.start_minute, p.end_minute
from (values ('20000000-0000-0000-0000-000000000001'::uuid), ('20000000-0000-0000-0000-000000000002'::uuid), ('20000000-0000-0000-0000-000000000003'::uuid)) as b(id)
cross join (values (1), (2), (3), (4), (6), (7)) as d(weekday)
cross join (values (540, 780), (840, 1140)) as p(start_minute, end_minute);

-- Products (T14); stock comes from movements, as in the app.
insert into public.products (id, shop_id, name, cost_amount, price_amount, low_stock_threshold) values
  ('40000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000001', 'Gel coiffant', 40000, 70000, 5),
  ('40000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000001', 'Huile à barbe', 90000, 150000, 3),
  ('40000000-0000-0000-0000-000000000003', '00000000-0000-0000-0000-000000000001', 'Shampooing', 50000, 90000, 4);
insert into public.stock_movements (shop_id, product_id, delta, reason, note) values
  ('00000000-0000-0000-0000-000000000001', '40000000-0000-0000-0000-000000000001', 12, 'restock', 'Stock initial'),
  ('00000000-0000-0000-0000-000000000001', '40000000-0000-0000-0000-000000000002', 2, 'restock', 'Stock initial'),
  ('00000000-0000-0000-0000-000000000001', '40000000-0000-0000-0000-000000000003', 8, 'restock', 'Stock initial');

-- Loyalty card on for local development (off by default for a real shop).
update public.shops set loyalty_enabled = true where id = '00000000-0000-0000-0000-000000000001';
-- The test client's phone number is already confirmed: their loyalty card shows.
update public.profiles set phone_confirmed_at = now() where id = '10000000-0000-0000-0000-000000000004';
