-- Login with Google: which Google account opens which profile.
-- The key is Google's permanent id ("sub"), never the e-mail: addresses are not verified at
-- sign-up, so an e-mail match alone must not open an existing account.
create table public.google_accounts (
  profile_id uuid primary key references public.profiles (id) on delete cascade,
  google_sub text not null unique check (google_sub ~ '^[0-9A-Za-z_-]{1,255}$'),
  created_at timestamptz not null default now()
);

-- Server only (secret key): no policy, and no privilege for browsers.
alter table public.google_accounts enable row level security;
revoke all on public.google_accounts from public, anon, authenticated;
grant select, insert, update, delete on public.google_accounts to service_role;
