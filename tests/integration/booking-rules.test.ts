import type { SupabaseClient } from "@supabase/supabase-js";
import { beforeAll, describe, expect, it } from "vitest";
import { signUpClient } from "@/features/auth/service";
import { adminClient, anonClient, randomPhone, SEED_PASSWORD, unique } from "./helpers";

/**
 * Rules the site shows, enforced by the database: 14 days ahead, the site's 15-minute grid, and a
 * limit on repeated changes. A shop of its own: it keeps the default settings, and its barber opens
 * at 09:10 every day, so the grid must follow the opening time and not the clock.
 */
const admin = adminClient();
const DAY = 86_400_000;
let shop: { id: string; slug: string; serviceId: string };

beforeAll(async () => {
  const slug = `rules-${unique()}`;
  const { data: s, error } = await admin.from("shops").insert({ slug, name: "Salon règles" }).select("id").single();
  if (error) throw error;
  const { data: service } = await admin
    .from("services")
    .insert({ shop_id: s.id, name_fr: "Coupe", name_ar: "قص", name_en: "Cut", duration_minutes: 30, price_amount: 80000 })
    .select("id")
    .single();
  shop = { id: s.id, slug, serviceId: service!.id };
});

/** A fresh barber, so the tests never compete for a time. */
async function newBarber() {
  const { data, error } = await admin.from("barbers").insert({ shop_id: shop.id, display_name: `B ${unique()}` }).select("id").single();
  if (error) throw error;
  const hours = Array.from({ length: 7 }, (_, i) => ({
    shop_id: shop.id, barber_id: data.id, weekday: i + 1, start_minute: 9 * 60 + 10, end_minute: 20 * 60,
  }));
  const { error: hoursError } = await admin.from("working_hours").insert(hours);
  if (hoursError) throw hoursError;
  return data.id as string;
}

async function newClient() {
  const client = anonClient();
  const phone = randomPhone();
  const result = await signUpClient({
    supabase: client, admin, shopSlug: shop.slug,
    input: { locale: "fr", fullName: "Client règles", phone, password: SEED_PASSWORD, email: undefined },
  });
  expect(result).toEqual({ ok: true });
  const { data } = await client.auth.getUser();
  return { client, id: data.user!.id };
}

/** "HH:MM[:SS]" in Algiers (UTC+1 all year), `days` calendar days from today there. */
function at(days: number, time: string): string {
  const today = new Date(Date.now() + 3_600_000 + days * DAY).toISOString().slice(0, 10);
  return new Date(`${today}T${time.length === 5 ? `${time}:00` : time}+01:00`).toISOString();
}

const book = (client: SupabaseClient, barberId: string, startsAt: string, extra = {}) =>
  client.rpc("book_appointment", { p_service_id: shop.serviceId, p_barber_id: barberId, p_starts_at: startsAt, ...extra });

const move = (client: SupabaseClient, id: string, startsAt: string) =>
  client.rpc("reschedule_appointment", { p_appointment_id: id, p_starts_at: startsAt });

async function booked(client: SupabaseClient, barberId: string, startsAt: string) {
  const { data, error } = await book(client, barberId, startsAt);
  if (error) throw error;
  return data as string;
}

describe("how far ahead a client books", () => {
  it("the last day the site shows is accepted, the next one refused", async () => {
    const [barber, { client }] = await Promise.all([newBarber(), newClient()]);
    expect((await book(client, barber, at(14, "09:10"))).error?.code).toBe("P0001");
    expect((await book(client, barber, at(5 * 365, "09:10"))).error?.code).toBe("P0001");
    expect((await book(client, barber, at(13, "19:25"))).error).toBeNull();
  });

  it("moving a visit follows the same limit", async () => {
    const [barber, { client }] = await Promise.all([newBarber(), newClient()]);
    const id = await booked(client, barber, at(3, "09:10"));
    expect((await move(client, id, at(14, "09:10"))).error?.code).toBe("P0001");
    expect((await move(client, id, at(13, "09:10"))).error).toBeNull();
  });

  it("the staff may still go further", async () => {
    const [barber, { client, id }] = await Promise.all([newBarber(), newClient()]);
    await admin.from("profiles").update({ role: "owner" }).eq("id", id);
    const { data, error } = await book(client, barber, at(60, "09:10"), { p_client_name: "Par téléphone" });
    expect(error).toBeNull();
    expect((await move(client, data as string, at(61, "09:10"))).error).toBeNull();
  });
});

describe("start times", () => {
  it("only the times of the site: every 15 minutes from the opening time", async () => {
    const [barber, { client }] = await Promise.all([newBarber(), newClient()]);
    for (const time of ["10:07:23", "10:10:01", "10:15", "10:00"]) {
      expect((await book(client, barber, at(2, time))).error?.code, time).toBe("P0001");
    }
    const id = await booked(client, barber, at(2, "10:10"));
    expect((await move(client, id, at(2, "11:00"))).error?.code).toBe("P0001");
    expect((await move(client, id, at(2, "11:25"))).error).toBeNull();
  });
});

describe("repeated changes", () => {
  it("a client makes at most 10 bookings in 24 hours, cancelled ones included", async () => {
    const [barber, { client, id }] = await Promise.all([newBarber(), newClient()]);
    for (let i = 0; i < 10; i++) {
      const visit = await booked(client, barber, at(2, "10:10"));
      expect((await client.rpc("cancel_appointment", { p_appointment_id: visit })).error).toBeNull();
    }
    expect((await book(client, barber, at(2, "10:10"))).error?.code).toBe("P0012");
    // The next day, the client books again.
    await admin.from("appointments").update({ created_at: new Date(Date.now() - DAY - 60_000).toISOString() }).eq("client_profile_id", id);
    expect((await book(client, barber, at(2, "10:10"))).error).toBeNull();
  });

  it("simultaneous requests do not get past the limit", async () => {
    const [barber, { client, id }] = await Promise.all([newBarber(), newClient()]);
    for (let i = 0; i < 8; i++) {
      const visit = await booked(client, barber, at(2, "10:10"));
      await client.rpc("cancel_appointment", { p_appointment_id: visit });
    }
    const times = ["10:10", "10:40", "11:10", "11:40", "12:10"];
    const results = await Promise.all(times.map((time) => book(client, barber, at(2, time))));
    expect(results.filter((r) => !r.error)).toHaveLength(2);
    const { count } = await admin.from("appointments").select("id", { count: "exact", head: true }).eq("client_profile_id", id);
    expect(count).toBe(10);
  });

  it("a client moves one visit at most 5 times, then can still cancel it", async () => {
    const [barber, { client }] = await Promise.all([newBarber(), newClient()]);
    const id = await booked(client, barber, at(2, "10:10"));
    for (let i = 0; i < 5; i++) expect((await move(client, id, at(2, i % 2 ? "10:10" : "12:10"))).error).toBeNull();
    expect((await move(client, id, at(2, "10:10"))).error?.code).toBe("P0012");
    expect((await client.rpc("cancel_appointment", { p_appointment_id: id })).error).toBeNull();
  });

  it("a refused move does not count, and the staff are not limited", async () => {
    const [barber, { client }, staff] = await Promise.all([newBarber(), newClient(), newClient()]);
    await admin.from("profiles").update({ role: "owner" }).eq("id", staff.id);
    const id = await booked(client, barber, at(2, "10:10"));
    for (let i = 0; i < 6; i++) {
      expect((await move(client, id, at(2, "10:00"))).error?.code).toBe("P0001");
      expect((await move(staff.client, id, at(2, i % 2 ? "10:10" : "12:10"))).error).toBeNull();
    }
    expect((await move(client, id, at(3, "10:10"))).error).toBeNull();
  });

  it("a visit the client moves waits for a new call", async () => {
    const [barber, { client }, staff] = await Promise.all([newBarber(), newClient(), newClient()]);
    await admin.from("profiles").update({ role: "owner" }).eq("id", staff.id);
    const id = await booked(client, barber, at(2, "10:10"));
    expect((await staff.client.rpc("confirm_appointment", { p_appointment_id: id, p_confirmed: true })).error).toBeNull();
    const confirmedAt = async () => (await admin.from("appointments").select("confirmed_at").eq("id", id).single()).data!.confirmed_at;
    expect(await confirmedAt()).not.toBeNull();
    expect((await move(client, id, at(2, "12:10"))).error).toBeNull();
    expect(await confirmedAt()).toBeNull();
  });
});
