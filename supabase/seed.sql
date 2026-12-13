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
