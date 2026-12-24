-- Login and sign-up attempts, counted per visitor by the server. Supabase Auth has its own limits,
-- but it only sees the address of our server: every visitor shared them.
-- Buckets are keyed hashes made by the server: no address, e-mail or phone number is stored here.
create table private.auth_attempts (
  id bigint generated always as identity primary key,
  attempt_id uuid not null,
  bucket text not null check (length(bucket) between 1 and 100),
  created_at timestamptz not null default now()
);
create index auth_attempts_bucket_idx on private.auth_attempts (bucket, created_at);
create index auth_attempts_attempt_idx on private.auth_attempts (attempt_id);
create index auth_attempts_created_idx on private.auth_attempts (created_at);

-- Server only (secret key): no policy, and no privilege for browsers.
alter table private.auth_attempts enable row level security;
revoke all on private.auth_attempts from public, anon, authenticated;
grant select, insert, delete on private.auth_attempts to service_role;

-- Counts one attempt in every bucket and returns its id, or returns null and counts nothing when
-- one bucket is already full. Simultaneous attempts wait for each other, so none slips through.
create function public.take_auth_attempt(p_buckets text[], p_limits integer[], p_window_seconds integer)
returns uuid
language plpgsql volatile security invoker set search_path = '' as $$
declare
  v_id uuid := gen_random_uuid();
  v_bucket text;
begin
  if coalesce(cardinality(p_buckets), 0) = 0 or cardinality(p_buckets) <> cardinality(p_limits)
     or p_window_seconds not between 1 and 86400 then
    raise exception 'invalid attempt' using errcode = '22023';
  end if;

  -- Always in the same order: two attempts can never wait for each other in a circle.
  for v_bucket in select b from unnest(p_buckets) b order by b loop
    perform pg_advisory_xact_lock(hashtextextended(v_bucket, 0));
  end loop;

  if exists (
    select 1 from unnest(p_buckets, p_limits) as wanted(bucket, max_attempts)
    where (
      select count(*) from private.auth_attempts a
      where a.bucket = wanted.bucket
        and a.created_at > now() - make_interval(secs => p_window_seconds)
    ) >= wanted.max_attempts
  ) then
    return null;
  end if;

  insert into private.auth_attempts (attempt_id, bucket) select v_id, b from unnest(p_buckets) b;
  -- Nothing is kept longer than the longest window.
  delete from private.auth_attempts where created_at < now() - interval '1 day';
  return v_id;
end;
$$;

-- A successful login does not count. Only that attempt is given back: signing in to one's own
-- account must not clear the wrong passwords tried on somebody else's.
create function public.give_back_auth_attempt(p_attempt_id uuid) returns void
language sql volatile security invoker set search_path = '' as $$
  delete from private.auth_attempts where attempt_id = p_attempt_id;
$$;

revoke all on function public.take_auth_attempt(text[], integer[], integer), public.give_back_auth_attempt(uuid)
  from public, anon, authenticated;
grant execute on function public.take_auth_attempt(text[], integer[], integer), public.give_back_auth_attempt(uuid)
  to service_role;
