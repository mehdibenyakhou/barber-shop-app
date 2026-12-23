-- Pictures of the public site, changed by the owner. A place without a row keeps the built-in picture.

create table public.site_photos (
  shop_id uuid not null references public.shops (id) on delete cascade,
  -- Where the picture goes: a fixed place, or the service or barber it shows.
  slot text not null check (
    slot ~ '^(hero|why|closing|login|gallery-[1-6]|(service|barber)-[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12})$'
  ),
  -- File in the "site-photos" bucket, always inside the shop's own folder.
  path text not null check (path ~ ('^' || shop_id::text || '/[0-9a-f-]{36}\.jpg$')),
  updated_at timestamptz not null default now(),
  primary key (shop_id, slot)
);
create trigger site_photos_updated_at before update on public.site_photos
  for each row execute function private.set_updated_at();

alter table public.site_photos enable row level security;
revoke all on public.site_photos from anon, authenticated;
grant select on public.site_photos to anon, authenticated;
grant insert, delete on public.site_photos to authenticated;
grant update (path) on public.site_photos to authenticated;
grant all on public.site_photos to service_role;

create policy "everyone sees the site photos" on public.site_photos
  for select to anon, authenticated using (true);
create policy "owner adds site photos" on public.site_photos
  for insert to authenticated with check ((select private.is_shop_owner(shop_id)));
create policy "owner changes site photos" on public.site_photos
  for update to authenticated
  using ((select private.is_shop_owner(shop_id)))
  with check ((select private.is_shop_owner(shop_id)));
create policy "owner removes site photos" on public.site_photos
  for delete to authenticated using ((select private.is_shop_owner(shop_id)));

-- The files. Public to read by address; only JPEG, 4 MB at most.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('site-photos', 'site-photos', true, 4194304, array['image/jpeg']);

-- True for "<shop id>/<file>.jpg" when the signed-in person owns that shop.
create function private.owns_photo_folder(p_name text) returns boolean
language sql stable
set search_path = ''
as $$
  select case
    when p_name ~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}/[0-9a-f-]{36}\.jpg$'
      then private.is_shop_owner(split_part(p_name, '/', 1)::uuid)
    else false
  end;
$$;
revoke all on function private.owns_photo_folder(text) from public, anon;
grant execute on function private.owns_photo_folder(text) to authenticated, service_role;

-- The folder is the shop id. Files are never replaced: a new picture gets a new name.
create policy "owner lists site photo files" on storage.objects
  for select to authenticated
  using (bucket_id = 'site-photos' and private.owns_photo_folder(name));
create policy "owner uploads site photo files" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'site-photos' and private.owns_photo_folder(name));
create policy "owner deletes site photo files" on storage.objects
  for delete to authenticated
  using (bucket_id = 'site-photos' and private.owns_photo_folder(name));
