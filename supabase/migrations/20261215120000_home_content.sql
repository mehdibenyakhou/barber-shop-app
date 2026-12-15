-- Home page managed by the owner: texts per language and which services it shows.

-- { "fr": { "eyebrow", "title", "subtitle", "features": [..] }, "ar": {..}, "en": {..} }
-- Missing fields fall back to the built-in translations.
alter table public.shops
  add column home_content jsonb not null default '{}'::jsonb
  check (jsonb_typeof(home_content) = 'object' and octet_length(home_content::text) <= 20000);
grant update (home_content) on public.shops to authenticated;

-- Active services can be hidden from the home page and still be bookable.
alter table public.services add column show_on_home boolean not null default true;
