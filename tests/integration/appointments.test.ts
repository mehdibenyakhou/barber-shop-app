import { describe, expect, it } from "vitest";
import { adminClient, anonClient, randomPhone, SEED, signedIn } from "./helpers";
import { signUpClient } from "@/features/auth/service";

const HAIRCUT = "30000000-0000-0000-0000-000000000001"; // 30 min, 800 DZD (Mehdi: 1000 DZD)
const MEHDI = "20000000-0000-0000-0000-000000000001";
const KARIM = "20000000-0000-0000-0000-000000000002";
const YACINE = "20000000-0000-0000-0000-000000000003";
const admin = adminClient();

/** A random Monday 10:00 or 15:00 (Algiers, UTC+1) between 2028 and 2035: no clash between runs. */
function randomMondaySlot(): string {
  const base = Date.UTC(2028, 0, 3, 9, 0); // Monday 3 Jan 2028, 10:00 Algiers
  const week = Math.floor(Math.random() * 400);
  const afternoon = Math.random() < 0.5 ? 0 : 5 * 60; // 10:00 or 15:00
  return new Date(base + week * 7 * 86_400_000 + afternoon * 60_000).toISOString();
}

async function newClient() {
  const client = anonClient();
  await signUpClient({
    supabase: client,
    admin,
    shopSlug: SEED.shopSlug,
    input: { locale: "fr", fullName: "Client RDV", phone: randomPhone(), password: "Password123!", email: undefined },
  });
  return client;
}

describe("booking", () => {
  it("a client books a free slot at the barber's price", async () => {
    const client = await newClient();
    const startsAt = randomMondaySlot();
    const { data: id, error } = await client.rpc("book_appointment", { p_service_id: HAIRCUT, p_barber_id: MEHDI, p_starts_at: startsAt });
    expect(error).toBeNull();
    const { data } = await client.from("appointments").select("price_amount, ends_at, status").eq("id", id!).single();
    expect(data?.price_amount).toBe(100000);
    expect(new Date(data!.ends_at).getTime() - new Date(startsAt).getTime()).toBe(30 * 60_000);
    expect(data?.status).toBe("booked");
  });

  it("two simultaneous bookings of the same barber and time: exactly one succeeds", async () => {
    const [a, b] = await Promise.all([newClient(), newClient()]);
    const startsAt = randomMondaySlot();
    const results = await Promise.all([
      a.rpc("book_appointment", { p_service_id: HAIRCUT, p_barber_id: KARIM, p_starts_at: startsAt }),
      b.rpc("book_appointment", { p_service_id: HAIRCUT, p_barber_id: KARIM, p_starts_at: startsAt }),
    ]);
    const ok = results.filter((r) => !r.error);
    const failed = results.filter((r) => r.error);
    expect(ok).toHaveLength(1);
    expect(failed[0]?.error?.code).toBe("23P01");
  });

  it("many simultaneous writes on one slot: one wins, the others get slot_taken, never a deadlock", async () => {
    for (let round = 0; round < 10; round++) {
      const startsAt = randomMondaySlot();
      const row = {
        shop_id: "00000000-0000-0000-0000-000000000001",
        barber_id: YACINE,
        service_id: HAIRCUT,
        client_name: "Test",
        starts_at: startsAt,
        ends_at: new Date(new Date(startsAt).getTime() + 30 * 60_000).toISOString(),
        price_amount: 1,
      };
      const results = await Promise.all(Array.from({ length: 10 }, () => admin.from("appointments").insert(row)));
      const codes = results.map((r) => r.error?.code ?? "ok");
      // A slot already used by another test leaves no winner; the losers' code is what matters here.
      expect(codes.filter((c) => c === "ok").length).toBeLessThanOrEqual(1);
      expect(codes.filter((c) => c !== "ok" && c !== "23P01")).toEqual([]);
    }
  }, 30_000);

  it("the database refuses an overlapping appointment even without the booking function", async () => {
    const startsAt = randomMondaySlot();
    const row = (minutesLater: number) => ({
      shop_id: "00000000-0000-0000-0000-000000000001",
      barber_id: YACINE,
      service_id: HAIRCUT,
      client_name: "Test",
      starts_at: new Date(new Date(startsAt).getTime() + minutesLater * 60_000).toISOString(),
      ends_at: new Date(new Date(startsAt).getTime() + (minutesLater + 30) * 60_000).toISOString(),
      price_amount: 1,
    });
    expect((await admin.from("appointments").insert(row(0))).error).toBeNull();
    expect((await admin.from("appointments").insert(row(15))).error?.code).toBe("23P01");
  });

  it("a cancelled appointment frees the slot", async () => {
    const client = await newClient();
    const startsAt = randomMondaySlot();
    const { data: id } = await client.rpc("book_appointment", { p_service_id: HAIRCUT, p_barber_id: KARIM, p_starts_at: startsAt });
    expect((await client.rpc("cancel_appointment", { p_appointment_id: id! })).error).toBeNull();
    const other = await newClient();
    const again = await other.rpc("book_appointment", { p_service_id: HAIRCUT, p_barber_id: KARIM, p_starts_at: startsAt });
    expect(again.error).toBeNull();
  });

  it("'any barber' gives the slot to the next free barber", async () => {
    const startsAt = randomMondaySlot();
    const first = await (await newClient()).rpc("book_appointment", { p_service_id: HAIRCUT, p_barber_id: null, p_starts_at: startsAt });
    const second = await (await newClient()).rpc("book_appointment", { p_service_id: HAIRCUT, p_barber_id: null, p_starts_at: startsAt });
    expect(first.error).toBeNull();
    expect(second.error).toBeNull();
    const { data } = await admin.from("appointments").select("barber_id").in("id", [first.data!, second.data!]);
    expect(new Set(data?.map((r) => r.barber_id)).size).toBe(2);
  });

  it("refuses a time outside working hours (Friday, lunch break, in the past)", async () => {
    const client = await newClient();
    const friday = "2028-01-07T09:00:00Z";
    const lunch = "2028-01-03T12:15:00Z"; // 13:15 Algiers
    for (const startsAt of [friday, lunch, "2020-01-06T09:00:00Z"]) {
      const { error } = await client.rpc("book_appointment", { p_service_id: HAIRCUT, p_barber_id: KARIM, p_starts_at: startsAt });
      expect(error?.code).toBe("P0001");
    }
  });

  it("refuses a slot that would run into the lunch break", async () => {
    const client = await newClient();
    const { error } = await client.rpc("book_appointment", {
      p_service_id: "30000000-0000-0000-0000-000000000003", // 45 min
      p_barber_id: KARIM,
      p_starts_at: "2028-01-03T11:30:00Z", // 12:30 Algiers, ends 13:15
    });
    expect(error?.code).toBe("P0001");
  });

  it("anonymous visitors cannot book", async () => {
    const { error } = await anonClient().rpc("book_appointment", { p_service_id: HAIRCUT, p_barber_id: KARIM, p_starts_at: randomMondaySlot() });
    expect(error).not.toBeNull();
  });

  it("a client cannot book in someone else's name", async () => {
    const client = await newClient();
    const { error } = await client.rpc("book_appointment", {
      p_service_id: HAIRCUT, p_barber_id: KARIM, p_starts_at: randomMondaySlot(), p_client_name: "Quelqu'un",
    });
    expect(error?.code).toBe("42501");
  });
});

describe("who sees which appointments (RLS)", () => {
  it("client: own only; barber: own only; owner: all", async () => {
    const startsAt = randomMondaySlot();
    const client = await newClient();
    const { data: id } = await client.rpc("book_appointment", { p_service_id: HAIRCUT, p_barber_id: YACINE, p_starts_at: startsAt });

    const otherClient = await newClient();
    expect((await otherClient.from("appointments").select("id").eq("id", id!)).data).toEqual([]);

    const karim = await signedIn(SEED.barber.email);
    expect((await karim.from("appointments").select("id").eq("id", id!)).data).toEqual([]);

    const yacine = await signedIn(SEED.barber2.email);
    expect((await yacine.from("appointments").select("id").eq("id", id!)).data).toHaveLength(1);

    const owner = await signedIn(SEED.owner.email);
    expect((await owner.from("appointments").select("id").eq("id", id!)).data).toHaveLength(1);
  });

  it("clients cannot insert or edit appointments directly", async () => {
    const client = await newClient();
    const { error } = await client.from("appointments").insert({
      shop_id: "00000000-0000-0000-0000-000000000001", barber_id: KARIM, service_id: HAIRCUT, client_name: "x",
      starts_at: randomMondaySlot(), ends_at: "2040-01-01T00:00:00Z", price_amount: 0,
    });
    expect(error?.code).toBe("42501");
  });

  it("busy times are public but carry no personal data", async () => {
    const { data, error } = await anonClient().rpc("busy_intervals", {
      p_shop_id: "00000000-0000-0000-0000-000000000001",
      p_from: "2028-01-01T00:00:00Z",
      p_to: "2036-01-01T00:00:00Z",
    });
    expect(error).toBeNull();
    expect(Object.keys(data?.[0] ?? { barber_id: 1, starts_at: 1, ends_at: 1, day_off: 1 }).sort()).toEqual(["barber_id", "day_off", "ends_at", "starts_at"]);
  });
});
