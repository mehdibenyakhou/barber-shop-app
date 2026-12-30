import type { SupabaseClient } from "@supabase/supabase-js";
import { describe, expect, it } from "vitest";
import { adminClient, anonClient, randomPhone, SEED, signedIn, unique } from "./helpers";
import { signUpClient } from "@/features/auth/service";

const SHOP = "00000000-0000-0000-0000-000000000001";
const HAIRCUT = "30000000-0000-0000-0000-000000000001";
const KARIM = "20000000-0000-0000-0000-000000000002";
const admin = adminClient();

/** A random Monday half-hour (Algiers) between 2036 and 2043: no clash with other test files. */
function randomMondaySlot(): string {
  const base = Date.UTC(2036, 0, 7, 8, 0); // Monday, 09:00 Algiers
  const week = Math.floor(Math.random() * 400);
  // One of 14 half-hours (10:00-12:30, 14:00-17:30), inside the seed hours and the hours the
  // owner e2e test sets for Karim, so collisions between tests stay negligible.
  const halfHour = Math.floor(Math.random() * 14);
  const minutes = halfHour < 6 ? 60 + halfHour * 30 : 5 * 60 + (halfHour - 6) * 30;
  return new Date(base + week * 7 * 86_400_000 + minutes * 60_000).toISOString();
}

async function newClient() {
  const client = anonClient();
  await signUpClient({
    supabase: client,
    admin,
    shopSlug: SEED.shopSlug,
    input: { locale: "fr", fullName: "Client T10", phone: randomPhone(), password: "Password123!", email: undefined },
  });
  const { data } = await client.auth.getUser();
  return { client, id: data.user!.id };
}

/**
 * Books Karim at a random time. Earlier tests leave bookings behind, so a time can be taken: then
 * try another one. Any other error stops the test here instead of showing up later as "forbidden".
 */
async function bookRandomSlot(client: SupabaseClient) {
  for (let attempt = 0; attempt < 5; attempt++) {
    const from = randomMondaySlot();
    const { data, error } = await client.rpc("book_appointment", { p_service_id: HAIRCUT, p_barber_id: KARIM, p_starts_at: from });
    if (!error) return { appt: data as string, from };
    if (error.code !== "23P01") throw error;
  }
  throw new Error("no free time found after 5 attempts");
}

/** An appointment `minutesFromNow` ahead with a fresh barber, inserted directly (no working-hours check). */
async function appointmentSoon(clientId: string, minutesFromNow: number) {
  const { data: barber } = await admin
    .from("barbers")
    .insert({ shop_id: SHOP, display_name: `Temp ${unique()}` })
    .select("id")
    .single();
  const start = new Date(Date.now() + minutesFromNow * 60_000);
  const { data, error } = await admin
    .from("appointments")
    .insert({
      shop_id: SHOP, barber_id: barber!.id, service_id: HAIRCUT, client_profile_id: clientId,
      starts_at: start.toISOString(), ends_at: new Date(start.getTime() + 30 * 60_000).toISOString(), price_amount: 80000,
    })
    .select("id")
    .single();
  if (error) throw error;
  return data.id as string;
}

async function status(id: string) {
  return (await admin.from("appointments").select("status, starts_at").eq("id", id).single()).data;
}

describe("cancel cutoff (default 2 h), enforced by the database", () => {
  it("a client cancels 3 h before", async () => {
    const { client, id } = await newClient();
    const appt = await appointmentSoon(id, 180);
    expect((await client.rpc("cancel_appointment", { p_appointment_id: appt })).error).toBeNull();
    expect((await status(appt))?.status).toBe("cancelled");
  });

  it("a client cannot cancel 1 h before", async () => {
    const { client, id } = await newClient();
    const appt = await appointmentSoon(id, 60);
    expect((await client.rpc("cancel_appointment", { p_appointment_id: appt })).error?.code).toBe("P0010");
    expect((await status(appt))?.status).toBe("booked");
  });

  it("the owner can still cancel 1 h before", async () => {
    const { id } = await newClient();
    const appt = await appointmentSoon(id, 60);
    const owner = await signedIn(SEED.owner.email);
    expect((await owner.rpc("cancel_appointment", { p_appointment_id: appt })).error).toBeNull();
    expect((await status(appt))?.status).toBe("cancelled");
  });

  it("nobody else can cancel a client's appointment", async () => {
    const { id } = await newClient();
    const appt = await appointmentSoon(id, 300);
    const { client: other } = await newClient();
    expect((await other.rpc("cancel_appointment", { p_appointment_id: appt })).error?.code).toBe("42501");
  });
});

describe("reschedule", () => {
  it("a client moves a booking: same barber and price, the old time is freed", async () => {
    const { client } = await newClient();
    const { appt, from } = await bookRandomSlot(client);
    const to = new Date(new Date(from).getTime() + 7 * 86_400_000).toISOString(); // a week later, same time
    expect((await client.rpc("reschedule_appointment", { p_appointment_id: appt, p_starts_at: to })).error).toBeNull();
    const row = (await admin.from("appointments").select("barber_id, price_amount, starts_at, ends_at").eq("id", appt).single()).data!;
    expect(row.barber_id).toBe(KARIM);
    expect(row.price_amount).toBe(80000);
    expect(new Date(row.starts_at).toISOString()).toBe(to);
    expect(new Date(row.ends_at).getTime() - new Date(to).getTime()).toBe(30 * 60_000);

    const { client: other } = await newClient();
    expect((await other.rpc("book_appointment", { p_service_id: HAIRCUT, p_barber_id: KARIM, p_starts_at: from })).error).toBeNull();
  });

  it("refuses a time already taken (no double booking)", async () => {
    const a = await newClient();
    const b = await newClient();
    const { appt: apptA, from: slotA } = await bookRandomSlot(a.client);
    const slotB = new Date(new Date(slotA).getTime() + 7 * 86_400_000).toISOString();
    expect((await b.client.rpc("book_appointment", { p_service_id: HAIRCUT, p_barber_id: KARIM, p_starts_at: slotB })).error).toBeNull();
    const { error } = await a.client.rpc("reschedule_appointment", { p_appointment_id: apptA, p_starts_at: slotB });
    expect(error?.code).toBe("23P01");
    expect(new Date((await status(apptA))!.starts_at).toISOString()).toBe(slotA);
  });

  it("refuses a time outside working hours", async () => {
    const { client } = await newClient();
    const { appt, from } = await bookRandomSlot(client);
    const friday = new Date(new Date(from).getTime() + 4 * 86_400_000).toISOString();
    expect((await client.rpc("reschedule_appointment", { p_appointment_id: appt, p_starts_at: friday })).error?.code).toBe("P0001");
  });

  it("a client cannot move a booking 1 h before", async () => {
    const { client, id } = await newClient();
    const appt = await appointmentSoon(id, 60);
    const { error } = await client.rpc("reschedule_appointment", { p_appointment_id: appt, p_starts_at: randomMondaySlot() });
    expect(error?.code).toBe("P0010");
  });

  it("a cancelled booking cannot be moved", async () => {
    const { client } = await newClient();
    const { appt } = await bookRandomSlot(client);
    expect((await client.rpc("cancel_appointment", { p_appointment_id: appt })).error).toBeNull();
    const { error } = await client.rpc("reschedule_appointment", { p_appointment_id: appt, p_starts_at: randomMondaySlot() });
    expect(error?.code).toBe("22023");
  });
});
