-- Move SECURITY DEFINER RPC bodies out of the exposed "public" schema.
-- Supabase advisors (0028/0029) warn when anon/authenticated can execute a
-- SECURITY DEFINER function in an API-exposed schema. Each body moves to the
-- (non-exposed) "private" schema unchanged, keeping its owner, grants and
-- search_path. "public" keeps a thin SECURITY INVOKER wrapper with the same
-- name, parameters and return type, so the app's RPC calls do not change.
-- Error codes raised by the private bodies propagate through the wrappers.

-- add_walk_in
alter function public.add_walk_in(p_service_id uuid, p_client_name text, p_client_phone text, p_barber_id uuid) set schema private;

create function public.add_walk_in(p_service_id uuid, p_client_name text, p_client_phone text DEFAULT NULL::text, p_barber_id uuid DEFAULT NULL::uuid)
returns uuid
language sql
security invoker
set search_path = ''
as $$
  select private.add_walk_in(p_service_id, p_client_name, p_client_phone, p_barber_id);
$$;

revoke execute on function public.add_walk_in(p_service_id uuid, p_client_name text, p_client_phone text, p_barber_id uuid) from public;
grant execute on function public.add_walk_in(p_service_id uuid, p_client_name text, p_client_phone text, p_barber_id uuid) to authenticated,service_role;

-- adjust_stock
alter function public.adjust_stock(p_product_id uuid, p_delta integer, p_reason stock_movement_reason, p_note text) set schema private;

create function public.adjust_stock(p_product_id uuid, p_delta integer, p_reason stock_movement_reason DEFAULT 'adjustment'::stock_movement_reason, p_note text DEFAULT NULL::text)
returns integer
language sql
security invoker
set search_path = ''
as $$
  select private.adjust_stock(p_product_id, p_delta, p_reason, p_note);
$$;

revoke execute on function public.adjust_stock(p_product_id uuid, p_delta integer, p_reason stock_movement_reason, p_note text) from public;
grant execute on function public.adjust_stock(p_product_id uuid, p_delta integer, p_reason stock_movement_reason, p_note text) to authenticated,service_role;

-- book_appointment
alter function public.book_appointment(p_service_id uuid, p_barber_id uuid, p_starts_at timestamp with time zone, p_client_name text, p_client_phone text) set schema private;

create function public.book_appointment(p_service_id uuid, p_barber_id uuid, p_starts_at timestamp with time zone, p_client_name text DEFAULT NULL::text, p_client_phone text DEFAULT NULL::text)
returns uuid
language sql
security invoker
set search_path = ''
as $$
  select private.book_appointment(p_service_id, p_barber_id, p_starts_at, p_client_name, p_client_phone);
$$;

revoke execute on function public.book_appointment(p_service_id uuid, p_barber_id uuid, p_starts_at timestamp with time zone, p_client_name text, p_client_phone text) from public;
grant execute on function public.book_appointment(p_service_id uuid, p_barber_id uuid, p_starts_at timestamp with time zone, p_client_name text, p_client_phone text) to authenticated,service_role;

-- busy_intervals
alter function public.busy_intervals(p_shop_id uuid, p_from timestamp with time zone, p_to timestamp with time zone) set schema private;

create function public.busy_intervals(p_shop_id uuid, p_from timestamp with time zone, p_to timestamp with time zone)
returns TABLE(barber_id uuid, starts_at timestamp with time zone, ends_at timestamp with time zone)
language sql
security invoker
set search_path = ''
as $$
  select * from private.busy_intervals(p_shop_id, p_from, p_to);
$$;

revoke execute on function public.busy_intervals(p_shop_id uuid, p_from timestamp with time zone, p_to timestamp with time zone) from public;
grant execute on function public.busy_intervals(p_shop_id uuid, p_from timestamp with time zone, p_to timestamp with time zone) to anon,authenticated,service_role;

-- cancel_appointment
alter function public.cancel_appointment(p_appointment_id uuid) set schema private;

create function public.cancel_appointment(p_appointment_id uuid)
returns void
language sql
security invoker
set search_path = ''
as $$
  select private.cancel_appointment(p_appointment_id);
$$;

revoke execute on function public.cancel_appointment(p_appointment_id uuid) from public;
grant execute on function public.cancel_appointment(p_appointment_id uuid) to authenticated,service_role;

-- checkout_visit
alter function public.checkout_visit(p_appointment_id uuid, p_method payment_method, p_service_amount bigint, p_tip_amount bigint, p_items jsonb) set schema private;

create function public.checkout_visit(p_appointment_id uuid, p_method payment_method, p_service_amount bigint, p_tip_amount bigint DEFAULT 0, p_items jsonb DEFAULT '[]'::jsonb)
returns uuid
language sql
security invoker
set search_path = ''
as $$
  select private.checkout_visit(p_appointment_id, p_method, p_service_amount, p_tip_amount, p_items);
$$;

revoke execute on function public.checkout_visit(p_appointment_id uuid, p_method payment_method, p_service_amount bigint, p_tip_amount bigint, p_items jsonb) from public;
grant execute on function public.checkout_visit(p_appointment_id uuid, p_method payment_method, p_service_amount bigint, p_tip_amount bigint, p_items jsonb) to authenticated,service_role;

-- client_history
alter function public.client_history(p_client_id uuid) set schema private;

create function public.client_history(p_client_id uuid)
returns TABLE(appointment_id uuid, starts_at timestamp with time zone, status appointment_status, price_amount bigint, barber_name text, service_name_fr text, service_name_ar text, service_name_en text)
language sql
security invoker
set search_path = ''
as $$
  select * from private.client_history(p_client_id);
$$;

revoke execute on function public.client_history(p_client_id uuid) from public;
grant execute on function public.client_history(p_client_id uuid) to authenticated,service_role;

-- remove_walk_in
alter function public.remove_walk_in(p_walk_in_id uuid) set schema private;

create function public.remove_walk_in(p_walk_in_id uuid)
returns void
language sql
security invoker
set search_path = ''
as $$
  select private.remove_walk_in(p_walk_in_id);
$$;

revoke execute on function public.remove_walk_in(p_walk_in_id uuid) from public;
grant execute on function public.remove_walk_in(p_walk_in_id uuid) to authenticated,service_role;

-- reschedule_appointment
alter function public.reschedule_appointment(p_appointment_id uuid, p_starts_at timestamp with time zone) set schema private;

create function public.reschedule_appointment(p_appointment_id uuid, p_starts_at timestamp with time zone)
returns void
language sql
security invoker
set search_path = ''
as $$
  select private.reschedule_appointment(p_appointment_id, p_starts_at);
$$;

revoke execute on function public.reschedule_appointment(p_appointment_id uuid, p_starts_at timestamp with time zone) from public;
grant execute on function public.reschedule_appointment(p_appointment_id uuid, p_starts_at timestamp with time zone) to authenticated,service_role;

-- set_appointment_status
alter function public.set_appointment_status(p_appointment_id uuid, p_status appointment_status) set schema private;

create function public.set_appointment_status(p_appointment_id uuid, p_status appointment_status)
returns void
language sql
security invoker
set search_path = ''
as $$
  select private.set_appointment_status(p_appointment_id, p_status);
$$;

revoke execute on function public.set_appointment_status(p_appointment_id uuid, p_status appointment_status) from public;
grant execute on function public.set_appointment_status(p_appointment_id uuid, p_status appointment_status) to authenticated,service_role;

-- set_staff_role
alter function public.set_staff_role(p_profile_id uuid, p_role app_role) set schema private;

create function public.set_staff_role(p_profile_id uuid, p_role app_role)
returns void
language sql
security invoker
set search_path = ''
as $$
  select private.set_staff_role(p_profile_id, p_role);
$$;

revoke execute on function public.set_staff_role(p_profile_id uuid, p_role app_role) from public;
grant execute on function public.set_staff_role(p_profile_id uuid, p_role app_role) to authenticated,service_role;

-- start_walk_in
alter function public.start_walk_in(p_walk_in_id uuid, p_barber_id uuid) set schema private;

create function public.start_walk_in(p_walk_in_id uuid, p_barber_id uuid DEFAULT NULL::uuid)
returns uuid
language sql
security invoker
set search_path = ''
as $$
  select private.start_walk_in(p_walk_in_id, p_barber_id);
$$;

revoke execute on function public.start_walk_in(p_walk_in_id uuid, p_barber_id uuid) from public;
grant execute on function public.start_walk_in(p_walk_in_id uuid, p_barber_id uuid) to authenticated,service_role;

