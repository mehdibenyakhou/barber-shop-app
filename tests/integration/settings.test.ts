import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { adminClient, anonClient, randomPhone, SEED, signedIn, unique } from "./helpers";
import { signUpClient } from "@/features/auth/service";

const admin = adminClient();
const SEED_SHOP = "00000000-0000-0000-0000-000000000001";

/**
 * A shop of its own, so changing its cutoff and reminder options never
 * disturbs the other test files that use the seed shop at the same time.
 */
let shop: { id: string; slug: string; serviceId: string; barberId: string };

beforeAll(async () => {
  const slug = `t18-${unique()}`;
  const { data: s, error } = await admin.from("shops").insert({ slug, name: "Salon T18" }).select("id").single();
  if (error) throw error;
  const { data: service } = await admin
    .from("services")
    .insert({ shop_id: s.id, name_fr: "Coupe", name_ar: "قص", name_en: "Cut", duration_minutes: 30, price_amount: 80000 })
    .select("id")
    .single();
  const { data: barber } = await admin.from("barbers").insert({ shop_id: s.id, display_name: "Barbier T18" }).select("id").single();
  shop = { id: s.id, slug, serviceId: service!.id, barberId: barber!.id };
});

afterAll(async () => {
  await admin.from("barbers").update({ active: false }).eq("id", shop.barberId);
});

async function newClient() {
  const client = anonClient();
  await signUpClient({
    supabase: client,
    admin,
    shopSlug: shop.slug,
    input: { locale: "fr", fullName: "Client T18", phone: randomPhone(), password: "Password123!", email: undefined },
  });
  const { data } = await client.auth.getUser();
  return { client, id: data.user!.id };
}

async function appointmentAt(clientId: string, start: Date) {
  const { data, error } = await admin
    .from("appointments")
    .insert({
      shop_id: shop.id, barber_id: shop.barberId, service_id: shop.serviceId, client_profile_id: clientId,
      starts_at: start.toISOString(), ends_at: new Date(start.getTime() + 30 * 60_000).toISOString(), price_amount: 80000,
    })
    .select("id")
    .single();
  if (error) throw error;
  return data.id as string;
}

async function setShop(values: Record<string, unknown>) {
  const { error } = await admin.from("shops").update(values).eq("id", shop.id);
  if (error) throw error;
}

describe("shop settings: who may change them", () => {
  it("the owner changes the settings of their shop", async () => {
    const owner = await signedIn(SEED.owner.email);
    const { data: before } = await admin.from("shops").select("name, reminder_same_day").eq("id", SEED_SHOP).single();
    const { data, error } = await owner
      .from("shops")
      .update({ name: before!.name, reminder_same_day: before!.reminder_same_day, timezone: "Africa/Algiers" })
      .eq("id", SEED_SHOP)
      .select("id");
    expect(error).toBeNull();
    expect(data).toHaveLength(1);
  });

  it("a barber or a client cannot change them", async () => {
    for (const email of [SEED.barber.email]) {
      const barber = await signedIn(email);
      const { data } = await barber.from("shops").update({ cancel_cutoff_minutes: 0 }).eq("id", SEED_SHOP).select("id");
      expect(data ?? []).toHaveLength(0);
    }
    const { client } = await newClient();
    const { data } = await client.from("shops").update({ cancel_cutoff_minutes: 0 }).eq("id", shop.id).select("id");
    expect(data ?? []).toHaveLength(0);
    expect((await admin.from("shops").select("cancel_cutoff_minutes").eq("id", shop.id).single()).data?.cancel_cutoff_minutes).toBe(120);
  });

  it("the owner cannot change another shop", async () => {
    const owner = await signedIn(SEED.owner.email);
    const { data } = await owner.from("shops").update({ name: "Pirate" }).eq("id", shop.id).select("id");
    expect(data ?? []).toHaveLength(0);
  });

  it("an unknown timezone is refused", async () => {
    const { error } = await admin.from("shops").update({ timezone: "Mars/Olympus" }).eq("id", shop.id);
    expect(error?.code).toBe("22023");
  });

  it("the slug and other columns stay out of reach", async () => {
    const owner = await signedIn(SEED.owner.email);
    const { error } = await owner.from("shops").update({ slug: "autre" }).eq("id", SEED_SHOP);
    expect(error).not.toBeNull();
  });
});

describe("the cancellation cutoff follows the setting (T10 rules, new values)", () => {
  it("with the default 2 h, a client cancels 3 h before", async () => {
    await setShop({ cancel_cutoff_minutes: 120 });
    const { client, id } = await newClient();
    const appt = await appointmentAt(id, new Date(Date.now() + 180 * 60_000));
    expect((await client.rpc("cancel_appointment", { p_appointment_id: appt })).error).toBeNull();
  });

  it("with 4 h, the same client can no longer cancel 3 h before", async () => {
    await setShop({ cancel_cutoff_minutes: 240 });
    const { client, id } = await newClient();
    const appt = await appointmentAt(id, new Date(Date.now() + 180 * 60_000));
    expect((await client.rpc("cancel_appointment", { p_appointment_id: appt })).error?.code).toBe("P0010");
    expect((await admin.from("appointments").select("status").eq("id", appt).single()).data?.status).toBe("booked");
  });

  it("with 30 min, a client cancels 1 h before", async () => {
    await setShop({ cancel_cutoff_minutes: 30 });
    const { client, id } = await newClient();
    const appt = await appointmentAt(id, new Date(Date.now() + 60 * 60_000));
    expect((await client.rpc("cancel_appointment", { p_appointment_id: appt })).error).toBeNull();
  });

  it("with 0, a client cancels until the appointment starts", async () => {
    await setShop({ cancel_cutoff_minutes: 0 });
    const { client, id } = await newClient();
    const appt = await appointmentAt(id, new Date(Date.now() + 5 * 60_000));
    expect((await client.rpc("cancel_appointment", { p_appointment_id: appt })).error).toBeNull();
  });
});

describe("reminder options", () => {
  // A Thursday 10:00 Algiers (09:00 UTC) in 2081, far from the other test files.
  const visit = new Date(Date.UTC(2081, 0, 2 + Math.floor(Math.random() * 300) * 7, 9, 0));
  const dayBefore = new Date(visit.getTime() - 20 * 3_600_000).toISOString();
  const sameDay = new Date(visit.getTime() - 2 * 3_600_000).toISOString();

  async function remindersFor(appt: string) {
    const { data } = await admin.from("notifications").select("kind").eq("appointment_id", appt);
    return (data ?? []).map((r) => r.kind).sort();
  }

  it("only the reminders the owner turned on are created", async () => {
    await setShop({ reminder_day_before: true, reminder_same_day: false });
    const { id } = await newClient();
    const appt = await appointmentAt(id, visit);
    await admin.rpc("run_reminders", { p_now: dayBefore });
    await admin.rpc("run_reminders", { p_now: sameDay });
    expect(await remindersFor(appt)).toEqual(["reminder_day_before"]);
  });

  it("no reminder at all when both are off", async () => {
    await setShop({ reminder_day_before: false, reminder_same_day: false });
    const { id } = await newClient();
    const appt = await appointmentAt(id, new Date(visit.getTime() + 60 * 60_000));
    await admin.rpc("run_reminders", { p_now: dayBefore });
    await admin.rpc("run_reminders", { p_now: sameDay });
    expect(await remindersFor(appt)).toEqual([]);
  });
});
