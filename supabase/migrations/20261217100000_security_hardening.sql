-- T20 security pass. Defense in depth: the private schema is not exposed by the API,
-- but functions get EXECUTE for PUBLIC by default. Keep it only for the helpers that
-- RLS policies call as the signed-in user; the rest run only inside triggers or
-- SECURITY DEFINER functions (as their owner), so nobody needs to call them directly.
revoke execute on function private.barber_can_take(uuid, timestamptz, integer) from public, anon, authenticated;
revoke execute on function private.handle_new_user() from public, anon, authenticated;
revoke execute on function private.client_file_for_profile() from public, anon, authenticated;
revoke execute on function private.appointment_client_file() from public, anon, authenticated;
revoke execute on function private.set_updated_at() from public, anon, authenticated;
revoke execute on function private.validate_shop_timezone() from public, anon, authenticated;

-- Functions created later in this schema start without PUBLIC execute.
alter default privileges in schema private revoke execute on functions from public;
