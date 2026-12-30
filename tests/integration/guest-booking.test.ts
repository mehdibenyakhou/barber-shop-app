import { createHash, randomBytes } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { beforeAll, describe, expect, it } from "vitest";
import { signUpClient } from "@/features/auth/service";
import { adminClient, anonClient, randomPhone, SEED_PASSWORD, unique } from "./helpers";

/** Booking with a name and a number, in a shop of its own. */
const admin = adminClient();
const DAY = 86_400_000;
let shop: { id: string; slug: string; serviceId: string };

beforeAll(async () => {
  const slug = `guest-${unique()}`;
  const { data: s, error } = await admin.from("shops").insert({ slug, name: "Salon invités" }).select("id").single();
  if (error) throw error;
  const { data: service } = await admin
    .from("services")
    .insert({ shop_id: s.id, name_fr: "Coupe", name_ar: "قص", name_en: "Cut", duration_minutes: 30, price_amount: 80000 })
    .select("id")
    .single();
  shop = { id: s.id, slug, serviceId: service!.id };
});

async function newBarber() {
  const { data, error } = await admin.from("barbers").insert({ shop_id: shop.id, display_name: `B ${unique()}` }).select("id").single();
  if (error) throw error;
  const hours = Array.from({ length: 7 }, (_, i) => ({
    shop_id: shop.id, barber_id: data.id, weekday: i + 1, start_minute: 9 * 60, end_minute: 20 * 60,
  }));
  const { error: hoursError } = await admin.from("working_hours").insert(hours);
  if (hoursError) throw hoursError;
  return data.id as string;
}

async function signUp(phone = randomPhone()) {
  const client = anonClient();
  const result = await signUpClient({
    supabase: client, admin, shopSlug: shop.slug,
    input: { locale: "fr", fullName: "Avec compte", phone, password: SEED_PASSWORD, email: undefined },
  });
  expect(result).toEqual({ ok: true });
  const { data } = await client.auth.getUser();
  return { client, id: data.user!.id };
}

function at(days: number, time: string): string {
  const today = new Date(Date.now() + 3_600_000 + days * DAY).toISOString().slice(0, 10);
  return new Date(`${today}T${time}:00+01:00`).toISOString();
}

const newHash = () => createHash("sha256").update(randomBytes(32)).digest("hex");

function book(barber: string, startsAt: string, { phone = randomPhone(), hash = newHash(), as = admin as SupabaseClient } = {}) {
  return as.rpc("book_guest_appointment", {
    p_shop_slug: shop.slug, p_service_id: shop.serviceId, p_barber_id: barber, p_starts_at: startsAt,
    p_name: "Sans compte", p_phone: phone, p_key_hash: hash,
  });
}

describe("booking without an account", () => {
  it("only the server can call it", async () => {
    const [barber, { client }] = await Promise.all([newBarber(), signUp()]);
    for (const as of [anonClient(), client]) {
      expect((await book(barber, at(2, "10:00"), { as })).error?.code).toBe("42501");
      expect((await as.rpc("guest_appointment", { p_key_hash: newHash() })).error?.code).toBe("42501");
      expect((await as.rpc("cancel_guest_appointment", { p_key_hash: newHash() })).error?.code).toBe("42501");
    }
  });

  it("the shop sees the name and the number, to be confirmed by a call", async () => {
    const [barber, staff] = await Promise.all([newBarber(), signUp()]);
    await admin.from("profiles").update({ role: "owner" }).eq("id", staff.id);
    const phone = randomPhone();
    const { data: id, error } = await book(barber, at(2, "10:00"), { phone });
    expect(error).toBeNull();
    const { data } = await staff.client
      .from("appointments")
      .select("client_name, client_phone, client_profile_id, confirmed_at, price_amount")
      .eq("id", id as string)
      .single();
    expect(data).toEqual({ client_name: "Sans compte", client_phone: phone, client_profile_id: null, confirmed_at: null, price_amount: 80000 });
    const { data: found } = await staff.client.rpc("search_clients", { p_query: phone.slice(-8) });
    expect(found).toEqual([expect.objectContaining({ guest_phone: phone, phone: null, profile_id: null })]);
  });

  it("follows the site's days, times and opening hours", async () => {
    const barber = await newBarber();
    for (const when of [at(14, "10:00"), at(-1, "10:00"), at(2, "10:07"), at(2, "07:00")]) {
      expect((await book(barber, when)).error?.code, when).toBe("P0001");
    }
    expect((await book(barber, at(13, "10:00"))).error).toBeNull();
    expect((await book(barber, at(13, "10:00"))).error?.code).toBe("23P01");
  });

  it("one upcoming appointment per number, also with simultaneous requests", async () => {
    const barber = await newBarber();
    const phone = randomPhone();
    const results = await Promise.all(["10:00", "11:00", "12:00", "13:00"].map((time) => book(barber, at(2, time), { phone })));
    expect(results.filter((r) => !r.error)).toHaveLength(1);
    expect(results.filter((r) => r.error).map((r) => r.error!.code)).toEqual(["P0011", "P0011", "P0011"]);
  });

  it("at most 10 bookings in 24 hours for one number, cancelled ones included", async () => {
    const barber = await newBarber();
    const phone = randomPhone();
    for (let i = 0; i < 10; i++) {
      const hash = newHash();
      expect((await book(barber, at(2, "10:00"), { phone, hash })).error).toBeNull();
      expect((await admin.rpc("cancel_guest_appointment", { p_key_hash: hash })).error).toBeNull();
    }
    expect((await book(barber, at(2, "10:00"), { phone })).error?.code).toBe("P0012");
  });
});

describe("the private link", () => {
  it("shows and cancels that appointment only", async () => {
    const barber = await newBarber();
    const [mine, other] = [newHash(), newHash()];
    await book(barber, at(2, "10:00"), { hash: mine });
    await book(barber, at(2, "11:00"), { hash: other });
    const show = async (hash: string) => (await admin.rpc("guest_appointment", { p_key_hash: hash })).data[0];
    expect(await show(mine)).toMatchObject({ status: "booked", can_cancel: true, service_name_fr: "Coupe" });
    expect(await show(newHash())).toBeUndefined();
    expect((await admin.rpc("cancel_guest_appointment", { p_key_hash: newHash() })).error?.code).toBe("42501");
    expect((await admin.rpc("cancel_guest_appointment", { p_key_hash: mine })).error).toBeNull();
    expect(await show(mine)).toMatchObject({ status: "cancelled", can_cancel: false });
    expect(await show(other)).toMatchObject({ status: "booked" });
  });

  it("does not cancel after the shop's cutoff", async () => {
    const barber = await newBarber();
    const hash = newHash();
    const { data: id } = await book(barber, at(2, "10:00"), { hash });
    const soon = Date.now() + 60_000;
    const { error } = await admin
      .from("appointments")
      .update({ starts_at: new Date(soon).toISOString(), ends_at: new Date(soon + 1_800_000).toISOString() })
      .eq("id", id as string);
    expect(error).toBeNull();
    expect((await admin.rpc("cancel_guest_appointment", { p_key_hash: hash })).error?.code).toBe("P0010");
  });
});

describe("an unproven number opens nothing", () => {
  it("an account created later with it sees neither the visits nor the stamps", async () => {
    const barber = await newBarber();
    const phone = randomPhone();
    const { data: id } = await book(barber, at(2, "10:00"), { phone });
    const { data: visit } = await admin.from("appointments").select("client_id").eq("id", id as string).single();
    const { error } = await admin
      .from("loyalty_movements")
      .insert({ shop_id: shop.id, client_id: visit!.client_id, delta: 1, reason: "visit", appointment_id: id as string });
    expect(error).toBeNull();

    const { client, id: profileId } = await signUp(phone);
    const { data: file } = await admin.from("clients").select("id").eq("profile_id", profileId).single();
    expect(file!.id).not.toBe(visit!.client_id);
    expect((await client.from("appointments").select("id")).data).toEqual([]);
    expect((await client.from("loyalty_movements").select("id")).data).toEqual([]);
  });

  it("a guest typing a client's number does not reach the client's file", async () => {
    const barber = await newBarber();
    const phone = randomPhone();
    const { client, id: profileId } = await signUp(phone);
    const { data: id, error } = await book(barber, at(2, "10:00"), { phone });
    expect(error).toBeNull();
    const { data: visit } = await admin.from("appointments").select("client_id").eq("id", id as string).single();
    const { data: file } = await admin.from("clients").select("id").eq("profile_id", profileId).single();
    expect(visit!.client_id).not.toBe(file!.id);
    expect((await client.from("appointments").select("id")).data).toEqual([]);
  });
});
