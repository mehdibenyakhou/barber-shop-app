-- From the phone confirmation work (PR #27), which must drop its own copy when it is merged.
-- Two visits written at the same moment for the same barber and time: the constraint
-- appointments_no_double_booking always kept only one, but each write could wait for the other.
-- Postgres then stopped one with a deadlock (40P01) after a second, instead of slot_taken (23P01).
-- Writes to one barber's schedule now take turns, whatever function they come from.
create function private.appointment_take_turn() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  -- Released at the end of the transaction, or when "any barber" moves on to the next one.
  perform pg_advisory_xact_lock(hashtextextended('appointments:' || new.barber_id::text, 0));
  return new;
end;
$$;
revoke all on function private.appointment_take_turn() from public, anon, authenticated;

-- Only writes the constraint checks. The functions lock their other rows first and write the visit
-- after, so this lock is taken last. Triggers run in name order: this one is the last "before".
create trigger appointments_take_turn
  before insert or update of barber_id, starts_at, ends_at, status on public.appointments
  for each row when (new.status in ('booked', 'done'))
  execute function private.appointment_take_turn();
