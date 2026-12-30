import { describe, expect, it } from "vitest";
import { signUpClient } from "@/features/auth/service";
import { adminClient, anonClient, randomPhone, SEED, signedIn, unique } from "./helpers";

const SHOP = "00000000-0000-0000-0000-000000000001";
const HAIRCUT = "30000000-0000-0000-0000-000000000001";
const KARIM = "20000000-0000-0000-0000-000000000002";
const admin = adminClient();

/** A random Wednesday half-hour (10:00-12:30 Algiers) between 2072 and 2079: no clash with other files. */
function randomSlot(): string {
  const base = Date.UTC(2072, 0, 6, 9, 0); // Wednesday 6 Jan 2072, 10:00 Algiers
  const week = Math.floor(Math.random() * 400);
  return new Date(base + week * 7 * 86_400_000 + Math.floor(Math.random() * 6) * 30 * 60_000).toISOString();
}

async function newClient() {
  const client = anonClient();
  await signUpClient({
    supabase: client, admin, shopSlug: SEED.shopSlug,
    input: { locale: "fr", fullName: `Client ${unique()}`, phone: randomPhone(), password: "Password123!", email: undefined },
  });
  const { data } = await client.auth.getUser();
  return { client, id: data.user!.id };
}

const ofAppointment = async (appointmentId: string) =>
  (await admin.from("notifications").select("recipient_id, kind, payload").eq("appointment_id", appointmentId).order("created_at")).data!;

describe("booking notifications", () => {
  it("tell the barber about a client's new, moved and cancelled booking", async () => {
    const { client } = await newClient();
    const { data: appt, error } = await client.rpc("book_appointment", { p_service_id: HAIRCUT, p_barber_id: KARIM, p_starts_at: randomSlot() });
    expect(error).toBeNull();
    let rows = await ofAppointment(appt!);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ recipient_id: SEED.barber.id, kind: "booking_new", payload: { service_fr: "Coupe", barber_name: "Karim" } });

    // Moved by the owner, then cancelled by the client.
    const owner = await signedIn(SEED.owner.email);
    const later = new Date(new Date(randomSlot()).getTime() + 7 * 86_400_000).toISOString();
    expect((await owner.rpc("reschedule_appointment", { p_appointment_id: appt!, p_starts_at: later })).error).toBeNull();
    expect((await client.rpc("cancel_appointment", { p_appointment_id: appt! })).error).toBeNull();
    rows = await ofAppointment(appt!);
    expect(rows.map((r) => r.kind)).toEqual(["booking_new", "booking_moved", "booking_cancelled"]);

    // The barber reads them; the client and another barber don't.
    const karim = await signedIn(SEED.barber.email);
    expect((await karim.from("notifications").select("id").eq("appointment_id", appt!)).data).toHaveLength(3);
    const yacine = await signedIn(SEED.barber2.email);
    expect((await yacine.from("notifications").select("id").eq("appointment_id", appt!)).data).toHaveLength(0);
    expect((await client.from("notifications").select("id").eq("appointment_id", appt!)).data).toHaveLength(0);
  });

  it("does not notify a barber about their own booking", async () => {
    const karim = await signedIn(SEED.barber.email);
    const { data: file } = await admin.from("clients").select("id").eq("profile_id", SEED.client.id).single();
    const { data: appt, error } = await karim.rpc("book_for_client", {
      p_client_id: file!.id, p_service_id: HAIRCUT, p_barber_id: KARIM, p_starts_at: randomSlot(),
    });
    expect(error).toBeNull();
    expect(await ofAppointment(appt!)).toHaveLength(0);
  });

  it("reaches the barber live within 5 seconds", async () => {
    const karim = await signedIn(SEED.barber.email);
    const { data: session } = await karim.auth.getSession();
    karim.realtime.setAuth(session.session!.access_token);
    // The 5 s start when the booking is made, once the database listener is really ready
    // (Realtime sends a "system" ok for postgres_changes some time after SUBSCRIBED).
    const received = new Promise<number>((resolve, reject) => {
      let bookedAt = 0;
      let timer: ReturnType<typeof setTimeout> | undefined;
      const book = async () => {
        if (bookedAt) return;
        bookedAt = Date.now();
        const { client } = await newClient();
        bookedAt = Date.now();
        timer = setTimeout(() => reject(new Error("no realtime event within 5 s")), 5000);
        await client.rpc("book_appointment", { p_service_id: HAIRCUT, p_barber_id: KARIM, p_starts_at: randomSlot() });
      };
      karim
        .channel(`t16-${unique()}`)
        .on("postgres_changes", { event: "INSERT", schema: "public", table: "notifications", filter: `recipient_id=eq.${SEED.barber.id}` }, () => {
          clearTimeout(timer);
          resolve(Date.now() - bookedAt);
        })
        .on("system", {}, (msg: { extension?: string; status?: string }) => {
          if (msg.extension === "postgres_changes" && msg.status === "ok") void book();
        })
        .subscribe();
      // Never ready at all: fail clearly instead of hanging.
      setTimeout(() => { if (!bookedAt) reject(new Error("realtime listener never became ready")); }, 15_000);
    });
    try {
      expect(await received).toBeLessThan(5000);
    } finally {
      await karim.removeAllChannels();
    }
  });

  it("lets recipients mark notifications read, and nothing else", async () => {
    const { client } = await newClient();
    const { data: appt } = await client.rpc("book_appointment", { p_service_id: HAIRCUT, p_barber_id: KARIM, p_starts_at: randomSlot() });
    const karim = await signedIn(SEED.barber.email);
    const { data: row } = await karim.from("notifications").select("id").eq("appointment_id", appt!).single();
    expect((await karim.from("notifications").update({ read_at: new Date().toISOString() }).eq("id", row!.id)).error).toBeNull();
    expect((await karim.from("notifications").update({ kind: "low_stock" }).eq("id", row!.id)).error).not.toBeNull();
    expect((await karim.from("notifications").delete().eq("id", row!.id)).error).not.toBeNull();
    const after = (await admin.from("notifications").select("kind, read_at").eq("id", row!.id).single()).data!;
    expect(after.kind).toBe("booking_new");
    expect(after.read_at).not.toBeNull();
  });
});

describe("low-stock alert", () => {
  it("tells the owner once when a product falls to its threshold", async () => {
    const { data: product } = await admin
      .from("products")
      .insert({ shop_id: SHOP, name: `Cire ${unique()}`, price_amount: 1000, low_stock_threshold: 3 })
      .select("id")
      .single();
    const move = (delta: number) =>
      admin.from("stock_movements").insert({ shop_id: SHOP, product_id: product!.id, delta, reason: delta > 0 ? "restock" : "adjustment" });
    await move(6);
    await move(-2); // 4: still above
    await move(-1); // 3: alert
    await move(-1); // 2: no second alert
    const alerts = (await admin.from("notifications").select("recipient_id, kind, payload").eq("product_id", product!.id)).data!;
    expect(alerts).toEqual([{ recipient_id: SEED.owner.id, kind: "low_stock", payload: expect.objectContaining({ quantity: 3 }) }]);
  });
});

describe("client reminders", () => {
  it("are created the day before and on the day, once each, even if the job runs twice", async () => {
    const { client, id } = await newClient();
    const visit = randomSlot();
    const { data: appt } = await client.rpc("book_appointment", { p_service_id: HAIRCUT, p_barber_id: KARIM, p_starts_at: visit });
    const start = new Date(visit).getTime();
    const dayBefore = new Date(start - 20 * 3_600_000).toISOString(); // previous day, Algiers
    const sameDay = new Date(start - 2 * 3_600_000).toISOString();
    const tooEarly = new Date(start - 3 * 86_400_000).toISOString();

    expect((await admin.rpc("run_reminders", { p_now: tooEarly })).error).toBeNull();
    for (const now of [dayBefore, dayBefore, sameDay, sameDay]) {
      expect((await admin.rpc("run_reminders", { p_now: now })).error).toBeNull();
    }
    const reminders = (await admin.from("notifications").select("recipient_id, kind").eq("appointment_id", appt!).in("kind", ["reminder_day_before", "reminder_same_day"])).data!;
    expect(reminders.map((r) => r.kind).sort()).toEqual(["reminder_day_before", "reminder_same_day"]);
    expect(reminders.every((r) => r.recipient_id === id)).toBe(true);
    expect((await client.from("notifications").select("id").eq("appointment_id", appt!)).data).toHaveLength(2);
  });

  it("can only be run by the server", async () => {
    const owner = await signedIn(SEED.owner.email);
    expect((await owner.rpc("run_reminders", {})).error).not.toBeNull();
  });
});
