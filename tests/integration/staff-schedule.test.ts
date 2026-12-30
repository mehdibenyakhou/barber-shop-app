import { describe, expect, it } from "vitest";
import { adminClient, anonClient, confirmPhone, randomPhone, SEED, signedIn } from "./helpers";
import { signUpClient } from "@/features/auth/service";

const HAIRCUT = "30000000-0000-0000-0000-000000000001";
const KARIM = "20000000-0000-0000-0000-000000000002";
const YACINE = "20000000-0000-0000-0000-000000000003";
const admin = adminClient();

/** A random Monday half-hour (Algiers) between 2044 and 2051: no clash with other test files. */
function randomMondaySlot(): string {
  const base = Date.UTC(2044, 0, 4, 8, 0); // Monday, 09:00 Algiers
  const week = Math.floor(Math.random() * 400);
  // One of 14 half-hours (10:00-12:30, 14:00-17:30), inside the seed hours and the hours the
  // owner e2e test sets for Karim, so collisions between tests stay negligible.
  const halfHour = Math.floor(Math.random() * 14);
  const minutes = halfHour < 6 ? 60 + halfHour * 30 : 5 * 60 + (halfHour - 6) * 30;
  return new Date(base + week * 7 * 86_400_000 + minutes * 60_000).toISOString();
}

describe("staff booking by phone", () => {
  it("the owner books for a new client (name + phone), with the same slot rules", async () => {
    const owner = await signedIn(SEED.owner.email);
    const startsAt = randomMondaySlot();
    const { data: id, error } = await owner.rpc("book_appointment", {
      p_service_id: HAIRCUT, p_barber_id: KARIM, p_starts_at: startsAt,
      p_client_name: "Client au téléphone", p_client_phone: randomPhone(),
    });
    expect(error).toBeNull();
    const row = (await admin.from("appointments").select("client_profile_id, client_name").eq("id", id!).single()).data!;
    expect(row.client_profile_id).toBeNull();
    expect(row.client_name).toBe("Client au téléphone");

    const again = await owner.rpc("book_appointment", {
      p_service_id: HAIRCUT, p_barber_id: KARIM, p_starts_at: startsAt, p_client_name: "Autre",
    });
    expect(again.error?.code).toBe("23P01");
    const friday = new Date(new Date(startsAt).getTime() + 4 * 86_400_000).toISOString();
    const closed = await owner.rpc("book_appointment", {
      p_service_id: HAIRCUT, p_barber_id: KARIM, p_starts_at: friday, p_client_name: "Autre",
    });
    expect(closed.error?.code).toBe("P0001");
  });

  it("booking with the confirmed phone of an existing client links it to their account", async () => {
    const phone = randomPhone();
    const client = anonClient();
    await signUpClient({
      supabase: client, admin, shopSlug: SEED.shopSlug,
      input: { locale: "fr", fullName: "Client fidèle", phone, password: "Password123!", email: undefined },
    });
    await confirmPhone((await client.auth.getUser()).data.user!.id);
    const owner = await signedIn(SEED.owner.email);
    const { data: id } = await owner.rpc("book_appointment", {
      p_service_id: HAIRCUT, p_barber_id: YACINE, p_starts_at: randomMondaySlot(),
      p_client_name: "Client fidèle", p_client_phone: phone,
    });
    const { data } = await client.from("appointments").select("id").eq("id", id!);
    expect(data).toHaveLength(1);
  });
});

async function account(fullName: string) {
  const client = anonClient();
  const phone = randomPhone();
  await signUpClient({
    supabase: client, admin, shopSlug: SEED.shopSlug,
    input: { locale: "fr", fullName, phone, password: "Password123!", email: undefined },
  });
  const { data } = await client.auth.getUser();
  await confirmPhone(data.user!.id);
  const { data: file } = await admin.from("clients").select("id").eq("profile_id", data.user!.id).single();
  return { client, phone, fileId: file!.id as string };
}

describe("a barber books for clients with an account only", () => {
  const args = (clientId: string, barberId = KARIM, startsAt = randomMondaySlot()) => ({
    p_client_id: clientId, p_service_id: HAIRCUT, p_barber_id: barberId, p_starts_at: startsAt,
  });

  it("in their own column, and the client sees the appointment", async () => {
    const { client, fileId } = await account("Avec compte");
    const karim = await signedIn(SEED.barber.email);
    const booking = args(fileId);
    const { data: id, error } = await karim.rpc("book_for_client", booking);
    expect(error).toBeNull();
    expect((await client.from("appointments").select("id").eq("id", id!)).data).toHaveLength(1);
    // Booked with the client: nothing left to confirm.
    const { data: row } = await admin.from("appointments").select("client_id, confirmed_at, confirmed_by").eq("id", id!).single();
    expect(row).toMatchObject({ client_id: fileId, confirmed_by: SEED.barber.id, confirmed_at: expect.any(String) });

    expect((await karim.rpc("book_for_client", booking)).error?.code).toBe("23P01");
    const friday = new Date(new Date(booking.p_starts_at).getTime() + 4 * 86_400_000).toISOString();
    expect((await karim.rpc("book_for_client", args(fileId, KARIM, friday))).error?.code).toBe("P0001");
    expect((await karim.rpc("book_for_client", args(fileId, YACINE))).error?.code).toBe("42501");
    expect((await client.rpc("book_for_client", args(fileId))).error?.code).toBe("42501");
    const owner = await signedIn(SEED.owner.email);
    expect((await owner.rpc("book_for_client", args(fileId, YACINE))).error).toBeNull();
  });

  it("not for someone without an account, nor by typing a name", async () => {
    const { data: file } = await admin.from("clients")
      .insert({ shop_id: "00000000-0000-0000-0000-000000000001", full_name: "Sans compte", phone: randomPhone() }).select("id, phone").single();
    const karim = await signedIn(SEED.barber.email);
    expect((await karim.rpc("book_for_client", args(file!.id))).error?.code).toBe("42501");
    const typed = await karim.rpc("book_appointment", {
      p_service_id: HAIRCUT, p_barber_id: KARIM, p_starts_at: randomMondaySlot(), p_client_name: "Au téléphone",
    });
    expect(typed.error?.code).toBe("42501");
    const search = async (p_with_account: boolean) =>
      ((await karim.rpc("search_clients", { p_query: file!.phone.slice(-8), p_with_account })).data as { id: string }[]).map((c) => c.id);
    expect(await search(false)).toContain(file!.id);
    expect(await search(true)).not.toContain(file!.id);
  });

  it("and cannot cancel, move or touch the walk-in queue", async () => {
    const { client, fileId } = await account("Reste réservé");
    const karim = await signedIn(SEED.barber.email);
    const { data: id } = await karim.rpc("book_for_client", args(fileId));
    const refused = [
      await karim.rpc("cancel_appointment", { p_appointment_id: id! }),
      await karim.rpc("reschedule_appointment", { p_appointment_id: id!, p_starts_at: randomMondaySlot() }),
      await karim.rpc("add_walk_in", { p_service_id: HAIRCUT, p_client_name: "Passant" }),
      await karim.rpc("start_walk_in", { p_walk_in_id: id! }),
      await karim.rpc("remove_walk_in", { p_walk_in_id: id! }),
    ];
    expect(refused.map((r) => r.error?.message)).toEqual(Array(5).fill("owner only"));
    const owner = await signedIn(SEED.owner.email);
    const { data: walkIn } = await owner.rpc("add_walk_in", { p_service_id: HAIRCUT, p_client_name: "Passant" });
    expect((await karim.from("walk_ins").select("id").eq("id", walkIn!)).data).toEqual([]);
    expect((await owner.from("walk_ins").select("id").eq("id", walkIn!)).data).toHaveLength(1);
    await owner.rpc("remove_walk_in", { p_walk_in_id: walkIn! });
    expect((await client.rpc("cancel_appointment", { p_appointment_id: id! })).error).toBeNull();
  });
});

describe("confirmed by a call", () => {
  it("an online booking waits for the call of its barber or the owner, until it is cancelled", async () => {
    const { client, phone } = await account("À appeler");
    // Clients only book within the next days: this far booking is inserted by the database admin.
    const owner = await signedIn(SEED.owner.email);
    const { data: file } = await admin.from("clients").select("id, profile_id").eq("phone", phone).single();
    const startsAt = randomMondaySlot();
    const { data: row } = await admin.from("appointments").insert({
      shop_id: "00000000-0000-0000-0000-000000000001", barber_id: KARIM, service_id: HAIRCUT, client_profile_id: file!.profile_id,
      client_id: file!.id, starts_at: startsAt, ends_at: new Date(Date.parse(startsAt) + 1_800_000).toISOString(),
      price_amount: 80000, created_by: file!.profile_id,
    }).select("id").single();
    const id = row!.id as string;
    const state = async () => (await admin.from("appointments").select("confirmed_at, confirmed_by").eq("id", id).single()).data!;
    const confirm = (who: typeof client, p_confirmed = true) => who.rpc("confirm_appointment", { p_appointment_id: id, p_confirmed });
    expect(await state()).toEqual({ confirmed_at: null, confirmed_by: null });

    const karim = await signedIn(SEED.barber.email);
    const yacine = await signedIn(SEED.barber2.email);
    for (const stranger of [client, yacine]) expect((await confirm(stranger)).error?.code).toBe("42501");
    expect((await confirm(karim)).error).toBeNull();
    expect((await state()).confirmed_by).toBe(SEED.barber.id);
    expect((await confirm(karim, false)).error).toBeNull();
    expect((await state()).confirmed_at).toBeNull();
    expect((await confirm(owner)).error).toBeNull();
    expect((await state()).confirmed_by).toBe(SEED.owner.id);

    // The owner moves it with the client on the phone: still confirmed.
    const later = (minutes: number) => new Date(Date.parse(startsAt) + 7 * 86_400_000 + minutes * 60_000).toISOString();
    expect((await owner.rpc("reschedule_appointment", { p_appointment_id: id, p_starts_at: later(0) })).error).toBeNull();
    expect((await state()).confirmed_by).toBe(SEED.owner.id);

    await owner.rpc("cancel_appointment", { p_appointment_id: id });
    expect((await confirm(karim)).error?.code).toBe("22023");
  });
});

describe("done / no-show", () => {
  async function phoneBooking(barberId: string) {
    const owner = await signedIn(SEED.owner.email);
    const { data: id } = await owner.rpc("book_appointment", {
      p_service_id: HAIRCUT, p_barber_id: barberId, p_starts_at: randomMondaySlot(), p_client_name: "Test",
    });
    return id!;
  }

  it("a barber marks their own appointment as no-show, then done", async () => {
    const id = await phoneBooking(KARIM);
    const karim = await signedIn(SEED.barber.email);
    expect((await karim.rpc("set_appointment_status", { p_appointment_id: id, p_status: "no_show" })).error).toBeNull();
    expect((await admin.from("appointments").select("status").eq("id", id).single()).data?.status).toBe("no_show");
    expect((await karim.rpc("set_appointment_status", { p_appointment_id: id, p_status: "done" })).error).toBeNull();
    expect((await admin.from("appointments").select("status").eq("id", id).single()).data?.status).toBe("done");
  });

  it("a barber cannot mark another barber's appointment; the owner can", async () => {
    const id = await phoneBooking(YACINE);
    const karim = await signedIn(SEED.barber.email);
    expect((await karim.rpc("set_appointment_status", { p_appointment_id: id, p_status: "done" })).error?.code).toBe("42501");
    const owner = await signedIn(SEED.owner.email);
    expect((await owner.rpc("set_appointment_status", { p_appointment_id: id, p_status: "done" })).error).toBeNull();
  });

  it("clients cannot change a status", async () => {
    const client = anonClient();
    await signUpClient({
      supabase: client, admin, shopSlug: SEED.shopSlug,
      input: { locale: "fr", fullName: "Client", phone: randomPhone(), password: "Password123!", email: undefined },
    });
    const { data: id } = await client.rpc("book_appointment", { p_service_id: HAIRCUT, p_barber_id: KARIM, p_starts_at: randomMondaySlot() });
    expect((await client.rpc("set_appointment_status", { p_appointment_id: id!, p_status: "done" })).error?.code).toBe("42501");
  });

  it("undoing a no-show fails cleanly if the time was given to someone else", async () => {
    const owner = await signedIn(SEED.owner.email);
    const startsAt = randomMondaySlot();
    const { data: first } = await owner.rpc("book_appointment", { p_service_id: HAIRCUT, p_barber_id: KARIM, p_starts_at: startsAt, p_client_name: "A" });
    await owner.rpc("set_appointment_status", { p_appointment_id: first!, p_status: "no_show" });
    const second = await owner.rpc("book_appointment", { p_service_id: HAIRCUT, p_barber_id: KARIM, p_starts_at: startsAt, p_client_name: "B" });
    expect(second.error).toBeNull();
    expect((await owner.rpc("set_appointment_status", { p_appointment_id: first!, p_status: "booked" })).error?.code).toBe("23P01");
  });
});
